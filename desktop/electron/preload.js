const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openVideoDialog: () => ipcRenderer.invoke('dialog:openVideo'),
  openSubtitleDialog: () => ipcRenderer.invoke('dialog:openSubtitle'),
  saveZipDialog: (defaultName) => ipcRenderer.invoke('dialog:saveZip', defaultName),
  selectFolderDialog: () => ipcRenderer.invoke('dialog:selectFolder'),
  writeFile: (filePath, bufferBase64) => ipcRenderer.invoke('fs:writeFile', filePath, bufferBase64),
  trimVideoClip: (params) => ipcRenderer.invoke('ffmpeg:trimClip', params),
  batchTrimClips: (params) => ipcRenderer.invoke('ffmpeg:batchTrim', params),
  onTrimProgress: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('ffmpeg:trimProgress', handler);
    return () => ipcRenderer.removeListener('ffmpeg:trimProgress', handler);
  },
  uploadVideoToTwelveLabs: (apiKey, indexId, filePath) =>
    ipcRenderer.invoke('twelvelabs:uploadVideo', { apiKey, indexId, filePath }),
  openFolder: (folderPath) => ipcRenderer.invoke('shell:openPath', folderPath),
  probeVideo: (filePath) => ipcRenderer.invoke('video:probe', filePath),
  extractSubtitles: (filePath) => ipcRenderer.invoke('video:extractSubtitles', filePath),
  extractAudioForTranscription: (filePath, chunkSeconds = 600) =>
    ipcRenderer.invoke('audio:extractForTranscription', { filePath, chunkSeconds }),
  onAudioExtractProgress: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('audio:extractProgress', handler);
    return () => ipcRenderer.removeListener('audio:extractProgress', handler);
  },
  ensurePlayableMp4: (filePath) => ipcRenderer.invoke('video:ensurePlayableMp4', filePath),
  getClipPreview: (filePath, startTimeSec, durationSec, isPrefetch = false) =>
    ipcRenderer.invoke('video:getClipPreview', { filePath, startTimeSec, durationSec, isPrefetch }),
  openInVlc: (filePath, startTimeSec) =>
    ipcRenderer.invoke('video:openInVlc', { filePath, startTimeSec }),
  saveAiKeys: (keys) => ipcRenderer.invoke('ai:saveKeys', keys),
  isDesktop: true,
});

// Synchronous snapshot of persisted AI keys, available before React mounts.
let persistedAiKeys = {};
try {
  persistedAiKeys = ipcRenderer.sendSync('ai:getKeys') || {};
} catch {
  persistedAiKeys = {};
}
contextBridge.exposeInMainWorld('aiKeys', persistedAiKeys);

