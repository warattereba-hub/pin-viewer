import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  version: process.versions.electron,
  readClipboard:  () => ipcRenderer.invoke('clipboard:read'),
  // アクティブタブの内容を書き戻す { type: 'image'|'text', data }
  copyContent: (payload) => ipcRenderer.invoke('clipboard:write', payload)
})
