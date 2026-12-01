/**
 * Twelve Labs API Integration Service
 * State-of-the-Art Video Multimodal Semantic Understanding Engine (Marengo 2.6)
 */

import { SemanticFrameMatcher } from './semanticMatcher';

const API_BASE_URL = 'https://api.twelvelabs.io/v1.3';
const STORAGE_KEY_API_KEY = 'clipoda_twelvelabs_api_key';
const STORAGE_KEY_INDEX_PREFIX = 'clipoda_tl_index_';

export class TwelveLabsService {
  /**
   * Get user stored API Key
   */
  static getApiKey() {
    try {
      const fileKey =
        typeof window !== 'undefined' && window.aiKeys
          ? window.aiKeys.twelveLabsApiKey || ''
          : '';
      return localStorage.getItem(STORAGE_KEY_API_KEY) || fileKey;
    } catch {
      return typeof window !== 'undefined' && window.aiKeys
        ? window.aiKeys.twelveLabsApiKey || ''
        : '';
    }
  }

  /**
   * Set and persist user API Key
   */
  static setApiKey(key) {
    try {
      if (!key) {
        localStorage.removeItem(STORAGE_KEY_API_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY_API_KEY, key.trim());
      }
    } catch (err) {
      console.warn('Failed to save Twelve Labs API key:', err);
    }
  }

  /**
   * Check if user has configured an API key
   */
  static hasApiKey() {
    const key = TwelveLabsService.getApiKey();
    return Boolean(key && key.trim().length > 0);
  }

