import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { ClipodaFrame, ClipodaProject, SubtitleLine } from '../types';

export interface SavedProjectSummary {
  id: string;
  videoName: string;
  subtitleFileName?: string;
  totalLines: number;
  boundCount: number;
  totalFrames: number;
  previewUri?: string;
  savedAt: number;
}

const STORAGE_INDEX_KEY = '@clipoda_saved_projects_index';
const PROJECT_PREFIX = '@clipoda_project_';
const PROJECTS_BASE_DIR = `${FileSystem.documentDirectory || ''}clipoda_saved_projects/`;

export class ProjectStorageService {
  /**
   * Ensure root saved projects directory exists
   */
  private static async ensureBaseDir(): Promise<void> {
    if (!FileSystem.documentDirectory) return;
    try {
      const info = await FileSystem.getInfoAsync(PROJECTS_BASE_DIR);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(PROJECTS_BASE_DIR, { intermediates: true });
      }
    } catch (err) {
      console.warn('[ProjectStorage] Error ensuring base directory:', err);
    }
  }

  /**
   * Save or update a project locally in persistent storage
   */
  static async saveProject(project: ClipodaProject): Promise<void> {
    if (!project || !project.id) return;
    await this.ensureBaseDir();

    const projectDir = `${PROJECTS_BASE_DIR}${project.id}/`;
    try {
      const dirInfo = await FileSystem.getInfoAsync(projectDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(projectDir, { intermediates: true });
      }
    } catch (err) {
      console.warn('[ProjectStorage] Failed to make project dir:', err);
    }

    // Persist bound frames and frames into permanent documentDirectory
    const frameUriMap = new Map<string, string>();

    // 1. Persist bound frames first so they are never lost
    const persistedLines: SubtitleLine[] = await Promise.all(
      project.lines.map(async (line) => {
        if (!line.boundFrame || !line.boundFrame.uri) {
          return { ...line };
        }

        const srcUri = line.boundFrame.uri;
        let persistentUri = frameUriMap.get(srcUri);

        if (!persistentUri) {
          const targetPath = `${projectDir}bound_line_${line.index}.jpg`;
          try {
            if (srcUri !== targetPath) {
              await FileSystem.copyAsync({ from: srcUri, to: targetPath });
            }
            persistentUri = targetPath;
            frameUriMap.set(srcUri, persistentUri);
          } catch {
            persistentUri = srcUri; // fallback
          }
        }

        return {
          ...line,
          boundFrame: {
            ...line.boundFrame,
            uri: persistentUri,
          },
        };
      })
    );

    // 2. Persist all frames into project directory
    const persistedAllFrames: ClipodaFrame[] = await Promise.all(
      project.allFrames.map(async (frame) => {
        if (!frame.uri) return { ...frame };

        const mapped = frameUriMap.get(frame.uri);
        if (mapped) {
          return { ...frame, uri: mapped };
        }

        const targetPath = `${projectDir}shot_${frame.index}.jpg`;
        try {
          if (frame.uri !== targetPath) {
            await FileSystem.copyAsync({ from: frame.uri, to: targetPath });
          }
          frameUriMap.set(frame.uri, targetPath);
          return { ...frame, uri: targetPath };
        } catch {
          return { ...frame };
        }
      })
    );

    const updatedProject: ClipodaProject = {
      ...project,
      lines: persistedLines,
      allFrames: persistedAllFrames,
    };

    // 3. Store full project in AsyncStorage
    await AsyncStorage.setItem(
      `${PROJECT_PREFIX}${project.id}`,
      JSON.stringify(updatedProject)
    );

    // 4. Update the saved projects index list
    const boundCount = persistedLines.filter((l) => !!l.boundFrame?.uri).length;
    let previewUri = '';
    const firstBound = persistedLines.find((l) => !!l.boundFrame?.uri);
    if (firstBound && firstBound.boundFrame?.uri) {
      previewUri = firstBound.boundFrame.uri;
    } else if (persistedAllFrames.length > 0 && persistedAllFrames[0]?.uri) {
      previewUri = persistedAllFrames[0].uri;
    }

    const summary: SavedProjectSummary = {
      id: project.id,
      videoName: project.videoName || 'Untitled Video',
      subtitleFileName: project.subtitleFileName,
      totalLines: project.totalLines,
      boundCount,
      totalFrames: project.totalFrames,
      previewUri,
      savedAt: Date.now(),
    };

    const existingIndex = await this.getSavedProjects();
    const filtered = existingIndex.filter((p) => p.id !== project.id);
    const updatedIndex = [summary, ...filtered];

    await AsyncStorage.setItem(STORAGE_INDEX_KEY, JSON.stringify(updatedIndex));
  }

  /**
   * Get all saved project summaries sorted by most recently saved
   */
  static async getSavedProjects(): Promise<SavedProjectSummary[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_INDEX_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.sort((a, b) => b.savedAt - a.savedAt);
    } catch (err) {
      console.warn('[ProjectStorage] Error getting saved projects index:', err);
      return [];
    }
  }

  /**
   * Load a full project by id
   */
  static async loadProject(id: string): Promise<ClipodaProject | null> {
    if (!id) return null;
    try {
      const raw = await AsyncStorage.getItem(`${PROJECT_PREFIX}${id}`);
      if (!raw) return null;
      const proj = JSON.parse(raw) as ClipodaProject;
      return proj;
    } catch (err) {
      console.warn(`[ProjectStorage] Error loading project ${id}:`, err);
      return null;
    }
  }

  /**
   * Delete a project and its locally saved screenshot files
   */
  static async deleteProject(id: string): Promise<void> {
    if (!id) return;
    try {
      // 1. Remove from AsyncStorage
      await AsyncStorage.removeItem(`${PROJECT_PREFIX}${id}`);

      // 2. Remove from index
      const existing = await this.getSavedProjects();
      const updated = existing.filter((p) => p.id !== id);
      await AsyncStorage.setItem(STORAGE_INDEX_KEY, JSON.stringify(updated));

      // 3. Remove files directory
      const projectDir = `${PROJECTS_BASE_DIR}${id}/`;
      const info = await FileSystem.getInfoAsync(projectDir);
      if (info.exists) {
        await FileSystem.deleteAsync(projectDir, { idempotent: true });
      }
    } catch (err) {
      console.warn(`[ProjectStorage] Error deleting project ${id}:`, err);
    }
  }
}
