import { app, BrowserWindow, shell, globalShortcut, clipboard, ipcMain, nativeImage } from 'electron'
import { join } from 'path'

// Dock アイコンを非表示にしてバックグラウンドアプリ化
if (process.platform === 'darwin') {
  app.dock.hide()
}

function readClipboardTyped() {
  // priority: image > svg > markdown
  const img = clipboard.readImage()
  if (!img.isEmpty()) {
    const dataUrl = `data:image/png;base64,${img.toPNG().toString('base64')}`
    const { width, height } = img.getSize()
    return { type: 'image', data: dataUrl, meta: { width, height } }
  }

  const text = clipboard.readText().trim()
  if (!text) return null

  if (text.startsWith('<svg')) {
    return { type: 'svg', data: text }
  }

  return { type: 'markdown', data: text }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 600,
    height: 700,
    minWidth: 320,
    minHeight: 240,
    resizable: true,
    alwaysOnTop: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    // 起動直後は非表示。ホットキーで初回表示する
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: 'AI Pin Viewer',
    visibleOnAllWorkspaces: true
  })

  win.setAlwaysOnTop(true, 'floating')

  // ✕ ボタンや Cmd+W は「閉じる」ではなく「隠す」にする
  // アプリはバックグラウンドで生き続けホットキーで再表示できる
  win.on('close', (e) => {
    e.preventDefault()
    win.hide()
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  return win
}

app.whenReady().then(() => {
  // ログイン時に自動起動 + 起動後は非表示で待機
  app.setLoginItemSettings({
    openAtLogin: true,
    openAsHidden: true,
  })

  const win = createWindow()

  // グローバルホットキー: Cmd+Shift+P でウィンドウをトグル
  globalShortcut.register('CommandOrControl+Shift+P', () => {
    if (win.isVisible()) {
      win.hide()
    } else {
      win.show()
      win.focus()
    }
  })

  // クリップボード読み取り IPC
  ipcMain.handle('clipboard:read', () => readClipboardTyped())

  // クリップボード書き込み IPC
  ipcMain.handle('clipboard:write', (_, payload) => {
    if (payload.type === 'image') {
      clipboard.writeImage(nativeImage.createFromDataURL(payload.data))
    } else {
      clipboard.writeText(payload.data)
    }
  })

  // macOS: Dock クリック（今回は非表示だが念のため）
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

// macOS ではウィンドウを全部隠してもアプリを終了しない
// （window-all-closed は close イベントを preventDefault しているので発火しない）
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
