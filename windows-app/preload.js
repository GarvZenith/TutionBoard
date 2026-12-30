const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('WindowsApp', {
  startLocalServer: (port) => ipcRenderer.invoke('server:start-local', port),
  getLanInfo: () => ipcRenderer.invoke('server:get-lan-info'),
  openClassroom: (url) => ipcRenderer.invoke('app:open-classroom', url),
  recognizeInk: (strokes, lang, aspect) => ipcRenderer.invoke('ink:recognize', { strokes, lang, aspect }),
});
