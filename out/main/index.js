"use strict";
const electron = require("electron");
const path = require("path");
if (process.platform === "darwin") {
  electron.app.dock.hide();
}
function readClipboardTyped() {
  const img = electron.clipboard.readImage();
  if (!img.isEmpty()) {
    const dataUrl = `data:image/png;base64,${img.toPNG().toString("base64")}`;
    const { width, height } = img.getSize();
    return { type: "image", data: dataUrl, meta: { width, height } };
  }
  const text = electron.clipboard.readText().trim();
  if (!text) return null;
  if (text.startsWith("<svg")) {
    return { type: "svg", data: text };
  }
  return { type: "markdown", data: text };
}
function createWindow() {
  const win = new electron.BrowserWindow({
    width: 600,
    height: 700,
    minWidth: 320,
    minHeight: 240,
    resizable: true,
    alwaysOnTop: true,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    // 起動直後は非表示。ホットキーで初回表示する
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: "AI Pin Viewer",
    visibleOnAllWorkspaces: true
  });
  win.setAlwaysOnTop(true, "floating");
  win.on("close", (e) => {
    e.preventDefault();
    win.hide();
  });
  if (process.env["ELECTRON_RENDERER_URL"]) {
    win.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    electron.shell.openExternal(url);
    return { action: "deny" };
  });
  return win;
}
electron.app.whenReady().then(() => {
  electron.app.setLoginItemSettings({
    openAtLogin: true,
    openAsHidden: true
  });
  const win = createWindow();
  electron.globalShortcut.register("CommandOrControl+Shift+P", () => {
    if (win.isVisible()) {
      win.hide();
    } else {
      win.show();
      win.focus();
    }
  });
  electron.ipcMain.handle("clipboard:read", () => readClipboardTyped());
  electron.ipcMain.handle("clipboard:write", (_, payload) => {
    if (payload.type === "image") {
      electron.clipboard.writeImage(electron.nativeImage.createFromDataURL(payload.data));
    } else {
      electron.clipboard.writeText(payload.data);
    }
  });
  electron.app.on("activate", () => {
    if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
electron.app.on("will-quit", () => {
  electron.globalShortcut.unregisterAll();
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") electron.app.quit();
});
