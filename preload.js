const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('browser', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  clearData: (options) => ipcRenderer.invoke('privacy:clear', options),
  restart: () => ipcRenderer.invoke('app:restart'),
  openDownloads: () => ipcRenderer.invoke('downloads:openFolder'),
  openFile: (filePath) => ipcRenderer.invoke('downloads:openFile', filePath),
  showInFolder: (filePath) => ipcRenderer.invoke('downloads:showInFolder', filePath),
  deleteFile: (filePath) => ipcRenderer.invoke('downloads:deleteFile', filePath),

  onNewTab: (callback) => {
    ipcRenderer.on('browser:new-tab', (event, url) => callback(url));
  },

  onSettingsChanged: (callback) => {
    ipcRenderer.on('settings:changed', (event, settings) => callback(settings));
  },

  onHistoryClear: (callback) => {
    ipcRenderer.on('history:clear', () => callback());
  },

  onNav: (callback) => {
    ipcRenderer.on('nav', (event, direction) => callback(direction));
  },


  onShortcut: (callback) => {
    ipcRenderer.on('ui:shortcut', (event, key) => callback(key));
  },

  onDownloadEvent: (callback) => {
    ipcRenderer.on('download:event', (event, payload) => callback(payload));
  }
});
