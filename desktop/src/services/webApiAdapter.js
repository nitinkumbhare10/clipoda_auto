/**
 * Web API Adapter for Clipoda
 * Provides full compatibility for browser environments (Chrome, Firefox, Edge, Safari)
 * connected to the local Clipoda offline web server (localhost).
 * Transparently translates window.electronAPI calls into local REST and SSE endpoints.
 */

export function initWebApiAdapter() {
  if (window.electronAPI) {
    return;
  }

  const API_BASE = window.location.origin;
  const progressCallbacks = new Set();
  let eventSource = null;

  function ensureEventSource() {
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
        eventSource.onerror = () => {
          // Automatic retry handled by EventSource
        };
      } catch (e) {
        console.warn('EventSource initialization note:', e);
      }
    }
  }

  window.electronAPI = {
    isDesktop: false,
    isLocalWeb: true,

    // Open native video file selection dialog
    openVideoDialog: async () => {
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
        console.error('openVideoDialog error:', err);
        return null;
      }
    },

    // Open native subtitle file selection dialog
    openSubtitleDialog: async () => {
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
        console.error('openSubtitleDialog error:', err);
        return null;
      }
    },

    // Open native destination folder dialog
    selectFolderDialog: async () => {
      try {
        const res = await fetch(`${API_BASE}/api/dialog/select-folder`, { method: 'POST' });
        const data = await res.json();
        return data?.path || null;
      } catch (err) {
        console.error('selectFolderDialog error:', err);
        return null;
      }
    },

    // Open native save ZIP dialog
    saveZipDialog: async (defaultName) => {
      try {
        const res = await fetch(`${API_BASE}/api/dialog/save-zip`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ defaultName }),
        });
        const data = await res.json();
        return data?.path || null;
      } catch (err) {
        console.error('saveZipDialog error:', err);
        return null;
      }
    },

    // Write file to local disk (e.g. ZIP base64)
    writeFile: async (filePath, bufferBase64) => {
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

    // Batch trim all clips with live progress
    batchTrimClips: async (params) => {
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

    // Subscribe to batch trim progress updates
    onTrimProgress: (callback) => {
      ensureEventSource();
      progressCallbacks.add(callback);
      return () => {
        progressCallbacks.delete(callback);
      };
    },

    // Open folder in system file manager (xdg-open / explorer)
    openFolder: async (folderPath) => {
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
      try {
        const res = await fetch(`${API_BASE}/api/video/probe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath }),
        });
        return await res.json();
      } catch (err) {
        console.error('probeVideo error:', err);
        return null;
      }
    },

    // Extract text subtitles from embedded MKV streams
    extractSubtitles: async (filePath) => {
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

    // Ensure playable container and faststart HTTP streaming
    ensurePlayableMp4: async (filePath) => {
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
          fileUrl: `${API_BASE}/api/video/stream?path=${encodeURIComponent(filePath)}`,
          originalPath: filePath,
          error: err.message,
        };
      }
    },

    // Fallback: Upload local browser file to server temp directory
    uploadFile: async (file) => {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE}/api/upload`, {
        method: 'POST',
        body: formData,
      });
      return await res.json();
    },
  };

  console.log('✅ Clipoda Local Web API Adapter Initialized for offline browser session.');
}
