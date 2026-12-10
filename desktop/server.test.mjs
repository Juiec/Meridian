import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  PORT,
  assertServerFiles,
  childEnvironment,
  desktopMode,
  devtoolsEnabled,
  isTailscaleIpv4,
  looksLikeMeridian,
  navigationDecision,
  nodeBinary,
  parseTailscaleIp,
  planLaunch,
  resolveTailscaleIpv4,
  serverLaunchSpec,
  stopOwnedProcess,
  tailscaleIpFromInterfaces,
  waitForReady,
  waitUntilClosed,
} from "./server.mjs";

function listen(handler) {
  const server = createServer(handler);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function close(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitDead(pid) {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    if (!alive(pid)) return true;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return !alive(pid);
}

describe("desktop server launch", () => {
  it("binds the desktop server to the Tailscale address and leaves npm run dev on every interface", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const host = "100.126.121.97";
    const dev = serverLaunchSpec({ repoRoot: "/repo", mode: "dev", nodeBin: "/usr/bin/node", host });
    const start = serverLaunchSpec({ repoRoot: "/repo", mode: "start", nodeBin: "/usr/bin/node", host });
    expect(dev.args.slice(1)).toEqual(["dev", "--hostname", host, "--port", "43123"]);
    expect(start.args.slice(1)).toEqual(["start", "--hostname", host, "--port", "43123"]);
    expect(pkg.scripts.dev).toBe("next dev --hostname 0.0.0.0 --port 43123");
    expect(pkg.scripts.start).toBe("next start --hostname 0.0.0.0 --port 43123");
    expect(dev.command).toBe("/usr/bin/node");
    expect(dev.cwd).toBe("/repo");
    expect(dev.args[0]).toBe(path.join("/repo", "node_modules", "next", "dist", "bin", "next"));
    expect(dev.args).toContain(String(PORT));
    expect(() => serverLaunchSpec({ repoRoot: "/repo", mode: "dev", nodeBin: "node", host: "127.0.0.1" })).toThrow(
      /Tailscale IPv4/,
    );
  });

  it("selects dev, start, and devtools from flags or env", () => {
    expect(desktopMode(["node", "main.mjs"], {})).toBe("dev");
    expect(desktopMode(["node", "main.mjs", "--start"], {})).toBe("start");
    expect(desktopMode(["node", "main.mjs"], { MERIDIAN_DESKTOP_MODE: "start" })).toBe("start");
    expect(desktopMode(["node", "main.mjs"], { MERIDIAN_DESKTOP_MODE: "dev" })).toBe("dev");
    expect(devtoolsEnabled(["node", "main.mjs"], {})).toBe(false);
    expect(devtoolsEnabled(["node", "main.mjs", "--devtools"], {})).toBe(true);
    expect(devtoolsEnabled(["node", "main.mjs"], { MERIDIAN_DESKTOP_DEVTOOLS: "1" })).toBe(true);
    expect(devtoolsEnabled(["node", "main.mjs"], { MERIDIAN_DESKTOP_DEVTOOLS: "0" })).toBe(false);
  });

  it("prefers an explicit node binary and strips Electron variables", () => {
    expect(nodeBinary({ MERIDIAN_NODE: "/custom/node", npm_node_execpath: "/npm/node" })).toBe("/custom/node");
    expect(nodeBinary({ npm_node_execpath: "/npm/node" })).toBe("/npm/node");
    expect(nodeBinary({})).toBe("node");
    const env = childEnvironment({
      PATH: "/usr/bin",
      HOME: "/home/me",
      ELECTRON_RUN_AS_NODE: "1",
      LM_STUDIO_BASE_URL: "http://127.0.0.1:1234/v1",
    });
    expect(env.PATH).toBe("/usr/bin");
    expect(env.HOME).toBe("/home/me");
    expect(env.LM_STUDIO_BASE_URL).toBe("http://127.0.0.1:1234/v1");
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined();
    expect(env.BROWSER).toBe("none");
  });

  it("requires a Next install, and a build only for production mode", () => {
    const repoRoot = mkdtempSync(path.join(tmpdir(), "meridian-desktop-"));
    expect(() => assertServerFiles(repoRoot, "dev")).toThrow(/npm install/);
    const bin = path.join(repoRoot, "node_modules", "next", "dist", "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(path.join(bin, "next"), "");
    expect(() => assertServerFiles(repoRoot, "dev")).not.toThrow();
    expect(() => assertServerFiles(repoRoot, "start")).toThrow(/npm run build/);
    mkdirSync(path.join(repoRoot, ".next"), { recursive: true });
    writeFileSync(path.join(repoRoot, ".next", "BUILD_ID"), "test");
    expect(() => assertServerFiles(repoRoot, "start")).not.toThrow();
  });
});

describe("desktop port policy", () => {
  it("recognizes the Meridian page and refuses other responses", () => {
    expect(looksLikeMeridian(200, "<title>Meridian</title>")).toBe(true);
    expect(looksLikeMeridian(200, "<title>Trip — Meridian</title>")).toBe(true);
    expect(
      looksLikeMeridian(200, '<meta name="description" content="A personal agent for a model you host, with sessions.">'),
    ).toBe(true);
    expect(looksLikeMeridian(200, "<title>Other</title>")).toBe(false);
    expect(looksLikeMeridian(500, "<title>Meridian</title>")).toBe(false);
    expect(looksLikeMeridian(0, "<title>Meridian</title>")).toBe(false);
  });

  it("spawns when the port is free, reuses Meridian, and refuses another program", async () => {
    const closed = await listen((_req, res) => res.end("gone"));
    const closedPort = closed.address().port;
    await close(closed);
    expect((await planLaunch({ port: closedPort, url: `http://127.0.0.1:${closedPort}` })).action).toBe("spawn");

    const meridian = await listen((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end("<title>Meridian</title>");
    });
    const meridianPort = meridian.address().port;
    try {
      const plan = await planLaunch({ port: meridianPort, url: `http://127.0.0.1:${meridianPort}` });
      expect(plan.action).toBe("reuse");
    } finally {
      await close(meridian);
    }

    const other = await listen((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end("<title>Mailbox</title>");
    });
    const otherPort = other.address().port;
    try {
      const plan = await planLaunch({ port: otherPort, url: `http://127.0.0.1:${otherPort}` });
      expect(plan.action).toBe("error");
      expect(plan.message).toMatch(/another program, not Meridian/);
    } finally {
      await close(other);
    }
  });

  it("waits until the spawned server answers, and stops when the process exits", async () => {
    const server = await listen((_req, res) => res.end("ok"));
    const url = `http://127.0.0.1:${server.address().port}`;
    try {
      await expect(waitForReady({ url, timeoutMs: 2_000, acceptOk: true })).resolves.toBeUndefined();
    } finally {
      await close(server);
    }
    await expect(
      waitForReady({ url: "http://127.0.0.1:9/", timeoutMs: 5_000, isCancelled: () => true }),
    ).rejects.toThrow(/stopped before it was ready/);
  });

  it("notices when a listener goes away", async () => {
    const server = await listen((_req, res) => res.end("ok"));
    const port = server.address().port;
    const pending = waitUntilClosed(port, 2_000);
    await close(server);
    await expect(pending).resolves.toBe(true);
  });
});

describe("tailscale address", () => {
  it("accepts this machine's Tailscale range and refuses other addresses", () => {
    expect(isTailscaleIpv4("100.126.121.97")).toBe(true);
    expect(isTailscaleIpv4("100.64.0.1")).toBe(true);
    expect(isTailscaleIpv4("100.127.255.255")).toBe(true);
    expect(isTailscaleIpv4(" 100.126.121.97 ")).toBe(true);
    expect(isTailscaleIpv4("100.63.255.255")).toBe(false);
    expect(isTailscaleIpv4("100.128.0.1")).toBe(false);
    expect(isTailscaleIpv4("127.0.0.1")).toBe(false);
    expect(isTailscaleIpv4("10.0.0.1")).toBe(false);
    expect(isTailscaleIpv4("100.126.121.97:43123")).toBe(false);
    expect(parseTailscaleIp("100.126.121.97\nfd7a:115c:a1e0::1\n")).toBe("100.126.121.97");
    expect(
      tailscaleIpFromInterfaces({
        lo: [{ family: "IPv4", address: "127.0.0.1" }],
        tailscale0: [{ family: "IPv4", address: "100.126.121.97" }],
      }),
    ).toBe("100.126.121.97");
  });

  it("prefers an explicit address, then the CLI, then the interface", async () => {
    await expect(
      resolveTailscaleIpv4({
        env: { MERIDIAN_TAILSCALE_IP: "100.126.121.97" },
        interfaces: {},
        run: async () => {
          throw new Error("cli should not run");
        },
      }),
    ).resolves.toBe("100.126.121.97");
    await expect(
      resolveTailscaleIpv4({
        env: {},
        interfaces: { tailscale0: [{ family: "IPv4", address: "100.64.0.8" }] },
        run: async () => "100.126.121.97\n",
      }),
    ).resolves.toBe("100.126.121.97");
    await expect(
      resolveTailscaleIpv4({
        env: {},
        interfaces: { tailscale0: [{ family: 4, address: "100.126.121.97" }] },
        run: async () => {
          throw new Error("ENOENT");
        },
      }),
    ).resolves.toBe("100.126.121.97");
    await expect(
      resolveTailscaleIpv4({
        env: { MERIDIAN_TAILSCALE_IP: "127.0.0.1" },
        interfaces: {},
        run: async () => "",
      }),
    ).rejects.toThrow(/100\.126\.121\.97/);
    await expect(
      resolveTailscaleIpv4({
        env: {},
        interfaces: { en0: [{ family: "IPv4", address: "172.30.0.2" }] },
        run: async () => {
          throw new Error("ENOENT");
        },
      }),
    ).rejects.toThrow(/Connect Tailscale/);
  });
});

describe("desktop navigation", () => {
  it("keeps the window on this machine's Tailscale address and sends other web links out", () => {
    const host = "100.126.121.97";
    expect(navigationDecision("http://100.126.121.97:43123/", { host })).toBe("allow");
    expect(navigationDecision("http://100.126.121.97:43123/travel", { host })).toBe("allow");
    expect(navigationDecision("http://127.0.0.1:43123/", { host })).toBe("allow");
    expect(navigationDecision("http://localhost:43123/settings", { host })).toBe("allow");
    expect(navigationDecision("data:text/html,hi", { host })).toBe("allow");
    expect(navigationDecision("https://www.google.com/travel/flights", { host })).toBe("external");
    expect(navigationDecision("http://100.64.0.2:43123/", { host })).toBe("external");
    expect(navigationDecision("http://127.0.0.1:1234/v1", { host })).toBe("external");
    expect(navigationDecision("file:///etc/passwd", { host })).toBe("deny");
    expect(navigationDecision("data:text/javascript,alert(1)", { host })).toBe("deny");
    expect(navigationDecision("javascript:alert(1)", { host })).toBe("deny");
    expect(navigationDecision("not a url", { host })).toBe("deny");
  });
});

describe("desktop shutdown", () => {
  it("stops the process group it started", async () => {
    const script = `
      const { spawn } = require("node:child_process");
      const fs = require("node:fs");
      const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
      fs.writeSync(1, String(child.pid) + "\\n");
      setInterval(() => {}, 1000);
    `;
    const child = spawn(process.execPath, ["-e", script], {
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const grandPid = await new Promise((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error("grandchild did not start")), 3_000);
      child.stdout.on("data", (chunk) => {
        buf += chunk.toString();
        const line = buf.split("\n")[0];
        if (!line) return;
        clearTimeout(timer);
        resolve(Number(line));
      });
      child.once("error", reject);
      child.once("exit", (code) => reject(new Error(`parent exited early (${code})`)));
    });
    try {
      expect(alive(grandPid)).toBe(true);
      await stopOwnedProcess(child);
      expect(child.exitCode !== null || child.signalCode !== null).toBe(true);
      if (process.platform !== "win32") expect(await waitDead(grandPid)).toBe(true);
    } finally {
      if (alive(child.pid)) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          try {
            process.kill(child.pid, "SIGKILL");
          } catch {
            // already gone
          }
        }
      }
      if (alive(grandPid)) {
        try {
          process.kill(grandPid, "SIGKILL");
        } catch {
          // already gone
        }
      }
    }
  }, 15_000);
});
