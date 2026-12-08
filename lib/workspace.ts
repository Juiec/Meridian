import { spawn } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { isSecretFilename } from "@/lib/attachments";
import type { ChatMode } from "@/lib/chat-mode";
import { modeInstructions } from "@/lib/chat-mode";
import {
  getProject,
  listProjectDir,
  listProjects,
  resolveProjectPath,
  type ProjectRecord,
} from "@/lib/projects";
import { getSession } from "@/lib/sessions";

const READ_MAX = 40_000;
const READ_LINE_CAP = 400;
const FILE_MAX = 2_000_000;
const EDIT_MAX = 100_000;
const WRITE_MAX = 200_000;
const RUN_MAX = 16_000;
const RUN_TIMEOUT_MS = 60_000;
const CLONE_TIMEOUT_MS = 180_000;
const MENTION_FILE_MAX = 12_000;
const MENTION_TOTAL_MAX = 24_000;

const MENTION = /\[([^\[\]/\r\n]{1,80})\/([^\[\]\r\n]{1,300})\]/g;

function lineArg(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1) return value;
  if (typeof value === "string" && /^[1-9]\d*$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n[truncated]`;
}

function scrubEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/(api[_-]?key|token|secret|password|credential|passwd)/i.test(key)) delete env[key];
  }
  return env;
}

function runProcess(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  shell = false,
): Promise<{ code: number; output: string; timedOut: boolean }> {
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    const finish = (result: { code: number; output: string; timedOut: boolean }) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const child = spawn(command, args, {
      cwd,
      shell,
      windowsHide: true,
      env: scrubEnv(),
    });
    const timer = setTimeout(() => {
      child.kill();
      finish({ code: 1, output: clip(output, RUN_MAX), timedOut: true });
    }, timeoutMs);
    const push = (chunk: Buffer) => {
      if (output.length >= RUN_MAX) return;
      output += chunk.toString("utf8");
      if (output.length > RUN_MAX) output = clip(output, RUN_MAX);
    };
    child.stdout?.on("data", push);
    child.stderr?.on("data", push);
    child.on("error", (err) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      finish({ code: code ?? 1, output: output.trim(), timedOut: false });
    });
  });
}

function assertInside(root: string, absolute: string) {
  if (!existsSync(absolute)) {
    const parent = path.dirname(absolute);
    if (!existsSync(parent)) return;
    const realParent = realpathSync(parent);
    const relative = path.relative(root, realParent);
    if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("That path leaves the project.");
    return;
  }
  const listed = lstatSync(absolute);
  if (listed.isSymbolicLink()) throw new Error("That path leaves the project.");
  const real = realpathSync(absolute);
  const relative = path.relative(root, real);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("That path leaves the project.");
}

export function sessionProject(sessionId: string | undefined): ProjectRecord {
  if (!sessionId) throw new Error("This chat is not bound to a project.");
  const session = getSession(sessionId);
  if (!session?.projectId) {
    throw new Error("This chat is not bound to a project. Choose Work here on a project in the sidebar.");
  }
  const project = getProject(session.projectId);
  if (!project) throw new Error("That project was forgotten. Choose another one.");
  if (!existsSync(project.root)) throw new Error("The project folder is missing.");
  return project;
}

export function workspaceInstructions(project: ProjectRecord | null): string {
  if (!project) return "";
  const where = project.managed
    ? "Meridian created this folder on this machine."
    : "This folder was linked from this machine.";
  return `# Workspace

This chat is bound to the project "${project.name}". ${where} Cloned repositories and new files live here. Commands start in this folder.

Use workspace_list to see files and workspace_read to open one. A long file comes back as numbered lines, a window at a time: pass start_line and end_line to read further, using the numbers in the result. In Agent mode, workspace_edit replaces those lines with the text you pass, workspace_write creates or replaces a whole file, and workspace_run runs a command such as a test. Paths are relative to the project, like README.md or a cloned folder name. Stay inside the project. Do not claim a file was read, edited, or written, or that a command ran, unless the tool result says so.

A mention like [${project.name}/README.md] is a file in a saved project. If its contents are already in the user message, use them. Otherwise read the file.

Ignore the line that says there is no working directory. This project is the working directory.`;
}

export function turnInstructions(session: { chatMode: ChatMode; projectId: string | null }): string {
  const project = session.projectId ? getProject(session.projectId) : null;
  return [modeInstructions(session.chatMode), workspaceInstructions(project)].filter(Boolean).join("\n\n");
}

export function expandProjectMentions(content: string, preferredId: string | null): string {
  const projects = listProjects();
  const blocks: string[] = [];
  let added = 0;
  const seen = new Set<string>();
  for (const match of content.matchAll(MENTION)) {
    const name = match[1].trim();
    const rel = match[2].trim();
    const key = `${name}/${rel}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const candidates = projects.filter((project) => project.name === name);
    if (candidates.length === 0) continue;
    const project = candidates.find((item) => item.id === preferredId) ?? candidates[0];
    if (added >= MENTION_TOTAL_MAX) {
      blocks.push(`<file project="${project.name}" path="${rel}">\nNot included. The mention budget is full. Use workspace_read.\n</file>`);
      continue;
    }
    const read = readProjectFile(project.id, rel);
    const body = read.ok ? clip(String(read.content ?? ""), MENTION_FILE_MAX) : String(read.error ?? "Could not read that file.");
    added += body.length;
    blocks.push(`<file project="${project.name}" path="${rel}">\n${body}\n</file>`);
  }
  if (blocks.length === 0) return content;
  return `${content}\n\n${blocks.join("\n\n")}`;
}

