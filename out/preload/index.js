"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("electronAPI", {
  version: process.versions.electron,
  readClipboard: () => electron.ipcRenderer.invoke("clipboard:read"),
  // アクティブタブの内容を書き戻す { type: 'image'|'text', data }
  copyContent: (payload) => electron.ipcRenderer.invoke("clipboard:write", payload)
});
