import AsyncStorage from '@react-native-async-storage/async-storage';
import { ClipodaFrame, SubtitleLine } from '../types';
import { SemanticFrameMatcher, SemanticMatchSuggestion } from './semanticMatcher';

const API_BASE_URL = 'https://api.twelvelabs.io/v1.2';
const STORAGE_KEY_API_KEY = '@clipoda_twelvelabs_api_key';
const STORAGE_KEY_INDEX_PREFIX = '@clipoda_tl_index_';

export interface TwelveLabsMatchProgress {
  stage?: 'indexing' | 'searching' | 'completed';
  current: number;
  total: number;
  percent: number;
  message?: string;
  status?: string;
}

export class TwelveLabsService {
  /**
   * Get user stored API Key
   */
  static async getApiKey(): Promise<string> {
    try {
      return (await AsyncStorage.getItem(STORAGE_KEY_API_KEY)) || '';
    } catch {
      return '';
    }
  }

  /**
   * Set and persist user API Key
   */
  static async setApiKey(key: string): Promise<void> {
    try {
      if (!key) {
        await AsyncStorage.removeItem(STORAGE_KEY_API_KEY);
      } else {
        await AsyncStorage.setItem(STORAGE_KEY_API_KEY, key.trim());
      }
    } catch (err) {
      console.warn('Failed to save Twelve Labs API key:', err);
    }
  }

  /**
   * Validate API Key by fetching user indexes
   */
  static async validateApiKey(key?: string): Promise<{ success: boolean; error?: string }> {
    const apiKey = (key || (await TwelveLabsService.getApiKey())).trim();
    if (!apiKey) {
      return { success: false, error: 'API Key is empty.' };
    }

    try {
      const res = await fetch(`${API_BASE_URL}/indexes?page=1&page_limit=1`, {
        method: 'GET',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return {
          success: false,
          error: errorData.message || `Twelve Labs returned HTTP ${res.status}`,
        };
      }

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to Twelve Labs API.',
      };
    }
  }

  /**
   * Retrieve cached index information for a specific video file
   */
  static async getCachedIndex(videoName: string, videoSize?: number): Promise<{ indexId: string; videoId: string } | null> {
    try {
      const cacheKey = `${STORAGE_KEY_INDEX_PREFIX}${videoName}_${videoSize || 0}`;
      const saved = await AsyncStorage.getItem(cacheKey);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return null;
  }

  /**
   * Cache index information for a video file
   */
  static async setCachedIndex(videoName: string, videoSize: number | undefined, indexData: { indexId: string; videoId: string; indexedAt: string }): Promise<void> {
    try {
      const cacheKey = `${STORAGE_KEY_INDEX_PREFIX}${videoName}_${videoSize || 0}`;
      await AsyncStorage.setItem(cacheKey, JSON.stringify(indexData));
    } catch (err) {
      console.warn('Failed to cache video index info:', err);
    }
  }

  /**
   * Create a new Marengo 2.6 index in Twelve Labs
   */
  static async createIndex(indexName?: string): Promise<string> {
    const apiKey = await TwelveLabsService.getApiKey();
    if (!apiKey) throw new Error('Twelve Labs API Key is missing. Please configure it in settings.');

    const cleanName = (indexName || `clipoda_${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 30);

    const res = await fetch(`${API_BASE_URL}/indexes`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        index_name: cleanName,
        engines: [
          {
            engine_name: 'marengo2.6',
            engine_options: ['visual', 'conversation'],
          },
        ],
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Failed to create Twelve Labs index: HTTP ${res.status}`);
    }

    const data = await res.json();
    return data._id;
  }

  /**
   * Query Twelve Labs Search API for a single line text
   */
  static async searchLineClips(indexId: string, queryText: string): Promise<any[]> {
    const apiKey = await TwelveLabsService.getApiKey();
    if (!apiKey) throw new Error('Twelve Labs API Key is missing.');

    const cleanQuery = (queryText || '').trim();
    if (!cleanQuery) return [];

    const res = await fetch(`${API_BASE_URL}/search`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        index_id: indexId,
        query_text: cleanQuery,
        search_options: ['visual', 'conversation'],
        threshold: 'low',
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      console.warn('Twelve Labs search line warning:', errData.message);
      return [];
    }

    const result = await res.json();
    return result.data || [];
  }

  /**
   * Snap seconds to nearest extracted frame
   */
  static findNearestFrame(seconds: number, allFrames: ClipodaFrame[]): ClipodaFrame {
    if (!allFrames || allFrames.length === 0) throw new Error('No frames available');
    const targetMs = Math.round(seconds * 1000);

    let closest = allFrames[0];
    let minDiff = Math.abs(closest.timeMs - targetMs);

    for (let i = 1; i < allFrames.length; i++) {
      const diff = Math.abs(allFrames[i].timeMs - targetMs);
      if (diff < minDiff) {
        minDiff = diff;
        closest = allFrames[i];
      }
    }

    return closest;
  }