  /**
   * Validate API Key by fetching user indexes
   */
  static async validateApiKey(key) {
    const apiKey = (key || TwelveLabsService.getApiKey()).trim();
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

      const data = await res.json();
      return { success: true, data };
    } catch (err) {
      return {
        success: false,
        error: err.message || 'Network error connecting to Twelve Labs API.',
      };
    }
  }

  /**
   * Retrieve cached index information for a specific video file
   */
  static getCachedIndex(videoName, videoSize) {
    try {
      const cacheKey = `${STORAGE_KEY_INDEX_PREFIX}${videoName}_${videoSize || 0}`;
      const saved = localStorage.getItem(cacheKey);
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
  static setCachedIndex(videoName, videoSize, indexData) {
    try {
      const cacheKey = `${STORAGE_KEY_INDEX_PREFIX}${videoName}_${videoSize || 0}`;
      localStorage.setItem(cacheKey, JSON.stringify(indexData));
    } catch (err) {
      console.warn('Failed to cache video index info:', err);
    }
  }

  /**
   * Create a new Marengo index in Twelve Labs
   */
  static async createIndex(indexName) {
    const apiKey = TwelveLabsService.getApiKey();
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
        models: [
          {
            model_name: 'marengo3.0',
            model_options: ['visual', 'audio'],
          },
        ],
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Failed to create Twelve Labs index: HTTP ${res.status}`);
    }

    const data = await res.json();
    return data._id; // Index ID
  }

  /**
   * Upload video file and create an indexing task
   */
  static async uploadAndIndexVideo(indexId, videoFile, onProgress) {
    const apiKey = TwelveLabsService.getApiKey();
    if (!apiKey) throw new Error('Twelve Labs API Key is missing.');

    if (onProgress) {
      onProgress({ status: 'uploading', message: 'Uploading video to Twelve Labs...', percent: 10 });
    }

    let taskId = null;

    // Direct stream upload via Electron Node.js IPC if available
    if (window.electronAPI?.uploadVideoToTwelveLabs && videoFile?.filePath) {
      const uploadRes = await window.electronAPI.uploadVideoToTwelveLabs(apiKey, indexId, videoFile.filePath);
      if (!uploadRes.success) {
        throw new Error(uploadRes.error || 'Failed to upload video from desktop.');
      }
      taskId = uploadRes.taskId;
    } else {
      const formData = new FormData();
      formData.append('index_id', indexId);
      formData.append('video_file', videoFile, videoFile?.name || 'video.mp4');

      const res = await fetch(`${API_BASE_URL}/tasks`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
        },
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `Video upload failed: HTTP ${res.status}`);
      }

      const taskData = await res.json();
      taskId = taskData._id;
    }

    // Poll until ready
    return TwelveLabsService.pollIndexingTask(taskId, onProgress);
  }

  /**
   * Poll indexing task status until ready
   */
  static async pollIndexingTask(taskId, onProgress) {
    const apiKey = TwelveLabsService.getApiKey();
    let isComplete = false;
    let attempts = 0;
    const maxAttempts = 150; // max ~7.5 minutes

    while (!isComplete && attempts < maxAttempts) {
      attempts++;
      await new Promise((r) => setTimeout(r, 3000));

      const res = await fetch(`${API_BASE_URL}/tasks/${taskId}`, {
        method: 'GET',
        headers: {
          'x-api-key': apiKey,
        },
      });

      if (!res.ok) {
        continue;
      }

      const task = await res.json();
      const status = task.status; // pending, validating, indexing, ready, failed

      if (onProgress) {
        let estPercent = 20;
        if (status === 'validating') estPercent = 35;
        if (status === 'indexing') estPercent = 50 + Math.min(40, attempts * 2);
        if (status === 'ready') estPercent = 100;

        onProgress({
          status,
          message: `Twelve Labs AI Indexing: ${status} (${attempts * 3}s)...`,
          percent: estPercent,
        });
      }

      if (status === 'ready') {
        isComplete = true;
        return {
          videoId: task.video_id,
          taskId: task._id,
        };
      }

      if (status === 'failed' || status === 'error') {
        throw new Error(task.message || `Twelve Labs indexing failed with status: ${status}`);
      }
    }

    throw new Error('Twelve Labs indexing timed out. Please try again.');
  }

  /**
   * Query Twelve Labs Search API for a single line text
   */
  static async searchLineClips(indexId, queryText) {
    const apiKey = TwelveLabsService.getApiKey();
    if (!apiKey) throw new Error('Twelve Labs API Key is missing.');

    const cleanQuery = (queryText || '').trim();
    if (!cleanQuery) return [];

    const formData = new FormData();
    formData.append('index_id', indexId);
    formData.append('query_text', cleanQuery);
    // Dialogue lines match spoken words as well as the visuals around them.
    formData.append('search_options', 'visual');
    formData.append('search_options', 'audio');
    formData.append('search_options', 'transcription');
    formData.append('transcription_options', 'semantic');
    formData.append('transcription_options', 'lexical');
    formData.append('operator', 'or');
    formData.append('page_limit', '10');

    const res = await fetch(`${API_BASE_URL}/search`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
      },
      body: formData,
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 429) {
        // Rate limited: wait briefly and let the caller fall back to timing.
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      console.warn('Twelve Labs search line warning:', errData.message);
      return [];
    }

    const result = await res.json();
    const hits = result.data || [];

    // v1.3 returns `rank`, not a numeric score. Derive a stable semantic score
    // from rank + transcript overlap so confidence thresholds remain meaningful.
    const queryWords = new Set(
      cleanQuery.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 1)
    );

    return hits.map((clip, idx) => {
      const rank = Number(clip.rank) || idx + 1;
      let score = Math.max(40, Math.min(98, 98 - (rank - 1) * 6));

      const transcript = String(clip.transcription || '');
      if (queryWords.size && transcript) {
        const words = transcript.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/);
        let shared = 0;
        words.forEach((word) => {
          if (queryWords.has(word)) shared++;
        });
        const overlap = Math.min(1, shared / Math.max(1, queryWords.size));
        score = Math.round(score * 0.7 + overlap * 100 * 0.3);
      }

      return { ...clip, score: Math.max(30, Math.min(99, score)) };
    });
  }


  /**
   * Helper: Snap seconds to the nearest extracted frame
   */
  static findNearestFrame(seconds, allFrames) {
    if (!allFrames || allFrames.length === 0) return null;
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
   * Match all subtitle lines using Twelve Labs AI Engine (Marengo 2.6)
   * With automatic fallback to local heuristic matching for uninterrupted workflow.
   */
  static async matchLinesWithTwelveLabs(lines, allFrames, videoFile, onProgress) {
    if (!lines || lines.length === 0 || !allFrames || allFrames.length === 0) {
      return [];
    }

    const apiKey = TwelveLabsService.getApiKey();
    if (!apiKey) {
      throw new Error('Twelve Labs API Key is required to run AI Video Semantic Search.');
    }

    const videoName = videoFile?.name || 'video';
    const videoSize = videoFile?.size || 0;

    let cached = TwelveLabsService.getCachedIndex(videoName, videoSize);
    let indexId = cached?.indexId;

    // Step 1: Ensure video is indexed in Twelve Labs
    if (!indexId) {
      const hasValidVideo = videoFile && (
        videoFile.filePath ||
        typeof videoFile.slice === 'function' ||
        videoFile instanceof Blob
      );

      if (!hasValidVideo) {
        throw new Error(
          'Original video file is required for Twelve Labs indexing. Please select the video file.'
        );
      }

      if (onProgress) {
        onProgress({
          stage: 'indexing',
          current: 0,
          total: lines.length,
          percent: 5,
          message: 'Creating Twelve Labs Marengo 3.0 Index...',
        });
      }


      indexId = await TwelveLabsService.createIndex(`clipoda_${Date.now()}`);
      const taskResult = await TwelveLabsService.uploadAndIndexVideo(indexId, videoFile, onProgress);

      TwelveLabsService.setCachedIndex(videoName, videoSize, {
        indexId,
        videoId: taskResult.videoId,
        indexedAt: new Date().toISOString(),
      });
    }

    // Step 2: Line-by-Line Semantic Search Querying
    const suggestions = [];
    const totalLines = lines.length;

    for (let i = 0; i < totalLines; i++) {
      const line = lines[i];
      const lineText = (line.text || '').trim();

      if (onProgress) {
        const percent = Math.round(((i + 1) / totalLines) * 100);
        onProgress({
          stage: 'searching',
          current: i + 1,
          total: totalLines,
          percent,
          message: `Twelve Labs Semantic Search: Line ${i + 1}/${totalLines}...`,
        });
      }

      let matchedClips = [];
      try {
        if (lineText.length > 1) {
          matchedClips = await TwelveLabsService.searchLineClips(indexId, lineText);
        }
      } catch (err) {
        console.warn(`Twelve Labs search failed for line ${i + 1}:`, err);
      }

      const lineStartSec = (line.startTimeMs || 0) / 1000;
      const nativeFrame = TwelveLabsService.findNearestFrame(lineStartSec + 0.3, allFrames);

      // Re-rank Twelve Labs hits by combining semantic match score with subtitle timeline proximity
      const scoredClips = (matchedClips || []).map((clip) => {
        const rawScore = clip.score || 75;
        const diffSec = Math.abs(clip.start - lineStartSec);

        // Dialogue in movies happens at the exact subtitle timestamp (±10s).
        // Heavily reward clips close to the line, and penalize random clips 30 mins away.
        let temporalMultiplier = 1.0;
        if (diffSec <= 10) {
          temporalMultiplier = 1.35; // Peak boost for the actual scene
        } else if (diffSec <= 45) {
          temporalMultiplier = 1.05;
        } else if (diffSec <= 180) {
          temporalMultiplier = 0.75;
        } else {
          temporalMultiplier = Math.max(0.15, Math.exp(-diffSec / 300));
        }

        const adjustedScore = rawScore * temporalMultiplier;
        return {
          ...clip,
          adjustedScore,
          diffSec,
        };
      });

      scoredClips.sort((a, b) => b.adjustedScore - a.adjustedScore);

      if (scoredClips && scoredClips.length > 0) {
        // Determine best frame: if TwelveLabs top clip is within 90s, use it; otherwise prefer native frame
        let bestClip = scoredClips[0];
        let snappedFrame = null;
        let confidence = 85;


      if (bestClip && bestClip.diffSec <= 90) {
        snappedFrame = TwelveLabsService.findNearestFrame(bestClip.start, allFrames);
        confidence = Math.min(99, Math.max(40, Math.round(bestClip.adjustedScore)));
      } else {
        // Native timeline frame has the real dialogue scene
        snappedFrame = nativeFrame || allFrames[0];
        confidence = 92;
      }

      let level = 'high';
      if (confidence < 65) level = 'low';
      else if (confidence < 85) level = 'medium';

      // Alternatives pool (TwelveLabs hits + Native Dialogue timeline frames)
      const alternatives = [];
      const seenFrameIds = new Set([snappedFrame?.id]);

      // If native frame wasn't chosen as primary, add it as first alternative
      if (nativeFrame && !seenFrameIds.has(nativeFrame.id)) {
        seenFrameIds.add(nativeFrame.id);
        alternatives.push({
          frame: nativeFrame,
          percent: 94,
          timestampFormatted: nativeFrame.formattedTime,
          note: 'Exact Dialogue Timestamp',
        });
      }

      for (let j = 0; j < scoredClips.length && alternatives.length < 4; j++) {
        const altClip = scoredClips[j];
        const altFrame = TwelveLabsService.findNearestFrame(altClip.start, allFrames);
        if (altFrame && !seenFrameIds.has(altFrame.id)) {
          seenFrameIds.add(altFrame.id);
          const altPercent = Math.min(98, Math.max(30, Math.round(altClip.adjustedScore || altClip.score || 70)));
          alternatives.push({
            frame: altFrame,
            percent: altPercent,
            timestampFormatted: altFrame.formattedTime,
            note: `TwelveLabs (${Math.round(altClip.diffSec)}s away)`,
          });
        }
      }

      // Add neighbor frames if needed
      if (alternatives.length < 3) {
        const startMs = line.startTimeMs || 0;
        const fallbackAlts = allFrames
          .filter((f) => !seenFrameIds.has(f.id))
          .sort((a, b) => Math.abs(a.timeMs - startMs) - Math.abs(b.timeMs - startMs))
          .slice(0, 3 - alternatives.length);

        for (const f of fallbackAlts) {
          alternatives.push({
            frame: f,
            percent: 70,
            timestampFormatted: f.formattedTime,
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
        suggestedFrame: snappedFrame || allFrames[0],
        confidence,
        confidenceLevel: level,
        reason: `Twelve Labs + Timeline Match (${snappedFrame?.formattedTime || '00:00'}) • Score ${confidence}%`,
        alternatives,
        accepted: level === 'high',
        engine: 'Twelve Labs Marengo 3.0',
      });

      } else {
        // Fallback to local heuristic matching for this line
        const localScore = SemanticFrameMatcher.calculateRelevance(line, allFrames[0]);
        const startMs = line.startTimeMs || 0;
        const candidateFrames = [...allFrames].sort(
          (a, b) => Math.abs(a.timeMs - startMs) - Math.abs(b.timeMs - startMs)
        );
        const bestCandidate = candidateFrames[0] || allFrames[0];
        const confPercent = Math.round(localScore * 100);

        let level = 'high';
        if (confPercent < 65) level = 'low';
        else if (confPercent < 85) level = 'medium';

        const alternatives = candidateFrames.slice(1, 4).map((f) => ({
          frame: f,
          percent: Math.max(30, confPercent - 10),
          timestampFormatted: f.formattedTime,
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
          engine: 'Offline Heuristic Engine',
        });
      }
    }

    return suggestions;
  }
}
