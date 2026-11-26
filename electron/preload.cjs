const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('tapkeepShell', {
  desktop: true,
})
