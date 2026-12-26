// AuraWord desktop shell: frameless window that loads the bundled UI from disk.
// No HTTP server, no localhost, no external browser: every network request is cancelled at session level.
const { app, BrowserWindow, ipcMain, dialog, session, shell, screen, protocol, net } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');

const uiFile = () => {
  const local = path.join(__dirname, 'dist', 'index.html');
  return fs.existsSync(local) ? local : path.join(__dirname, '..', 'dist', 'index.html');
};

let win;

// Offline speech models (Vosk, ru/de/en) are served from <resources>/models through a private, non-network scheme.
// This is NOT an HTTP server: the scheme is resolved inside the app process and never touches a socket.
protocol.registerSchemesAsPrivileged([{ scheme: 'aura-model', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
const modelDirs = () => [path.join(process.resourcesPath || '', 'models'), path.join(__dirname, 'models'), path.join(__dirname, '..', 'models')];
function registerModelProtocol() {
  protocol.handle('aura-model', async (req) => {
    const name = path.basename(new URL(req.url).pathname);
    const cors = { 'Access-Control-Allow-Origin': '*' };
    if (!/^(ru|de|en)\.tar\.gz$/.test(name)) return new Response('forbidden', { status: 403, headers: cors });
    const file = modelDirs().map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
    if (!file) return new Response('model not installed', { status: 404, headers: cors });
    const r = await net.fetch(pathToFileURL(file).toString(), { bypassCustomProtocolHandlers: true });
    return new Response(r.body, { status: 200, headers: { ...cors, 'Content-Type': 'application/gzip' } });
  });
}
const statePath = () => path.join(app.getPath('userData'), 'window-state.json');
function loadState() { try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { return {}; } }
function saveState() {
  if (!win || win.isDestroyed()) return;
  const b = win.isMaximized() ? (loadState().bounds ?? win.getNormalBounds()) : win.getBounds();
  try { fs.writeFileSync(statePath(), JSON.stringify({ bounds: win.isMaximized() ? win.getNormalBounds() : b, max: win.isMaximized() })); } catch { /* ignore */ }
}

function create() {
  const st = loadState();
  const wa = screen.getPrimaryDisplay().workArea;
  let bounds = st.bounds ?? { width: Math.min(1440, wa.width), height: Math.min(900, wa.height) };
  // restore only if the saved rectangle is still visible on some monitor (multi-monitor / unplugged display)
  if (bounds.x !== undefined && !screen.getAllDisplays().some((d) => { const a = d.workArea; return bounds.x < a.x + a.width - 80 && bounds.x + bounds.width > a.x + 80 && bounds.y >= a.y - 10 && bounds.y < a.y + a.height - 80; })) {
    bounds = { width: bounds.width, height: bounds.height };
  }
  win = new BrowserWindow({
    ...bounds, minWidth: 900, minHeight: 600,
    frame: false,                  // custom title bar is part of the UI (see src/ui/Header.tsx)
    thickFrame: true,              // keeps native resize borders / Aero Snap on Windows
    resizable: true,
    backgroundColor: '#f5f5f5',
    title: 'AuraWord',
    show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(uiFile());
  win.once('ready-to-show', () => { if (st.max) win.maximize(); win.show(); });
  win.on('maximize', () => win.webContents.send('aw:max', true));
  win.on('unmaximize', () => win.webContents.send('aw:max', false));
  win.on('close', saveState);
  win.webContents.on('did-finish-load', () => win.webContents.send('aw:max', win.isMaximized()));
  // closing is delegated to the renderer's "unsaved changes" guard through beforeunload
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Закрыть без сохранения', 'Отмена'], defaultId: 1, cancelId: 1, message: 'В документе есть несохранённые изменения.' });
    if (choice === 0) e.preventDefault();
  });
  // the UI never navigates; external links open in the system browser only on explicit user action (https)
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

// Hard guarantee: only file:, data:, blob:, devtools: and chrome-extension-less internal schemes are allowed. http(s)/ws to anything (incl. localhost) is cancelled.
function lockNetwork() {
  session.defaultSession.webRequest.onBeforeRequest((details, cb) => cb({ cancel: /^(https?|wss?|ftp):/i.test(details.url) }));
  const allowed = ['clipboard-read', 'clipboard-sanitized-write', 'media', 'fullscreen'];
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.includes(perm));
}

ipcMain.on('aw:min', () => win?.minimize());
ipcMain.on('aw:max', () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()));
ipcMain.on('aw:close', () => win?.close());

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { lockNetwork(); registerModelProtocol(); create(); });
  app.on('window-all-closed', () => app.quit());
}
