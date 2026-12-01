// HighlightFlow desktop shell.
//
// Starts the Next.js server privately on 127.0.0.1 (a random free port) and
// shows it in a native window. YouTube embeds require a real http(s) origin,
// so the UI can't be loaded from file:// — hence the local server.
//
//   Dev      (`npm run desktop`):  runs `next dev`, uses prisma/dev.db from .env
//   Packaged (installer):          runs the bundled standalone server, stores
//                                  data in %APPDATA%/HighlightFlow/highlights.db

const { app, BrowserWindow, Menu, dialog, nativeTheme, session, shell } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

// Keep the YouTube player running when the window is minimised or covered,
// so a highlight reel keeps playing (and switching clips) in the background.
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");

const isPackaged = app.isPackaged;
const projectRoot = path.join(__dirname, "..");

let serverProcess = null;
let mainWindow = null;
let baseUrl = null;

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function dataPaths() {
  const userData = app.getPath("userData");
  return {
    userData,
    database: path.join(userData, "highlights.db"),
    logFile: path.join(userData, "logs", "server.log"),
  };
}

function startServer(port) {
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1", // run the Electron binary as plain Node.js
    HIGHLIGHTFLOW_DESKTOP: "1",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    NEXT_TELEMETRY_DISABLED: "1",
  };

  let command;
  let cwd;
  if (isPackaged) {
    const { database, logFile } = dataPaths();
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    cwd = path.join(process.resourcesPath, "server");
    command = [path.join(cwd, "server.js")];
    env.NODE_ENV = "production";
    env.DATABASE_URL = `file:${database.replace(/\\/g, "/")}`;
    env.HIGHLIGHTFLOW_MIGRATIONS_DIR = path.join(process.resourcesPath, "migrations");
  } else {
    cwd = projectRoot;
    command = [path.join(projectRoot, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(port), "-H", "127.0.0.1"];
  }

  const child = spawn(process.execPath, command, { cwd, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

  const log = isPackaged ? fs.createWriteStream(dataPaths().logFile, { flags: "w" }) : null;
  const forward = (stream, target) =>
    stream.on("data", (chunk) => {
      if (log) log.write(chunk);
      else target.write(chunk);
    });
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);

  return child;
}

async function waitForServer(url, child, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let exited = false;
  child.once("exit", () => (exited = true));
  while (Date.now() < deadline) {
    if (exited) throw new Error("The HighlightFlow server stopped unexpectedly.");
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("The HighlightFlow server took too long to start.");
}

function stopServer() {
  if (!serverProcess || serverProcess.exitCode !== null) return;
  if (process.platform === "win32") {
    // `next dev` spawns workers; kill the whole tree.
    spawnSync("taskkill", ["/pid", String(serverProcess.pid), "/T", "/F"], { windowsHide: true });
  } else {
    serverProcess.kill();
  }
  serverProcess = null;
}

/* ------------------------------------------------------------------ */
/* Window                                                              */
/* ------------------------------------------------------------------ */

const LOADING_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html><head><meta charset="utf-8"><title>HighlightFlow</title><style>
  :root { color-scheme: light dark; }
  body { margin:0; height:100vh; display:grid; place-items:center; font:14px system-ui,sans-serif;
         background:#fff; color:#71717a; }
  @media (prefers-color-scheme: dark) { body { background:#0e0e11; color:#a1a1aa; } }
  .dot { width:10px; height:10px; border-radius:50%; background:#6d4fe8; display:inline-block;
         margin-right:10px; animation:p 1s ease-in-out infinite alternate; }
  @keyframes p { from { opacity:.3 } to { opacity:1 } }
</style></head><body><div><span class="dot"></span>Starting HighlightFlow…</div></body></html>`)}`;

function isInternalUrl(url) {
  try {
    return baseUrl !== null && new URL(url).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

function openExternal(url) {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: "HighlightFlow",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0e0e11" : "#ffffff",
    autoHideMenuBar: true,
    icon: isPackaged ? undefined : path.join(projectRoot, "build", "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      // Keep playing — and keep jumping between highlights on time — while the
      // window is minimised or behind other windows (e.g. listening to a reel).
      backgroundThrottling: false,
    },
  });

  win.once("ready-to-show", () => win.show());

  // New windows (target=_blank, YouTube logo links…) open in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalUrl(url)) void win.loadURL(url);
    else openExternal(url);
    return { action: "deny" };
  });

  // The app window itself never navigates away from the local server.
  win.webContents.on("will-navigate", (event, url) => {
    if (isInternalUrl(url) || url.startsWith("data:")) return;
    event.preventDefault();
    openExternal(url);
  });

  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });

  return win;
}

function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        { label: "Library", accelerator: "CmdOrCtrl+Shift+L", click: () => baseUrl && mainWindow?.loadURL(baseUrl) },
        { type: "separator" },
        {
          label: "Open Data Folder",
          enabled: isPackaged,
          click: () => void shell.openPath(dataPaths().userData),
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      role: "help",
      submenu: [
        {
          label: "About HighlightFlow",
          click: () =>
            dialog.showMessageBox({
              type: "info",
              title: "About HighlightFlow",
              message: `HighlightFlow ${app.getVersion()}`,
              detail:
                "Virtual highlight reels for YouTube videos.\nOnly timestamps are stored on this computer — videos stream from YouTube.",
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------------ */
/* App lifecycle                                                       */
/* ------------------------------------------------------------------ */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId("com.highlightflow.desktop");
    buildMenu();

    // Only grant what the UI needs: clipboard writes and YouTube fullscreen.
    const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed.has(permission)));

    mainWindow = createWindow();
    await mainWindow.loadURL(LOADING_HTML);

    try {
      const port = await getFreePort();
      baseUrl = `http://127.0.0.1:${port}`;
      serverProcess = startServer(port);
      await waitForServer(baseUrl, serverProcess, isPackaged ? 60_000 : 180_000);
      await mainWindow?.loadURL(baseUrl);
    } catch (err) {
      const detail = isPackaged ? `\n\nDetails are in ${dataPaths().logFile}` : "";
      dialog.showErrorBox("HighlightFlow couldn't start", `${err instanceof Error ? err.message : err}${detail}`);
      app.quit();
    }
  });

  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", stopServer);
  process.on("exit", stopServer);
}
