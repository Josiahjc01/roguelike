const { app, BrowserWindow, ipcMain, screen } = require('electron')
const fs = require('fs/promises')
const path = require('path')

/** Spacewar (480) for local Steam overlay tests; set TAPKEEP_STEAM_APP_ID before depot upload. */
const STEAM_APP_ID = Number(process.env.TAPKEEP_STEAM_APP_ID || 480)
let steamClient = null
try {
  // Optional native addon — absent in browser builds and when Steam isn't running.
  const steamworks = require('steamworks.js')
  steamClient = steamworks.init(STEAM_APP_ID)
} catch {
  steamClient = null
}

function saveFilePath(key) {
  const safe = String(key).replace(/[^a-zA-Z0-9._-]/g, '_')
  return path.join(app.getPath('userData'), `${safe}.json`)
}

ipcMain.handle('tapkeep:save:load', async (_event, key) => {
  const target = saveFilePath(key)
  try {
    return await fs.readFile(target, 'utf8')
  } catch {
    try {
      return await fs.readFile(`${target}.bak`, 'utf8')
    } catch {
      return null
    }
  }
})

ipcMain.handle('tapkeep:save:write', async (_event, key, value) => {
  const target = saveFilePath(key)
  const tmp = `${target}.tmp`
  const bak = `${target}.bak`
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  try {
    await fs.copyFile(target, bak)
  } catch {
    /* first write has no prior save */
  }
  await fs.writeFile(tmp, String(value), 'utf8')
  await fs.rename(tmp, target)
})

ipcMain.handle('tapkeep:save:clear', async (_event, key) => {
  const target = saveFilePath(key)
  for (const file of [target, `${target}.bak`, `${target}.tmp`]) {
    try {
      await fs.unlink(file)
    } catch {
      /* already absent */
    }
  }
})

ipcMain.on('tapkeep:steam:available', (event) => {
  event.returnValue = Boolean(steamClient)
})

ipcMain.handle('tapkeep:steam:unlock', (_event, id) => {
  if (!steamClient) return false
  try {
    return Boolean(steamClient.achievement.activate(String(id)))
  } catch {
    return false
  }
})

ipcMain.on('tapkeep:steam:overlay', (event) => {
  if (!steamClient) {
    event.returnValue = false
    return
  }
  try {
    // steamworks.js exposes overlay activity via overlay.* when present.
    event.returnValue = Boolean(steamClient.overlay?.isEnabled?.() ?? steamClient.overlay?.enabled)
  } catch {
    event.returnValue = false
  }
})

ipcMain.on('tapkeep:steam:id', (event) => {
  if (!steamClient) {
    event.returnValue = null
    return
  }
  try {
    event.returnValue = String(steamClient.localplayer?.getSteamId?.()?.steamId64 ?? '') || null
  } catch {
    event.returnValue = null
  }
})

ipcMain.on('tapkeep:steam:language', (event) => {
  if (!steamClient) {
    event.returnValue = null
    return
  }
  try {
    event.returnValue = String(steamClient.apps?.currentGameLanguage?.() ?? '') || null
  } catch {
    event.returnValue = null
  }
})

ipcMain.handle('tapkeep:steam:readCloud', (_event, name) => {
  if (!steamClient?.cloud) return null
  try {
    return steamClient.cloud.readFile(String(name))
  } catch {
    return null
  }
})

ipcMain.handle('tapkeep:steam:writeCloud', (_event, name, data) => {
  if (!steamClient?.cloud) return false
  try {
    return Boolean(steamClient.cloud.writeFile(String(name), String(data)))
  } catch {
    return false
  }
})

ipcMain.on('tapkeep:window:fullscreen', (event, on) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win) win.setFullScreen(Boolean(on))
})

ipcMain.on('tapkeep:window:scale', (event, scale) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const s = Math.max(1, Math.min(4, Math.round(Number(scale) || 2)))
  if (!win || win.isFullScreen()) return
  if (win.isMaximized()) win.unmaximize()
  win.setContentSize(640 * s, 360 * s)
  win.center()
})

ipcMain.on('tapkeep:window:resolution', (event, width, height) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win) return
  const w = Math.max(640, Math.round(Number(width) || 1280))
  const h = Math.max(360, Math.round(Number(height) || 720))
  if (win.isFullScreen()) win.setFullScreen(false)
  if (win.isMaximized()) win.unmaximize()
  const area = screen.getDisplayMatching(win.getBounds()).workAreaSize
  win.setContentSize(Math.min(w, area.width), Math.min(h, area.height))
  win.center()
})

ipcMain.on('tapkeep:app:quit', () => app.quit())

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    useContentSize: true,
    backgroundColor: '#140e14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '../dist/index.html'))
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