type OpenedText = { relative: string; absolute: string; text: string };

function openProjectText(id: string, relativePath: string): { ok: true; file: OpenedText } | { ok: false; error: string } {
  const requested = relativePath.trim();
  if (!requested) return { ok: false, error: "Give a file path inside the project." };
  let located: ReturnType<typeof resolveProjectPath>;
  try {
    located = resolveProjectPath(id, requested);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not read that file." };
  }
  if (isSecretFilename(located.relative)) return { ok: false, error: "That file is refused." };
  if (!existsSync(located.absolute)) return { ok: false, error: "That file is not in the project." };
  try {
    assertInside(located.root, located.absolute);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "That path leaves the project." };
  }
  const info = lstatSync(located.absolute);
  if (info.isDirectory()) return { ok: false, error: "That path is a folder. Use workspace_list." };
  if (!info.isFile()) return { ok: false, error: "That path is not a file." };
  if (info.size > FILE_MAX) return { ok: false, error: `That file is ${info.size} bytes. It is too large to read.` };
  const bytes = readFileSync(located.absolute);
  if (bytes.includes(0)) return { ok: false, error: "That file is binary." };
  return { ok: true, file: { relative: located.relative, absolute: located.absolute, text: bytes.toString("utf8") } };
}

function splitSource(text: string): { lines: string[]; newline: "\n" | "\r\n"; trailing: boolean } {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const normalized = newline === "\r\n" ? text.replace(/\r\n/g, "\n") : text;
  if (normalized.length === 0) return { lines: [], newline, trailing: false };
  const trailing = normalized.endsWith("\n");
  const body = trailing ? normalized.slice(0, -1) : normalized;
  return { lines: body.split("\n"), newline, trailing };
}

function joinSource(lines: string[], newline: "\n" | "\r\n", trailing: boolean): string {
  if (lines.length === 0) return "";
  const body = lines.join(newline);
  return trailing ? body + newline : body;
}

function replacementLines(content: string): string[] {
  const normalized = content.replace(/\r\n/g, "\n");
  if (normalized.length === 0) return [];
  const body = normalized.endsWith("\n") ? normalized.slice(0, -1) : normalized;
  return body.split("\n");
}

function formatWindow(
  lines: string[],
  start: number,
  end: number,
): { text: string; shownEnd: number; truncated: boolean } {
  let text = "";
  let shownEnd = start - 1;
  const limit = Math.min(end, start + READ_LINE_CAP - 1);
  for (let n = start; n <= limit; n += 1) {
    const row = `${n}|${lines[n - 1] ?? ""}`;
    const next = text ? `${text}\n${row}` : row;
    if (next.length > READ_MAX) {
      if (!text) return { text: `${row.slice(0, READ_MAX)}\n[line truncated]`, shownEnd: n, truncated: true };
      return { text, shownEnd, truncated: true };
    }
    text = next;
    shownEnd = n;
  }
  return { text, shownEnd, truncated: shownEnd < end };
}

export function readProjectFile(
  id: string,
  relativePath: string,
  range: { startLine?: number; endLine?: number } = {},
): Record<string, unknown> {
  const opened = openProjectText(id, relativePath);
  if (!opened.ok) return opened;
  const { lines } = splitSource(opened.file.text);
  const total = lines.length;
  if (total === 0) {
    return { ok: true, path: opened.file.relative, content: "", startLine: 1, endLine: 0, totalLines: 0, truncated: false };
  }
  const start = range.startLine ?? 1;
  if (!Number.isInteger(start) || start < 1 || start > total) {
    return { ok: false, error: `start_line must be from 1 to ${total}.` };
  }
  const end = range.endLine ?? total;
  if (!Number.isInteger(end) || end < start || end > total) {
    return { ok: false, error: `end_line must be from ${start} to ${total}.` };
  }
  const windowed = formatWindow(lines, start, end);
  return {
    ok: true,
    path: opened.file.relative,
    content: windowed.text,
    startLine: start,
    endLine: windowed.shownEnd,
    totalLines: total,
    truncated: windowed.truncated,
    ...(windowed.truncated ? { nextLine: windowed.shownEnd + 1 } : {}),
  };
}

