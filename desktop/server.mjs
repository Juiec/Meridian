// Start, reuse, or refuse the Meridian Next.js server on this machine's Tailscale address.
// npm run dev still binds 0.0.0.0. The desktop window does not.

import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PORT = 43123;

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

export function isTailscaleIpv4(value) {
  if (typeof value !== "string") return false;
  const parts = value.trim().split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n > 255)) return false;
  return nums[0] === 100 && nums[1] >= 64 && nums[1] <= 127;
}

export function appUrl(host, port = PORT) {
  return `http://${host}:${port}`;
}

export function parseTailscaleIp(text) {
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const candidate = line.trim();
    if (isTailscaleIpv4(candidate)) return candidate;
  }
  return "";
}

export function tailscaleIpFromInterfaces(interfaces) {
  for (const addrs of Object.values(interfaces ?? {})) {
    for (const addr of addrs ?? []) {
      const v4 = addr?.family === "IPv4" || addr?.family === 4;
      if (v4 && isTailscaleIpv4(addr.address)) return addr.address;
    }
  }
  return "";
}

function execFileText(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 2000, windowsHide: true }, (err, stdout) => {
      if (err) reject(err);
      else resolve(String(stdout ?? ""));
    });
  });
}

export async function resolveTailscaleIpv4({
  env = process.env,
  interfaces = os.networkInterfaces(),
  run = execFileText,
} = {}) {
  const explicit = typeof env.MERIDIAN_TAILSCALE_IP === "string" ? env.MERIDIAN_TAILSCALE_IP.trim() : "";
  if (explicit) {
    if (!isTailscaleIpv4(explicit)) {
      throw new Error(
        `MERIDIAN_TAILSCALE_IP must be this machine's Tailscale IPv4, such as 100.126.121.97. Got ${explicit}.`,
      );
    }
    return explicit;
  }
  try {
    const fromCli = parseTailscaleIp(await run("tailscale", ["ip", "-4"]));
    if (fromCli) return fromCli;
  } catch {
    // The CLI is optional. An address on the Tailscale interface is enough.
  }
  const fromNic = tailscaleIpFromInterfaces(interfaces);
  if (fromNic) return fromNic;
  throw new Error(
    "This desktop window runs on this machine's Tailscale address. Connect Tailscale so `tailscale ip -4` prints a 100.x address, then launch Meridian again.",
  );
}

export function serverLaunchSpec({ repoRoot, mode, nodeBin, host }) {
  if (!isTailscaleIpv4(host)) {
    throw new Error(`The desktop server needs a Tailscale IPv4 to bind, such as 100.126.121.97. Got ${host || "nothing"}.`);
  }
  return {
    command: nodeBin,
    args: [nextBinary(repoRoot), mode === "start" ? "start" : "dev", "--hostname", host, "--port", String(PORT)],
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

export function navigationDecision(target, { host } = {}) {
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return "deny";
  }
  if (parsed.protocol === "data:") {
    return target.startsWith("data:text/html") ? "allow" : "deny";
  }
  const loopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  const ownTailscale = Boolean(host) && parsed.hostname === host;
  if (parsed.protocol === "http:" && (ownTailscale || loopback) && parsed.port === String(PORT)) return "allow";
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
  url,
  connectImpl = (nextPort, host) => canConnect(nextPort, host),
  fetchImpl,
  probeTimeoutMs = 15_000,
} = {}) {
  if (!url) throw new Error("planLaunch requires the Tailscale URL.");
  const host = new URL(url).hostname;
  const open = await connectImpl(port, host);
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
  url,
  timeoutMs = 180_000,
  intervalMs = 400,
  probeTimeoutMs = 90_000,
  fetchImpl,
  acceptOk = false,
  isCancelled,
} = {}) {
  if (!url) throw new Error("waitForReady requires the Tailscale URL.");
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

export async function waitUntilClosed(port = PORT, timeoutMs = 8_000, host = "127.0.0.1") {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await canConnect(port, host, 200))) return true;
    await delay(150);
  }
  return !(await canConnect(port, host, 200));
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

export function spawnServer({ repoRoot, mode, nodeBin, host, env, spawnImpl = spawn, log = writeOut }) {
  assertServerFiles(repoRoot, mode);
  const spec = serverLaunchSpec({ repoRoot, mode, nodeBin, host });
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
  host,
  env,
  fetchImpl,
  connectImpl,
  spawnImpl,
  log,
  onChild,
} = {}) {
  if (!repoRoot) throw new Error("repoRoot is required.");
  if (!isTailscaleIpv4(host)) {
    throw new Error(`The desktop server needs a Tailscale IPv4 to bind, such as 100.126.121.97. Got ${host || "nothing"}.`);
  }
  const url = appUrl(host);
  const plan = await planLaunch({ url, fetchImpl, connectImpl });
  if (plan.action === "error") throw new Error(plan.message);
  // A server we did not start must keep running after the window closes.
  if (plan.action === "reuse") return { action: "reuse", url, child: null };

  const started = spawnServer({ repoRoot, mode, nodeBin, host, env, spawnImpl, log });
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
    waitForReady({ url, fetchImpl, acceptOk: true }).then(() => ({ ok: true })),
    earlyExit.then((err) => ({ ok: false, err })),
  ]);

  if (!outcome.ok) {
    await stopOwnedProcess(child);
    const tail = started.outputTail();
    throw new Error(tail ? `${outcome.err.message}\n\n${tail}` : outcome.err.message);
  }
  return { action: "spawn", url, child };
}

function isDirectRun(moduleUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === fileURLToPath(moduleUrl);
}

async function runSmoke() {
  const repoRoot = repoRootFrom(import.meta.url);
  const mode = desktopMode();
  const host = await resolveTailscaleIpv4();
  let child = null;
  let spawned = false;
  try {
    const result = await prepareServer({
      repoRoot,
      mode,
      host,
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
  const closed = await waitUntilClosed(PORT, 8_000, host);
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
