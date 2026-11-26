/**
 * Desktop Project Storage Service using IndexedDB
 * Allows saving extracted screenshots and locked lines locally with large storage capacity.
 */

const DB_NAME = 'ClipodaDB';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class DesktopProjectStorageService {
  /**
   * Save or update a project in IndexedDB
   */
  static async saveProject(project) {
    if (!project || !project.id) return;
    const db = await openDB();

    const isVideoClips = project.type === 'video_clips';
    const boundCount = isVideoClips
      ? (project.lines || []).filter((l) => !!l.boundClip).length
      : (project.lines || []).filter((l) => !!l.boundFrame?.uri).length;

    let previewUri = '';
    const firstBound = project.lines.find((l) => !!l.boundFrame?.uri);
    if (firstBound && firstBound.boundFrame?.uri) {
      previewUri = firstBound.boundFrame.uri;
    } else if (project.allFrames && project.allFrames.length > 0 && project.allFrames[0]?.uri) {
      previewUri = project.allFrames[0].uri;
    }

    // Sanitize videoFile to avoid serializing multi-gigabyte DOM File/Blob objects into IndexedDB
    let safeVideoFile = null;
    if (project.videoFile) {
      safeVideoFile = {
        name: project.videoFile.name || project.videoName || 'video.mp4',
        path: project.videoFile.path || project.videoFile.filePath || '',
        filePath: project.videoFile.filePath || project.videoFile.path || '',
        fileUrl: project.videoFile.fileUrl || (project.videoFile.path ? `file://${project.videoFile.path}` : ''),
        size: project.videoFile.size || 0,
      };
    }

    const projectToStore = {
      ...project,
      videoFile: safeVideoFile,
      type: project.type || 'screenshots',
      savedAt: Date.now(),
      boundCount,
      previewUri,
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(projectToStore);

      req.onsuccess = () => resolve(projectToStore);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Get all saved project summaries
   */
  static async getSavedProjects() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const list = req.result || [];
        const summaries = list.map((p) => ({
          id: p.id,
          type: p.type || 'screenshots',
          videoName: p.videoName || 'Untitled Video',
          subtitleFileName: p.subtitleFileName || '',
          totalLines: p.totalLines || (p.lines ? p.lines.length : 0),
          boundCount: p.boundCount || 0,
          totalFrames: p.totalFrames || (p.allFrames ? p.allFrames.length : 0),
          previewUri: p.previewUri || '',
          savedAt: p.savedAt || Date.now(),
        }));
        summaries.sort((a, b) => b.savedAt - a.savedAt);
        resolve(summaries);
      };
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Load full project by ID
   */
  static async loadProject(id) {
    if (!id) return null;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Delete a project by ID
   */
  static async deleteProject(id) {
    if (!id) return;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);

      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }
}