export function editProjectLines(
  id: string,
  relativePath: string,
  startLine: number,
  endLine: number,
  content: string,
): Record<string, unknown> {
  if (!Number.isInteger(startLine) || startLine < 1) return { ok: false, error: "start_line must be a whole number from 1." };
  if (!Number.isInteger(endLine) || endLine < startLine) {
    return { ok: false, error: "end_line must be the same line or a later one." };
  }
  if (content.length > EDIT_MAX) {
    return { ok: false, error: `Replacement is ${content.length} characters. Keep it under ${EDIT_MAX}. Nothing was written.` };
  }
  if (content.includes("\0")) return { ok: false, error: "That content is not valid text." };
  const opened = openProjectText(id, relativePath);
  if (!opened.ok) return opened;
  const split = splitSource(opened.file.text);
  if (split.lines.length === 0) return { ok: false, error: "That file is empty. Use workspace_write to create it." };
  if (endLine > split.lines.length) {
    return {
      ok: false,
      error: `end_line is past the end. The file has ${split.lines.length} lines. Nothing was written.`,
    };
  }
  const nextLines = replacementLines(content);
  const lines = [...split.lines.slice(0, startLine - 1), ...nextLines, ...split.lines.slice(endLine)];
  const written = joinSource(lines, split.newline, split.trailing);
  if (written.length > FILE_MAX) return { ok: false, error: "The edited file would be too large. Nothing was written." };
  writeFileSync(opened.file.absolute, written);
  const insertedEnd = nextLines.length === 0 ? startLine - 1 : startLine + nextLines.length - 1;
  const snippetStart = Math.max(1, startLine - 2);
  const snippetEnd = Math.min(lines.length, Math.max(startLine, insertedEnd) + 2);
  return {
    ok: true,
    path: opened.file.relative,
    startLine,
    endLine: insertedEnd,
    removedLines: endLine - startLine + 1,
    insertedLines: nextLines.length,
    totalLines: lines.length,
    snippet: lines.length === 0 ? "" : formatWindow(lines, snippetStart, snippetEnd).text,
  };
}

export function writeProjectFile(id: string, relativePath: string, content: string): Record<string, unknown> {
  const requested = relativePath.trim();
  if (!requested) return { ok: false, error: "Give a file path inside the project." };
  if (content.length > WRITE_MAX) return { ok: false, error: `Content is ${content.length} characters. Keep it under ${WRITE_MAX}. Nothing was written.` };
  if (content.includes("\0")) return { ok: false, error: "That content is not valid text." };
  let located: ReturnType<typeof resolveProjectPath>;
  try {
    located = resolveProjectPath(id, requested);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not write that file." };
  }
  if (isSecretFilename(located.relative)) return { ok: false, error: "That file is refused." };
  if (existsSync(located.absolute)) {
    try {
      assertInside(located.root, located.absolute);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "That path leaves the project." };
    }
    if (lstatSync(located.absolute).isDirectory()) return { ok: false, error: "That path is a folder." };
  }
  mkdirSync(path.dirname(located.absolute), { recursive: true });
  try {
    assertInside(located.root, path.dirname(located.absolute));
    if (existsSync(located.absolute)) assertInside(located.root, located.absolute);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "That path leaves the project." };
  }
  writeFileSync(located.absolute, content);
  return { ok: true, path: located.relative, bytes: statSync(located.absolute).size };
}

export async function runInProject(id: string, command: string): Promise<Record<string, unknown>> {
  const trimmed = command.trim();
  if (!trimmed) return { ok: false, error: "workspace_run requires a command." };
  if (trimmed.length > 2_000) return { ok: false, error: "Command is too long." };
  if (trimmed.includes("\0")) return { ok: false, error: "Command is not valid." };
  let root = "";
  let name = "";
  try {
    const located = resolveProjectPath(id, "");
    root = located.root;
    name = located.project.name;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "The project folder is missing." };
  }
  try {
    const result = await runProcess(trimmed, [], root, RUN_TIMEOUT_MS, true);
    if (result.timedOut) {
      return { ok: false, timedOut: true, project: name, output: result.output, error: "The command timed out after 60 seconds." };
    }
    return {
      ok: result.code === 0,
      exitCode: result.code,
      project: name,
      output: result.output || (result.code === 0 ? "" : "The command failed with no output."),
      ...(result.code === 0 ? {} : { error: `The command exited with code ${result.code}.` }),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "The command could not start." };
  }
}

