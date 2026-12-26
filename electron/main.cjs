// AuraWord desktop shell: frameless window that loads the bundled UI from disk (no server, no browser).
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

let win;
function create() {
  win = new BrowserWindow({
    width: 1920, height: 1080, minWidth: 900, minHeight: 600,
    frame: false,                 // custom title bar is part of the UI
    backgroundColor: '#f5f5f5',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, app.isPackaged ? 'dist' : '../dist', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('maximize', () => win.webContents.send('aw:max', true));
  win.on('unmaximize', () => win.webContents.send('aw:max', false));
  // closing is delegated to the renderer's "unsaved changes" guard through beforeunload
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Закрыть без сохранения', 'Отмена'], defaultId: 1, cancelId: 1, message: 'В документе есть несохранённые изменения.' });
    if (choice === 0) e.preventDefault();
  });
}
ipcMain.on('aw:min', () => win?.minimize());
ipcMain.on('aw:max', () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()));
ipcMain.on('aw:close', () => win?.close());
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
