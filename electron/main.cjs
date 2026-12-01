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
const backups = require("./backups.cjs");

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
/** Set while the shell itself navigates away after saving, so the page's unsaved-changes guard is skipped. */
let allowUnload = false;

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
  if (!isPackaged) {
    // Dev uses DATABASE_URL="file:./dev.db" from .env (relative to prisma/).
    return {
      userData,
      database: path.join(projectRoot, "prisma", "dev.db"),
      backupDir: path.join(projectRoot, "prisma", "backups"),
      logFile: path.join(userData, "logs", "server.log"),
    };
  }
  return {
    userData,
    database: path.join(userData, "highlights.db"),
    backupDir: path.join(userData, "backups"),
    logFile: path.join(userData, "logs", "server.log"),
  };
}

/** Launch backup + pruning. Runs before the server opens the database; never blocks startup. */
function backUpOnLaunch() {
  const { database, backupDir } = dataPaths();
  try {
    const file = backups.createDailyBackup({ database, backupDir });
    const removed = backups.pruneBackups(backupDir);
    if (file) console.log(`[backups] saved ${path.basename(file)}${removed.length ? `, pruned ${removed.length}` : ""}`);
  } catch (err) {
    console.error("[backups] launch backup failed", err);
  }
}

function startServer(port) {
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1", // run the Electron binary as plain Node.js
    HIGHLIGHTFLOW_DESKTOP: "1",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    NEXT_TELEMETRY_DISABLED: "1",
    HIGHLIGHTFLOW_BACKUP_DIR: dataPaths().backupDir,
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

/** Starts the server on a fresh port and waits until it answers. */
async function bootServer() {
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = startServer(port);
  await waitForServer(baseUrl, serverProcess, isPackaged ? 60_000 : 180_000);
}

/* ------------------------------------------------------------------ */
/* Saving & backups                                                    */
/* ------------------------------------------------------------------ */

/**
 * Asks the page to save any pending edits (see useAutosave). Resolves true when
 * everything is saved or there's nothing to save, false if saving failed.
 */
async function flushRenderer(win) {
  if (!win || win.isDestroyed()) return true;
  try {
    const result = await Promise.race([
      win.webContents.executeJavaScript(
        "typeof window.__highlightflowFlush === 'function' ? window.__highlightflowFlush() : true",
        true,
      ),
      new Promise((resolve) => setTimeout(() => resolve(false), 10_000)),
    ]);
    return result !== false;
  } catch {
    return true; // page not loaded (e.g. the startup screen): nothing to save
  }
}

/** Retries a file operation briefly: Windows can hold the database a moment after the server exits. */
async function withFileRetries(fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return fn();
    } catch (err) {
      if (attempt >= 10 || !["EBUSY", "EPERM"].includes(err?.code)) throw err;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

async function backUpNow() {
  const win = mainWindow;
  if (!baseUrl) return;
  await flushRenderer(win);
  try {
    const res = await fetch(`${baseUrl}/api/backup`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `The server answered ${res.status}.`);
    const { response } = await dialog.showMessageBox(win, {
      type: "info",
      title: "Backup saved",
      message: "Your library has been backed up.",
      detail: body.file,
      buttons: ["OK", "Show in Folder"],
      defaultId: 0,
    });
    if (response === 1) shell.showItemInFolder(body.file);
  } catch (err) {
    dialog.showErrorBox("Backup failed", err instanceof Error ? err.message : String(err));
  }
}

async function restoreFromBackup() {
  const win = mainWindow;
  if (!win) return;
  const { database, backupDir } = dataPaths();
  fs.mkdirSync(backupDir, { recursive: true });

  const pick = await dialog.showOpenDialog(win, {
    title: "Restore from backup",
    defaultPath: backupDir,
    properties: ["openFile"],
    filters: [{ name: "HighlightFlow backups", extensions: ["db"] }],
  });
  const backupFile = pick.filePaths[0];
  if (pick.canceled || !backupFile) return;

  const { response } = await dialog.showMessageBox(win, {
    type: "warning",
    title: "Restore from backup",
    message: `Replace your library with “${path.basename(backupFile)}”?`,
    detail:
      "Everything currently in HighlightFlow will be replaced by this backup. " +
      "A copy of your current library is saved in the backups folder first, so you can undo this by restoring that copy.",
    buttons: ["Cancel", "Restore"],
    defaultId: 0,
    cancelId: 0,
  });
  if (response !== 1) return;

  await flushRenderer(win);
  allowUnload = true;
  await win.loadURL(LOADING_HTML).catch(() => {});
  allowUnload = false;
  stopServer();

  let safetyCopy = null;
  let failure = null;
  try {
    safetyCopy = await withFileRetries(() => backups.restoreDatabase({ database, backupFile, backupDir }));
  } catch (err) {
    failure = err;
  }

  try {
    await bootServer();
    await win.loadURL(baseUrl);
  } catch (err) {
    dialog.showErrorBox("HighlightFlow couldn't restart", err instanceof Error ? err.message : String(err));
    app.quit();
    return;
  }

  if (failure) {
    dialog.showErrorBox(
      "Restore failed",
      `${failure instanceof Error ? failure.message : failure}` +
        (safetyCopy ? `\n\nYour library before the restore was saved as ${path.basename(safetyCopy)}.` : ""),
    );
  } else {
    void dialog.showMessageBox(win, {
      type: "info",
      title: "Library restored",
      message: `Restored “${path.basename(backupFile)}”.`,
      detail: safetyCopy ? `Your previous library was saved as ${path.basename(safetyCopy)}.` : undefined,
    });
  }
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

  // The page blocks unload while it has unsaved edits (beforeunload). Electron
  // would silently cancel the navigation, so ask instead.
  win.webContents.on("will-prevent-unload", (event) => {
    if (allowUnload) {
      event.preventDefault(); // leave anyway
      return;
    }
    const choice = dialog.showMessageBoxSync(win, {
      type: "warning",
      title: "Unsaved changes",
      message: "Your latest changes haven't been saved.",
      detail: "Leave this page anyway? Those changes will be lost.",
      buttons: ["Stay", "Leave"],
      defaultId: 0,
      cancelId: 0,
    });
    if (choice === 1) event.preventDefault();
  });

  // Closing waits for the last save. If it fails, the user decides.
  let closing = false;
  win.on("close", (event) => {
    if (closing) return;
    event.preventDefault();
    closing = true;
    void (async () => {
      const saved = await flushRenderer(win);
      if (!saved) {
        const { response } = await dialog.showMessageBox(win, {
          type: "warning",
          title: "Unsaved changes",
          message: "Your latest changes couldn't be saved.",
          detail: "If you close now, those changes will be lost. Keep HighlightFlow open to retry.",
          buttons: ["Keep Open", "Close Anyway"],
          defaultId: 0,
          cancelId: 0,
        });
        if (response === 0) {
          closing = false;
          return;
        }
      }
      win.destroy(); // skips beforeunload: everything is saved, or the user chose to discard
    })();
  });

  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
    if (BrowserWindow.getAllWindows().length === 0) app.quit();
  });

  return win;
}

