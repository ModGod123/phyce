const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  get: (k) => ipcRenderer.invoke('store:get', k),
  set: (k, v) => ipcRenderer.invoke('store:set', k, v),
  del: (k) => ipcRenderer.invoke('store:del', k),
  fullscreen: (on) => ipcRenderer.invoke('app:fullscreen', on),
  quit: () => ipcRenderer.invoke('app:quit'),
  relaunch: () => ipcRenderer.invoke('app:relaunch'),
});
