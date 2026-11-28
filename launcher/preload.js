const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('harvest', {
  state: () => ipcRenderer.invoke('harvest:state'),
  play: () => ipcRenderer.invoke('harvest:play'),
  settings: () => ipcRenderer.invoke('harvest:settings'),
  saves: () => ipcRenderer.invoke('harvest:saves'),
  licenses: () => ipcRenderer.invoke('harvest:licenses'),
  addresses: () => ipcRenderer.invoke('harvest:addresses'),
  onlineSaves: () => ipcRenderer.invoke('harvest:onlineSaves'),
  quality: value => ipcRenderer.invoke('harvest:quality', value),
  online: options => ipcRenderer.invoke('harvest:online', options),
  engineInfo: () => ipcRenderer.invoke('harvest:engineInfo'),
  prefs: () => ipcRenderer.invoke('harvest:prefs'),
  ping: address => ipcRenderer.invoke('harvest:ping', address),
  copy: text => ipcRenderer.invoke('harvest:copy', text),
  stop: () => ipcRenderer.invoke('harvest:stop'),
  scan: extra => ipcRenderer.invoke('harvest:scan', extra),
  favorites: list => ipcRenderer.invoke('harvest:favorites', list),
  onStatus: callback => ipcRenderer.on('harvest:status', (_event, value) => callback(value))
});
