/* Metrobrowser — мост между интерфейсом и Electron. */

const { contextBridge, ipcRenderer } = require('electron');

function dispatchShortcut(payload) {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: payload.key,
      ctrlKey: Boolean(payload.ctrlKey),
      metaKey: Boolean(payload.metaKey),
      altKey: Boolean(payload.altKey),
      shiftKey: Boolean(payload.shiftKey),
      bubbles: true,
      cancelable: true,
    }),
  );
}

contextBridge.exposeInMainWorld('metrobrowser', {
  platform: process.platform,
  arch: process.arch,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  info: () => ipcRenderer.invoke('mb:info'),
  openExternal: (url) => ipcRenderer.send('mb:open-external', url),
  openIncognito: () => ipcRenderer.send('mb:open-incognito'),
  openDownloads: () => ipcRenderer.send('mb:open-downloads'),
  installUpdate: (url) => ipcRenderer.invoke('mb:install-update', url),
  extensions: {
    list: () => ipcRenderer.invoke('mb:extensions-list'),
    installUrl: (url) => ipcRenderer.invoke('mb:extensions-install-url', url),
    installFile: () => ipcRenderer.invoke('mb:extensions-install-file'),
    toggle: (id, enabled) => ipcRenderer.invoke('mb:extensions-toggle', id, enabled),
    remove: (id) => ipcRenderer.invoke('mb:extensions-remove', id),
  },
  onDownload: (callback) => ipcRenderer.on('mb:download', (_event, payload) => callback(payload)),
  onShortcut: (callback) => ipcRenderer.on('mb:shortcut', (_event, payload) => callback(payload)),
});

ipcRenderer.on('mb:shortcut', (_event, payload) => dispatchShortcut(payload));
ipcRenderer.on('mb:open-tab', (_event, url) => {
  window.dispatchEvent(new CustomEvent('mb:open-tab', { detail: url }));
});