/** File → Projects / Library: save first, then go to that page. */
async function openPage(pathname) {
  const win = mainWindow;
  if (!win || !baseUrl) return;
  await flushRenderer(win);
  await win.loadURL(`${baseUrl}${pathname}`).catch(() => {}); // a "Stay" answer to the unsaved-changes prompt rejects
}

function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        { label: "Projects", accelerator: "CmdOrCtrl+Shift+P", click: () => void openPage("/") },
        { label: "Library (all moments)", accelerator: "CmdOrCtrl+Shift+L", click: () => void openPage("/library") },
        { type: "separator" },
        { label: "Back Up Now", click: () => void backUpNow() },
        { label: "Restore from Backup…", click: () => void restoreFromBackup() },
        {
          label: "Open Backups Folder",
          click: () => {
            const { backupDir } = dataPaths();
            fs.mkdirSync(backupDir, { recursive: true });
            void shell.openPath(backupDir);
          },
        },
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

    backUpOnLaunch();

    try {
      await bootServer();
      await mainWindow?.loadURL(baseUrl);
    } catch (err) {
      const detail = isPackaged ? `\n\nDetails are in ${dataPaths().logFile}` : "";
      dialog.showErrorBox("HighlightFlow couldn't start", `${err instanceof Error ? err.message : err}${detail}`);
      app.quit();
    }
  });

  app.on("window-all-closed", () => app.quit());
  // will-quit, not before-quit: before-quit fires before windows close, which
  // would kill the server while the window is still saving its last edits.
  app.on("will-quit", stopServer);
  process.on("exit", stopServer);
}
