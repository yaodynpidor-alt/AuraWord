const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('auraDesktop', {
  minimize: () => ipcRenderer.send('aw:min'),
  toggleMaximize: () => ipcRenderer.send('aw:max'),
  isDesktop: true,
  modelUrl: (lang) => 'aura-model://models/' + encodeURIComponent(lang) + '.tar.gz',
  close: () => ipcRenderer.send('aw:close'),
  onMaximize: (cb) => ipcRenderer.on('aw:max', (_e, m) => cb(m)),
});
