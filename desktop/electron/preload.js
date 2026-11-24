const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openVideoDialog: () => ipcRenderer.invoke('dialog:openVideo'),
  openSubtitleDialog: () => ipcRenderer.invoke('dialog:openSubtitle'),
  saveZipDialog: (defaultName) => ipcRenderer.invoke('dialog:saveZip', defaultName),
  writeFile: (filePath, bufferBase64) => ipcRenderer.invoke('fs:writeFile', filePath, bufferBase64),
  uploadVideoToTwelveLabs: (apiKey, indexId, filePath) =>
    ipcRenderer.invoke('twelvelabs:uploadVideo', { apiKey, indexId, filePath }),
  isDesktop: true,
});

