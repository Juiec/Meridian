// Start, reuse, or refuse the Meridian Next.js server.
// The desktop window loads 127.0.0.1. The server still binds 0.0.0.0, same as npm run dev.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PORT = 43123;
export const HOST = "0.0.0.0";
export const APP_URL = `http://127.0.0.1:${PORT}`;

const MERIDIAN_MARK = "A personal agent for a model you host";

export function repoRootFrom(moduleUrl) {
  return path.resolve(path.dirname(fileURLToPath(moduleUrl)), "..");
}

export function nodeBinary(env = process.env) {
  if (env.MERIDIAN_NODE) return env.MERIDIAN_NODE;
  if (env.npm_node_execpath) return env.npm_node_execpath;
  return "node";
}

export function desktopMode(argv = process.argv, env = process.env) {
  if (argv.includes("--start") || env.MERIDIAN_DESKTOP_MODE === "start") return "start";
  return "dev";
}

export function devtoolsEnabled(argv = process.argv, env = process.env) {
  return argv.includes("--devtools") || env.MERIDIAN_DESKTOP_DEVTOOLS === "1";
}

export function childEnvironment(base = process.env) {
  const env = { ...base };
  for (const key of Object.keys(env)) {
    if (key.startsWith("ELECTRON_")) delete env[key];
  }
  env.BROWSER = "none";
  return env;
}

export function nextBinary(repoRoot) {
  return path.join(repoRoot, "node_modules", "next", "dist", "bin", "next");
}

export function serverLaunchSpec({ repoRoot, mode, nodeBin }) {
  return {
    command: nodeBin,
    args: [
      nextBinary(repoRoot),
      mode === "start" ? "start" : "dev",
      "--hostname",
      HOST,
      "--port",
      String(PORT),
    ],
    cwd: repoRoot,
  };
}

export function assertServerFiles(repoRoot, mode) {
  const bin = nextBinary(repoRoot);
  if (!existsSync(bin)) {
    throw new Error(`Could not find Next.js at ${bin}. Run npm install in ${repoRoot}.`);
  }
  if (mode === "start" && !existsSync(path.join(repoRoot, ".next", "BUILD_ID"))) {
    throw new Error(
      "MERIDIAN_DESKTOP_MODE=start needs a production build. Run npm run build, then launch the desktop app again.",
    );
  }
}

export function looksLikeMeridian(status, body) {
  if (!Number.isInteger(status) || status < 200 || status >= 400) return false;
  const head = String(body ?? "").slice(0, 12_000);
  if (/<title>[^<]*Meridian[^<]*<\/title>/i.test(head)) return true;
  return head.includes(MERIDIAN_MARK);
}

export function navigationDecision(target) {
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return "deny";
  }
  if (parsed.protocol === "data:") {
    return target.startsWith("data:text/html") ? "allow" : "deny";
  }
  const appHost = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (parsed.protocol === "http:" && appHost && parsed.port === String(PORT)) return "allow";
  if (parsed.protocol === "http:" || parsed.protocol === "https:") return "external";
  return "deny";
}

export function canConnect(port, host = "127.0.0.1", timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

export async function probeApp(url, { fetchImpl = globalThis.fetch, timeoutMs = 15_000 } = {}) {
  try {
    const response = await fetchImpl(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: "text/html" },
    });
    const body = await response.text();
    const meridian = looksLikeMeridian(response.status, body);
    return {
      ok: response.ok,
      status: response.status,
      meridian,
      detail: meridian ? "ready" : `HTTP ${response.status} from ${url} did not look like Meridian.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 0, meridian: false, detail: message };
  }
}

export async function planLaunch({
  port = PORT,
  url = APP_URL,
  connectImpl = canConnect,
  fetchImpl,
  probeTimeoutMs = 15_000,
} = {}) {
  const open = await connectImpl(port);
  if (!open) return { action: "spawn", url };
  const probe = await probeApp(url, { fetchImpl, timeoutMs: probeTimeoutMs });
  if (probe.meridian) return { action: "reuse", url };
  const message = probe.status
    ? `Port ${port} is already in use by another program, not Meridian. Stop that program, then open the desktop window again.`
    : `Port ${port} is open, but Meridian did not answer at ${url}. Stop whatever is using that port, then open the desktop window again.`;
  return { action: "error", url, message };
}

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForReady({
  url = APP_URL,
  timeoutMs = 180_000,
  intervalMs = 400,
  probeTimeoutMs = 90_000,
  fetchImpl,
  acceptOk = false,
  isCancelled,
} = {}) {
  const deadline = Date.now() + timeoutMs;
  let last = "no response yet";
  while (Date.now() < deadline) {
    if (isCancelled?.()) throw new Error("The Meridian server stopped before it was ready.");
    const budget = Math.max(1, Math.min(probeTimeoutMs, deadline - Date.now()));
    const probe = await probeApp(url, { fetchImpl, timeoutMs: budget });
    if (probe.meridian || (acceptOk && probe.ok)) return;
    last = probe.detail;
    if (isCancelled?.()) throw new Error("The Meridian server stopped before it was ready.");
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await delay(Math.min(intervalMs, remaining));
  }
  throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s waiting for ${url}. ${last}`);
}

