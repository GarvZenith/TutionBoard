const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('WindowsApp', {
  startLocalServer: (port) => ipcRenderer.invoke('server:start-local', port),
  getLanInfo: () => ipcRenderer.invoke('server:get-lan-info'),
  openClassroom: (url) => ipcRenderer.invoke('app:open-classroom', url),
  recognizeInk: (strokes, lang, aspect) => ipcRenderer.invoke('ink:recognize', { strokes, lang, aspect }),
  getScreenSources: () => ipcRenderer.invoke('screen:sources'),
  selectScreenSource: (id, withAudio) => ipcRenderer.invoke('screen:select', { id, withAudio }),
  startSpeech: (lang) => ipcRenderer.invoke('speech:start', { lang }),
  stopSpeech: () => ipcRenderer.invoke('speech:stop'),
  onSpeechResult: (cb) => {
    const handler = (_, data) => cb(data);
    ipcRenderer.on('speech:result', handler);
    return () => ipcRenderer.removeListener('speech:result', handler);
  },
  onSpeechError: (cb) => {
    const handler = (_, msg) => cb(msg);
    ipcRenderer.on('speech:error', handler);
    return () => ipcRenderer.removeListener('speech:error', handler);
  },
});
