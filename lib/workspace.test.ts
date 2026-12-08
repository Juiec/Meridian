import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import { executeAgentTool } from "@/lib/agent-tools";
import { createProject, removeProject } from "@/lib/projects";
import { createSession, detachProject, getSession, updateSession } from "@/lib/sessions";
import { makeHome } from "@/lib/test-home";
import { executeTool } from "@/lib/tools";
import {
  cloneGit,
  cloneIntoProject,
  editProjectLines,
  expandProjectMentions,
  readProjectFile,
  repoDirName,
  runInProject,
  writeProjectFile,
} from "@/lib/workspace";

beforeEach(() => {
  makeHome();
});

function hasGit(): boolean {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("project workspace", () => {
  it("creates a folder on this machine and keeps the agent inside it", async () => {
    const project = createProject(" Demo ");
    expect(project.name).toBe("Demo");
    expect(project.managed).toBe(true);
    expect(existsSync(project.root)).toBe(true);

    const session = createSession();
    updateSession(session.id, { projectId: project.id });
    expect(getSession(session.id)?.projectName).toBe("Demo");

    expect(writeProjectFile(project.id, "src/app.ts", "export const n = 1;\n").ok).toBe(true);
    expect(readProjectFile(project.id, "src/app.ts").content).toContain("export const n = 1");
    expect(writeProjectFile(project.id, "../outside.txt", "no").ok).toBe(false);
    expect(writeProjectFile(project.id, ".env", "SECRET=1\n").ok).toBe(false);
    expect(existsSync(path.join(project.root, "..", "outside.txt"))).toBe(false);

    const listed = await executeTool("workspace_list", "{}", { sessionId: session.id });
    expect(listed.ok).toBe(true);
    expect(JSON.stringify(listed)).toContain("src");

    const unbound = await executeTool("workspace_read", JSON.stringify({ path: "src/app.ts" }), {});
    expect(unbound.ok).toBe(false);

    const blocked = await executeAgentTool(
      "workspace_run",
      JSON.stringify({ command: "echo hi" }),
      {},
      { sessionId: session.id, mode: "ask" },
    );
    expect(blocked.ok).toBe(false);
    expect(String(blocked.error)).toMatch(/Ask mode/);

    const ran = await runInProject(project.id, process.platform === "win32" ? "cd" : "pwd");
    expect(ran.ok).toBe(true);
    expect(String(ran.output).toLowerCase()).toContain(realpathSync(project.root).toLowerCase());

    const marker = "super-secret-meridian";
    process.env.EXAMPLE_API_KEY = marker;
    const echoed = await runInProject(
      project.id,
      process.platform === "win32" ? "echo %EXAMPLE_API_KEY%" : "echo $EXAMPLE_API_KEY",
    );
    delete process.env.EXAMPLE_API_KEY;
    expect(String(echoed.output)).not.toContain(marker);

    expect(expandProjectMentions("look at [Demo/src/app.ts]", project.id)).toContain("export const n = 1");

    const source = ["alpha", "beta", "gamma", "delta"].join("\n") + "\n";
    expect(writeProjectFile(project.id, "src/lines.ts", source).ok).toBe(true);
    const swapped = editProjectLines(project.id, "src/lines.ts", 2, 3, "beta-two\nmiddle");
    expect(swapped.ok).toBe(true);
    expect(readFileSync(path.join(project.root, "src", "lines.ts"), "utf8").replace(/\r\n/g, "\n")).toBe(
      "alpha\nbeta-two\nmiddle\ndelta\n",
    );
    const windowed = readProjectFile(project.id, "src/lines.ts", { startLine: 2, endLine: 3 });
    expect(windowed.content).toBe("2|beta-two\n3|middle");
    expect(windowed.totalLines).toBe(4);

    const long = Array.from({ length: 800 }, (_, index) => `row ${index + 1}`).join("\n") + "\n";
    expect(writeProjectFile(project.id, "src/long.ts", long).ok).toBe(true);
    const page = await executeTool(
      "workspace_read",
      JSON.stringify({ path: "src/long.ts", start_line: 790 }),
      { sessionId: session.id },
    );
    expect(page.ok).toBe(true);
    expect(String(page.content)).toContain("790|row 790");
    expect(String(page.content)).toContain("800|row 800");
    expect(page.totalLines).toBe(800);

    const edited = await executeTool(
      "workspace_edit",
      JSON.stringify({ path: "src/long.ts", start_line: 800, content: "row last" }),
      { sessionId: session.id },
    );
    expect(edited.ok).toBe(true);
    expect(readFileSync(path.join(project.root, "src", "long.ts"), "utf8")).toContain("row last");

    const blockedEdit = await executeAgentTool(
      "workspace_edit",
      JSON.stringify({ path: "src/lines.ts", start_line: 1, content: "nope" }),
      {},
      { sessionId: session.id, mode: "ask" },
    );
    expect(blockedEdit.ok).toBe(false);
    expect(String(blockedEdit.error)).toMatch(/Ask mode/);
    expect(repoDirName("https://github.com/acme/vision-trainer.git")).toBe("vision-trainer");
    await expect(cloneIntoProject(project.id, "file:///tmp/repo")).rejects.toThrow(/https/);

    const root = project.root;
    removeProject(project.id);
    detachProject(project.id);
    expect(existsSync(root)).toBe(false);
    expect(getSession(session.id)?.projectId).toBeNull();
  });

  it("loads skills from a cloned repo .agents folder", async () => {
    const project = createProject("Repo skills");
    const skillDir = path.join(project.root, "repo", ".agents", "skills", "ship-check");
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(
      path.join(skillDir, "SKILL.md"),
      '---\nname: ship-check\ndescription: "Check the repo before shipping."\n---\nLook at the tests.\n',
    );
    const session = createSession();
    updateSession(session.id, { projectId: project.id });

    const listed = await executeTool("list_skills", "{}", { sessionId: session.id });
    expect(listed.ok).toBe(true);
    const skills = listed.skills as Array<{ name: string; path: string }>;
    const found = skills.find((skill) => skill.name === "ship-check");
    expect(found?.path.replaceAll("\\", "/")).toBe("repo/.agents/skills/ship-check");

    const viewed = await executeTool("skill_view", JSON.stringify({ name: "ship-check" }), { sessionId: session.id });
    expect(viewed.ok).toBe(true);
    expect(viewed.content).toContain("Look at the tests.");

    const unbound = await executeTool("list_skills", "{}", {});
    const unboundSkills = unbound.skills as Array<{ name: string }>;
    expect(unboundSkills.some((skill) => skill.name === "ship-check")).toBe(false);
  });

  it("clones a local repository into the project folder", async () => {
    if (!hasGit()) return;
    const project = createProject("Clone");
    const source = mkdtempSync(path.join(tmpdir(), "meridian-repo-"));
    writeFileSync(path.join(source, "hello.txt"), "hi\n");
    const git = (args: string[]) => execFileSync("git", args, { cwd: source, stdio: "ignore" });
    git(["init"]);
    git(["add", "hello.txt"]);
    git(["-c", "user.email=test@example.com", "-c", "user.name=Test", "commit", "-m", "init"]);
    await cloneGit(realpathSync(project.root), source, "demo");
    expect(readFileSync(path.join(project.root, "demo", "hello.txt"), "utf8").replace(/\r\n/g, "\n")).toBe("hi\n");
  });
});