export function assertHttpsRepo(url: string): URL {
  const trimmed = url.trim();
  if (!trimmed || /[\s\u0000]/.test(trimmed)) throw new Error("Give an https repository URL.");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("That repository URL is not valid.");
  }
  if (parsed.protocol !== "https:") throw new Error("Clone only https repository URLs.");
  if (parsed.username || parsed.password) throw new Error("Remove the username and password from the URL.");
  if (!parsed.hostname) throw new Error("That repository URL is not valid.");
  return parsed;
}

export function repoDirName(url: string): string {
  const parsed = assertHttpsRepo(url);
  const segment = parsed.pathname.split("/").filter(Boolean).pop() ?? "";
  const base = segment.replace(/\.git$/i, "");
  const clean = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  if (!clean || clean === "." || clean === "..") throw new Error("That repository URL has no usable name.");
  return clean;
}

export async function cloneGit(root: string, source: string, folderName: string): Promise<void> {
  const dest = path.join(root, folderName);
  if (existsSync(dest)) throw new Error(`${folderName} is already in this project.`);
  let result: { code: number; output: string; timedOut: boolean };
  try {
    result = await runProcess("git", ["clone", "--depth", "1", "--", source, dest], root, CLONE_TIMEOUT_MS);
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String((err as { code?: string }).code) : "";
    if (code === "ENOENT") throw new Error("Git is not installed on this machine.");
    throw new Error(err instanceof Error ? err.message : "Git could not start.");
  }
  if (result.timedOut) {
    if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
    throw new Error("The clone timed out after 3 minutes. Nothing was kept.");
  }
  if (result.code !== 0) {
    if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
    const detail = result.output.replace(/\s+/g, " ").trim().slice(0, 400);
    throw new Error(detail ? `Clone failed. ${detail}` : "Clone failed.");
  }
  const realRoot = realpathSync(root);
  const realDest = realpathSync(dest);
  const relative = path.relative(realRoot, realDest);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    rmSync(dest, { recursive: true, force: true });
    throw new Error("The clone left the project. It was removed.");
  }
}

export async function cloneIntoProject(id: string, url: string): Promise<{ path: string; name: string }> {
  const project = getProject(id);
  if (!project) throw new Error("Project not found.");
  if (!existsSync(project.root)) throw new Error("The project folder is missing.");
  const folder = repoDirName(url);
  const root = realpathSync(project.root);
  await cloneGit(root, url.trim(), folder);
  return { path: folder, name: folder };
}

export async function executeWorkspaceTool(
  name: string,
  args: Record<string, unknown>,
  sessionId: string | undefined,
): Promise<Record<string, unknown>> {
  let project: ProjectRecord;
  try {
    project = sessionProject(sessionId);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "This chat is not bound to a project." };
  }
  if (name === "workspace_list") {
    const relative = typeof args.path === "string" ? args.path : "";
    try {
      const listed = listProjectDir(project.id, relative, { includeDotfiles: true });
      return { ok: true, project: project.name, path: relative.trim() || ".", ...listed };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Could not list that folder." };
    }
  }
  if (name === "workspace_read") {
    const relative = typeof args.path === "string" ? args.path : "";
    const startLine = lineArg(args.start_line);
    const endLine = lineArg(args.end_line);
    if (args.start_line !== undefined && startLine === null) {
      return { ok: false, error: "start_line must be a whole number from 1." };
    }
    if (args.end_line !== undefined && endLine === null) {
      return { ok: false, error: "end_line must be a whole number from 1." };
    }
    if (endLine !== null && startLine === null) return { ok: false, error: "Pass start_line with end_line." };
    return readProjectFile(project.id, relative, {
      ...(startLine !== null ? { startLine } : {}),
      ...(endLine !== null ? { endLine } : {}),
    });
  }
  if (name === "workspace_edit") {
    const relative = typeof args.path === "string" ? args.path : "";
    const startLine = lineArg(args.start_line);
    const endLine = args.end_line === undefined ? startLine : lineArg(args.end_line);
    if (startLine === null) return { ok: false, error: "workspace_edit requires start_line, a whole number from 1." };
    if (endLine === null) return { ok: false, error: "end_line must be a whole number from 1." };
    if (typeof args.content !== "string") return { ok: false, error: "workspace_edit requires content, the lines to write." };
    return editProjectLines(project.id, relative, startLine, endLine, args.content);
  }
  if (name === "workspace_write") {
    const relative = typeof args.path === "string" ? args.path : "";
    const content = typeof args.content === "string" ? args.content : "";
    if (typeof args.content !== "string") return { ok: false, error: "workspace_write requires content." };
    return writeProjectFile(project.id, relative, content);
  }
  if (name === "workspace_run") {
    const command = typeof args.command === "string" ? args.command : "";
    return runInProject(project.id, command);
  }
  return { ok: false, error: `Unknown tool "${name}".` };
}