export async function waitUntilClosed(port = PORT, timeoutMs = 8_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await canConnect(port, "127.0.0.1", 200))) return true;
    await delay(150);
  }
  return !(await canConnect(port, "127.0.0.1", 200));
}

function spawnOptions() {
  return {
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  };
}

function writeOut(chunk) {
  if (!process.stdout.writable) return;
  try {
    process.stdout.write(chunk);
  } catch (err) {
    if (err.code !== "EPIPE") throw err;
  }
}

export function spawnServer({ repoRoot, mode, nodeBin, env, spawnImpl = spawn, log = writeOut }) {
  assertServerFiles(repoRoot, mode);
  const spec = serverLaunchSpec({ repoRoot, mode, nodeBin });
  const child = spawnImpl(spec.command, spec.args, {
    cwd: spec.cwd,
    env: childEnvironment(env),
    ...spawnOptions(),
  });
  let tail = "";
  const remember = (chunk) => {
    tail += chunk.toString();
    if (tail.length > 4_000) tail = tail.slice(-4_000);
    log(chunk);
  };
  child.stdout?.on("data", remember);
  child.stderr?.on("data", remember);
  return { child, outputTail: () => tail.trim() };
}

function signalGroup(child, signal) {
  if (!child?.pid) return;
  if (process.platform === "win32") {
    const args = ["/pid", String(child.pid), "/t"];
    if (signal === "SIGKILL") args.push("/f");
    try {
      const killer = spawn("taskkill", args, { stdio: "ignore", windowsHide: true });
      killer.unref();
    } catch {
      // taskkill is absent. The process exit handler still unblocks shutdown.
    }
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      process.kill(child.pid, signal);
    } catch {
      // The process is already gone.
    }
  }
}

export function stopOwnedProcess(child) {
  if (!child?.pid) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signalGroup(child, "SIGKILL");
    }, 4_000);
    child.once("exit", finish);
    if (child.exitCode !== null || child.signalCode !== null) {
      finish();
      return;
    }
    signalGroup(child, "SIGTERM");
  });
}

export async function prepareServer({
  repoRoot,
  mode = "dev",
  nodeBin = nodeBinary(),
  env,
  fetchImpl,
  connectImpl,
  spawnImpl,
  log,
  onChild,
} = {}) {
  if (!repoRoot) throw new Error("repoRoot is required.");
  const plan = await planLaunch({ fetchImpl, connectImpl });
  if (plan.action === "error") throw new Error(plan.message);
  // A server we did not start must keep running after the window closes.
  if (plan.action === "reuse") return { action: "reuse", url: APP_URL, child: null };

  const started = spawnServer({ repoRoot, mode, nodeBin, env, spawnImpl, log });
  const { child } = started;
  onChild?.(child);

  const earlyExit = new Promise((resolve) => {
    child.once("error", (err) => {
      resolve(new Error(`Could not start Node (${nodeBin}) to run Meridian. ${err.message}`));
    });
    child.once("exit", (code, signal) => {
      resolve(new Error(`The Meridian server exited (${signal || code}) before it was ready.`));
    });
  });

  const outcome = await Promise.race([
    waitForReady({ fetchImpl, acceptOk: true }).then(() => ({ ok: true })),
    earlyExit.then((err) => ({ ok: false, err })),
  ]);

  if (!outcome.ok) {
    await stopOwnedProcess(child);
    const tail = started.outputTail();
    throw new Error(tail ? `${outcome.err.message}\n\n${tail}` : outcome.err.message);
  }
  return { action: "spawn", url: APP_URL, child };
}

function isDirectRun(moduleUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === fileURLToPath(moduleUrl);
}

async function runSmoke() {
  const repoRoot = repoRootFrom(import.meta.url);
  const mode = desktopMode();
  let child = null;
  let spawned = false;
  try {
    const result = await prepareServer({
      repoRoot,
      mode,
      onChild(next) {
        child = next;
      },
    });
    spawned = result.action === "spawn";
    if (!spawned) {
      throw new Error(
        `Port ${PORT} is already serving Meridian, so the smoke test did not start a server. Stop that process and run the smoke test again.`,
      );
    }
    console.error(`[meridian-desktop] ready ${result.url}`);
  } finally {
    if (child) await stopOwnedProcess(child);
  }
  if (!spawned) return;
  const closed = await waitUntilClosed(PORT);
  if (!closed) throw new Error(`Port ${PORT} is still open after the server was stopped.`);
  console.error("[meridian-desktop] stopped");
}

if (isDirectRun(import.meta.url)) {
  if (!process.argv.includes("--smoke")) {
    console.error("Usage: node desktop/server.mjs --smoke");
    process.exitCode = 1;
  } else {
    runSmoke().catch((err) => {
      console.error(`[meridian-desktop] ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    });
  }
}
