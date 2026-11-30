/**
 * Web API Adapter for Clipoda
 * Provides full compatibility for browser environments (Chrome, Firefox, Edge, Safari)
 * whether opened locally (http://localhost:4000) or remotely (e.g. clipoda.netlify.app).
 * Connects seamlessly to the local background engine if running, or falls back to
 * pure browser-native execution.
 */

export function initWebApiAdapter() {
  if (window.electronAPI) {
    return;
  }

  const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  let API_BASE = isLocalHost ? window.location.origin : 'http://127.0.0.1:4000';
  let isLocalEngineAvailable = isLocalHost;

  // Background health check
  fetch(`${API_BASE}/api/health`, { method: 'GET' })
    .then((r) => r.ok && r.json())
    .then((data) => {
      if (data && data.status === 'ok') {
        isLocalEngineAvailable = true;
        if (window.electronAPI) window.electronAPI.isEngineOnline = true;
        console.log('🟢 Clipoda Local Hardware Engine connected successfully!');
      }
    })
    .catch(() => {
      isLocalEngineAvailable = false;
      if (window.electronAPI) window.electronAPI.isEngineOnline = false;
      console.log('🌐 Clipoda running in Pure Web / Netlify Client Mode.');
    });

  const progressCallbacks = new Set();
  let eventSource = null;

  function ensureEventSource() {
    if (!isLocalEngineAvailable) return;
    if (!eventSource) {
      try {
        eventSource = new EventSource(`${API_BASE}/api/ffmpeg/progress`);
        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            progressCallbacks.forEach((cb) => {
              try {
                cb(data);
              } catch (e) {
                console.warn('Progress callback error:', e);
              }
            });
          } catch (err) {
            console.warn('SSE message parse error:', err);
          }
        };
      } catch (e) {
        console.warn('EventSource initialization note:', e);
      }
    }
  }

  window.electronAPI = {
    isDesktop: false,
    isLocalWeb: true,
    isEngineOnline: isLocalEngineAvailable,

    // Open native video file selection dialog
    openVideoDialog: async () => {
      if (!isLocalEngineAvailable) {
        return null; // Triggers fallback to HTML5 file input in browser
      }
      try {
        const res = await fetch(`${API_BASE}/api/dialog/open-video`, { method: 'POST' });
        const data = await res.json();
        if (data && data.path) {
          return {
            path: data.path,
            name: data.name || data.path.split(/[/\\]/).pop(),
            size: data.size || 0,
            fileUrl: `${API_BASE}/api/video/stream?path=${encodeURIComponent(data.path)}`,
          };
        }
        return null;
      } catch (err) {
        console.warn('Local engine openVideoDialog unavailable, falling back to browser picker');
        isLocalEngineAvailable = false;
        if (window.electronAPI) window.electronAPI.isEngineOnline = false;
        return null;
      }
    },

    // Open native subtitle file selection dialog
    openSubtitleDialog: async () => {
      if (!isLocalEngineAvailable) {
        return null; // Triggers fallback to HTML5 file input
      }
      try {
        const res = await fetch(`${API_BASE}/api/dialog/open-subtitle`, { method: 'POST' });
        const data = await res.json();
        if (data && data.path) {
          return {
            path: data.path,
            name: data.name || data.path.split(/[/\\]/).pop(),
            content: data.content || '',
          };
        }
        return null;
      } catch (err) {
        return null;
      }
    },

    // Open native destination folder dialog
    selectFolderDialog: async () => {
      if (!isLocalEngineAvailable) {
        return null;
      }
      try {
        const res = await fetch(`${API_BASE}/api/dialog/select-folder`, { method: 'POST' });
        const data = await res.json();
        return data?.path || null;
      } catch (err) {
        return null;
      }
    },

    // Open native save ZIP dialog
    saveZipDialog: async (defaultName) => {
      if (!isLocalEngineAvailable) {
        return null; // Falls back to standard browser zip download
      }
      try {
        const res = await fetch(`${API_BASE}/api/dialog/save-zip`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ defaultName }),
        });
        const data = await res.json();
        return data?.path || null;
      } catch (err) {
        return null;
      }
    },

    // Write file to local disk
    writeFile: async (filePath, bufferBase64) => {
      if (!isLocalEngineAvailable) {
        return { success: false, error: 'Local engine not connected' };
      }
      try {
        const res = await fetch(`${API_BASE}/api/fs/write-file`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath, bufferBase64 }),
        });
        return await res.json();
      } catch (err) {
        return { success: false, error: err.message };
      }
    },

    // Trim single clip
    trimVideoClip: async (params) => {
      if (!isLocalEngineAvailable) {
        return { success: false, error: 'Local engine required for direct trimming' };
      }
      try {
        const res = await fetch(`${API_BASE}/api/ffmpeg/trim-clip`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        return await res.json();
      } catch (err) {
        return { success: false, error: err.message };
      }
    },

    // Batch trim all clips
    batchTrimClips: async (params) => {
      if (!isLocalEngineAvailable) {
        return { success: false, error: 'Local engine required for batch trimming' };
      }
      try {
        ensureEventSource();
        const res = await fetch(`${API_BASE}/api/ffmpeg/batch-trim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        return await res.json();
      } catch (err) {
        return { success: false, error: err.message };
      }
    },

    // Subscribe to progress
    onTrimProgress: (callback) => {
      ensureEventSource();
      progressCallbacks.add(callback);
      return () => {
        progressCallbacks.delete(callback);
      };
    },

    // Open folder in system file manager
    openFolder: async (folderPath) => {
      if (!isLocalEngineAvailable) return false;
      try {
        const res = await fetch(`${API_BASE}/api/shell/open-folder`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderPath }),
        });
        const data = await res.json();
        return !!data.success;
      } catch {
        return false;
      }
    },

    // Probe video duration, codecs, subtitles
    probeVideo: async (filePath) => {
      if (!isLocalEngineAvailable || !filePath) return null;
      try {
        const res = await fetch(`${API_BASE}/api/video/probe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath }),
        });
        return await res.json();
      } catch (err) {
        return null;
      }
    },

    // Extract text subtitles
    extractSubtitles: async (filePath) => {
      if (!isLocalEngineAvailable || !filePath) return { success: false };
      try {
        const res = await fetch(`${API_BASE}/api/video/extract-subtitles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath }),
        });
        return await res.json();
      } catch (err) {
        return { success: false, error: err.message };
      }
    },

    // Ensure playable container
    ensurePlayableMp4: async (filePath) => {
      if (!isLocalEngineAvailable || !filePath) {
        return {
          success: true,
          path: filePath || '',
          fileUrl: filePath || '',
          originalPath: filePath || '',
          remuxed: false,
        };
      }
      try {
        const res = await fetch(`${API_BASE}/api/video/ensure-playable`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath }),
        });
        const data = await res.json();
        if (data && data.success && data.path) {
          data.fileUrl = `${API_BASE}/api/video/stream?path=${encodeURIComponent(data.path)}`;
        }
        return data;
      } catch (err) {
        return {
          success: false,
          path: filePath,
          fileUrl: filePath,
          originalPath: filePath,
          error: err.message,
        };
      }
    },

    getClipPreview: async (filePath, startTimeSec, durationSec, isPrefetch = false) => {
      if (!isLocalEngineAvailable || !filePath) return null;
      try {
        const res = await fetch(`${API_BASE}/api/video/clip-preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath, startTimeSec, durationSec, isPrefetch }),
        });
        const data = await res.json();
        if (data && data.success && data.path) {
          data.fileUrl = `${API_BASE}/api/video/stream?path=${encodeURIComponent(data.path)}`;
        }
        return data;
      } catch (err) {
        return { success: false, error: err.message };
      }
    },

    openInVlc: async (filePath, startTimeSec) => {
      // In web browser mode, VLC cannot be directly spawned from browser JS
      return { success: false, error: 'External player launch only available in Desktop App' };
    },

    // Stream local browser File to local server cache so native FFmpeg can process and stream MKV
    uploadFile: async (file) => {
      if (!isLocalEngineAvailable || !file) return null;
      try {
        const res = await fetch(`${API_BASE}/api/upload`, {
          method: 'POST',
          headers: {
            'x-file-name': encodeURIComponent(file.name),
            'Content-Type': 'application/octet-stream',
          },
          body: file,
        });
        const data = await res.json();
        if (data && data.path) {
          return {
            path: data.path,
            name: file.name,
            size: data.size || file.size,
            fileUrl: `${API_BASE}/api/video/stream?path=${encodeURIComponent(data.path)}`,
          };
        }
        return null;
      } catch (err) {
        console.warn('uploadFile to local engine failed:', err);
        return null;
      }
    },
  };
}