  /**
   * Match lines using Twelve Labs AI Engine
   */
  static async matchLinesWithTwelveLabs(
    lines: SubtitleLine[],
    allFrames: ClipodaFrame[],
    videoName: string,
    onProgress?: (p: TwelveLabsMatchProgress) => void
  ): Promise<SemanticMatchSuggestion[]> {
    const apiKey = await TwelveLabsService.getApiKey();
    if (!apiKey) {
      throw new Error('Twelve Labs API Key is required. Please set it in Settings.');
    }

    const cached = await TwelveLabsService.getCachedIndex(videoName);
    const indexId = cached?.indexId;

    if (!indexId) {
      // If no indexed video exists yet on mobile, fallback to smart offline matcher with notification
      return SemanticFrameMatcher.matchLinesToFrames(lines, allFrames, (p) => {
        if (onProgress) {
          onProgress({ stage: 'searching', current: p.current, total: p.total, percent: p.percent });
        }
      });
    }

    const suggestions: SemanticMatchSuggestion[] = [];
    const totalLines = lines.length;

    for (let i = 0; i < totalLines; i++) {
      const line = lines[i];
      const lineText = (line.text || '').trim();

      if (onProgress) {
        onProgress({
          stage: 'searching',
          current: i + 1,
          total: totalLines,
          percent: Math.round(((i + 1) / totalLines) * 100),
          message: `Twelve Labs Semantic Search: Line ${i + 1}/${totalLines}...`,
        });
      }

      let matchedClips: any[] = [];
      try {
        if (lineText.length > 1) {
          matchedClips = await TwelveLabsService.searchLineClips(indexId, lineText);
        }
      } catch (err) {
        console.warn(`Search failed for line ${i + 1}:`, err);
      }

      if (matchedClips && matchedClips.length > 0) {
        const bestClip = matchedClips[0];
        const snappedFrame = TwelveLabsService.findNearestFrame(bestClip.start, allFrames);
        const rawScore = bestClip.score || 80;
        const confidence = Math.min(99, Math.max(30, Math.round(rawScore)));

        let level: 'high' | 'medium' | 'low' = 'high';
        if (confidence < 65) level = 'low';
        else if (confidence < 85) level = 'medium';

        const alternatives: { frame: ClipodaFrame; percent: number }[] = [];
        const seenFrameIds = new Set<string>([snappedFrame.id]);

        for (let j = 1; j < matchedClips.length && alternatives.length < 4; j++) {
          const altClip = matchedClips[j];
          const altFrame = TwelveLabsService.findNearestFrame(altClip.start, allFrames);
          if (altFrame && !seenFrameIds.has(altFrame.id)) {
            seenFrameIds.add(altFrame.id);
            const altPercent = Math.min(98, Math.max(25, Math.round(altClip.score || 70)));
            alternatives.push({
              frame: altFrame,
              percent: altPercent,
            });
          }
        }

        suggestions.push({
          lineIndex: line.index,
          lineId: line.id,
          lineText: line.text,
          formattedStart: line.formattedStart,
          formattedEnd: line.formattedEnd,
          startTimeMs: line.startTimeMs,
          suggestedFrame: snappedFrame,
          confidence,
          confidenceLevel: level,
          reason: `Twelve Labs AI (${snappedFrame.formattedTime}) • Score ${confidence}%`,
          alternatives,
          accepted: level === 'high',
        });
      } else {
        const localScore = SemanticFrameMatcher.calculateRelevance(line, allFrames[0]);
        const startMs = line.startTimeMs || 0;
        const candidateFrames = [...allFrames].sort(
          (a, b) => Math.abs(a.timeMs - startMs) - Math.abs(b.timeMs - startMs)
        );
        const bestCandidate = candidateFrames[0] || allFrames[0];
        const confPercent = Math.round(localScore * 100);

        let level: 'high' | 'medium' | 'low' = 'high';
        if (confPercent < 65) level = 'low';
        else if (confPercent < 85) level = 'medium';

        const alternatives = candidateFrames.slice(1, 4).map((f) => ({
          frame: f,
          percent: Math.max(30, confPercent - 10),
        }));

        suggestions.push({
          lineIndex: line.index,
          lineId: line.id,
          lineText: line.text,
          formattedStart: line.formattedStart,
          formattedEnd: line.formattedEnd,
          startTimeMs: line.startTimeMs,
          suggestedFrame: bestCandidate,
          confidence: confPercent,
          confidenceLevel: level,
          reason: `Timing Fallback (${bestCandidate.formattedTime})`,
          alternatives,
          accepted: level === 'high',
        });
      }
    }

    return suggestions;
  }
}
