// Electron owns the window and the Next.js process. The page is the existing Meridian web UI.

import { app, BrowserWindow, dialog, shell } from "electron";

import {
  PORT,
  appUrl,
  desktopMode,
  devtoolsEnabled,
  navigationDecision,
  nodeBinary,
  prepareServer,
  repoRootFrom,
  resolveTailscaleIpv4,
  stopOwnedProcess,
} from "./server.mjs";

const repoRoot = repoRootFrom(import.meta.url);
const mode = desktopMode();
const devtools = devtoolsEnabled();
const smoke = process.env.MERIDIAN_DESKTOP_SMOKE === "1";
let appHost = "";

function decide(target) {
  return navigationDecision(target, { host: appHost });
}

let owned = null;
let shuttingDown = false;
let reported = false;
let releasing = false;
let pendingExit = 0;

app.setName("Meridian");

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(boot).catch((err) => {
    void fail(err);
  });
}

function requestQuit(code = 0) {
  if (code) pendingExit = code;
  if (shuttingDown) return;
  shuttingDown = true;
  app.quit();
}

function finishQuit() {
  if (pendingExit !== 0) app.exit(pendingExit);
  else app.quit();
}

process.on("SIGINT", requestQuit);
process.on("SIGTERM", requestQuit);

app.on("before-quit", () => {
  shuttingDown = true;
});

app.on("window-all-closed", () => {
  requestQuit();
});

app.on("will-quit", (event) => {
  if (owned) {
    event.preventDefault();
    if (releasing) return;
    releasing = true;
    const child = owned;
    owned = null;
    stopOwnedProcess(child).finally(() => {
      releasing = false;
      finishQuit();
    });
    return;
  }
  // app.quit() does not keep process.exitCode, so a failed launch exits 1 from here.
  if (pendingExit !== 0) {
    event.preventDefault();
    app.exit(pendingExit);
  }
});

async function boot() {
  const win = createWindow();
  await win.loadURL(splash("Starting Meridian…"));
  let trackExit = false;
  try {
    const host = await resolveTailscaleIpv4();
    appHost = host;
    const url = appUrl(host);
    console.error(`[meridian-desktop] next ${mode} on ${host}:${PORT}; window ${url}`);
    const result = await prepareServer({
      repoRoot,
      mode,
      host,
      nodeBin: nodeBinary(),
      onChild(child) {
        owned = child;
        child.on("exit", (code, signal) => {
          if (!trackExit || shuttingDown) return;
          void fail(new Error(`The Meridian server exited (${signal || code}) while the window was open.`), win);
        });
      },
    });
    if (result.action === "reuse") {
      owned = null;
      console.error(
        `[meridian-desktop] Using the Meridian server already at ${url}. Quit will leave that process running.`,
      );
    } else {
      trackExit = true;
      console.error(`[meridian-desktop] Server is ready at ${url}`);
    }
    wire(win);
    await win.loadURL(url);
    if (devtools) win.webContents.openDevTools({ mode: "detach" });
  } catch (err) {
    await fail(err, win);
  }
}

function wire(win) {
  win.webContents.on("did-fail-load", (_event, code, description, validatedURL, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    if (decide(validatedURL) !== "allow" || validatedURL.startsWith("data:")) return;
    void fail(new Error(`Could not load ${validatedURL} (${code} ${description}).`), win);
  });
  win.webContents.on("did-finish-load", () => {
    if (!smoke) return;
    const current = win.webContents.getURL();
    if (decide(current) !== "allow" || current.startsWith("data:")) return;
    const title = win.webContents.getTitle();
    if (!/Meridian/i.test(title)) {
      void fail(new Error(`Expected the page title to mention Meridian, got ${JSON.stringify(title)}.`), win);
      return;
    }
    console.error(`[meridian-desktop] smoke ok ${current}`);
    requestQuit();
  });
}

function createWindow() {
  const win = new BrowserWindow({
    title: "Meridian",
    width: 1280,
    height: 840,
    minWidth: 880,
    minHeight: 640,
    show: false,
    backgroundColor: "#241f1b",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: devtools,
    },
  });
  win.setTitle("Meridian");
  win.on("page-title-updated", (event) => {
    event.preventDefault();
  });
  win.once("ready-to-show", () => {
    win.show();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (decide(url) === "external") void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    const decision = decide(url);
    if (decision === "allow") return;
    event.preventDefault();
    if (decision === "external") void shell.openExternal(url);
  });
  return win;
}

function splash(message) {
  const text = String(message).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Meridian</title></head>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#241f1b;color:#f3efe6;font:20px Georgia,serif">
<p>${text}</p>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

async function fail(err, win) {
  if (reported) return;
  reported = true;
  const message = err instanceof Error ? err.message : String(err);
  const clipped =
    message.length > 1_200 ? `${message.slice(0, 1_200)}\n\nSee the terminal for the rest of the server log.` : message;
  console.error(`[meridian-desktop] ${message}`);
  process.exitCode = 1;
  pendingExit = 1;
  if (!shuttingDown && win && !win.isDestroyed()) {
    try {
      await win.loadURL(splash("Meridian could not start."));
    } catch {
      // The window is already closing.
    }
  }
  if (!shuttingDown && !smoke) {
    try {
      dialog.showErrorBox("Meridian", clipped);
    } catch {
      // Headless runs have no dialog.
    }
  }
  requestQuit(1);
}
