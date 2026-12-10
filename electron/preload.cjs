const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('tapkeepShell', {
  desktop: true,
  loadSave: (key) => ipcRenderer.invoke('tapkeep:save:load', key),
  writeSave: (key, value) => ipcRenderer.invoke('tapkeep:save:write', key, value),
  clearSave: (key) => ipcRenderer.invoke('tapkeep:save:clear', key),
  setFullscreen: (on) => ipcRenderer.send('tapkeep:window:fullscreen', Boolean(on)),
  setWindowScale: (scale) => ipcRenderer.send('tapkeep:window:scale', Number(scale)),
  setResolution: (w, h) => ipcRenderer.send('tapkeep:window:resolution', Number(w), Number(h)),
  quit: () => ipcRenderer.send('tapkeep:app:quit'),
  steam: {
    available: Boolean(ipcRenderer.sendSync('tapkeep:steam:available')),
    unlockAchievement: (id) => ipcRenderer.invoke('tapkeep:steam:unlock', id),
    isOverlayEnabled: () => Boolean(ipcRenderer.sendSync('tapkeep:steam:overlay')),
    getSteamId: () => ipcRenderer.sendSync('tapkeep:steam:id'),
    getLanguage: () => ipcRenderer.sendSync('tapkeep:steam:language'),
    readCloud: (name) => ipcRenderer.invoke('tapkeep:steam:readCloud', name),
    writeCloud: (name, data) => ipcRenderer.invoke('tapkeep:steam:writeCloud', name, data),
  },
})
