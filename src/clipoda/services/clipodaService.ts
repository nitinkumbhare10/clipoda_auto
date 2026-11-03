import * as Notifications from 'expo-notifications';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { Platform } from 'react-native';
import { ClipodaFrame, ClipodaProject, SubtitleLine } from '../types';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const identifier = notification.request.identifier || '';
    const isProgress =
      identifier.includes('clipoda') ||
      identifier.includes('progress') ||
      notification.request.content.data?.silent === true;

    return {
      shouldShowAlert: !isProgress,
      shouldPlaySound: !isProgress,
      shouldSetBadge: !isProgress,
    };
  },
});

export class NotificationProgressManager {
  private static channelReady = false;
  private static lastUpdate = 0;
  private static lastReportedPercent = -1;

  static async ensureChannel(): Promise<void> {
    if (Platform.OS === 'android' && !this.channelReady) {
      try {
        await Notifications.setNotificationChannelAsync('clipoda_silent_progress', {
          name: 'Clipoda Extraction Progress',
          importance: Notifications.AndroidImportance.LOW,
          vibrationPattern: null,
          enableVibrate: false,
          showBadge: false,
          sound: null,
        });
        this.channelReady = true;
      } catch (e) {
        console.warn('[NotificationProgressManager] Channel init:', e);
      }
    }
  }

  static async updateProgress(percent: number, currentLine: number, totalLines: number): Promise<void> {
    const now = Date.now();
    // Silent progress update: ONLY at 10% milestone jumps (10%, 20%, 30%, etc.)
    // and at least 2.5 seconds apart to prevent any sound or alert spam!
    const milestone = Math.floor(percent / 10) * 10;
    if (milestone <= this.lastReportedPercent && percent < 100) {
      return;
    }
    if (now - this.lastUpdate < 2500 && percent < 100) {
      return;
    }
    this.lastReportedPercent = milestone;
    this.lastUpdate = now;

    try {
      await this.ensureChannel();
      await Notifications.scheduleNotificationAsync({
        identifier: 'clipoda_ongoing_progress',
        content: {
          title: 'Clipoda Extraction Progress',
          body: `${milestone}% completed • Line ${currentLine} of ${totalLines}`,
          priority: Notifications.AndroidNotificationPriority.LOW,
          sticky: true,
          sound: false,
          data: { percent: milestone, silent: true },
        },
        trigger: null,
      });
    } catch {
      // ignore
    }
  }

  static async completeProgress(totalLines: number, totalFrames: number): Promise<void> {
    try {
      await this.ensureChannel();
      await Notifications.scheduleNotificationAsync({
        identifier: 'clipoda_ongoing_progress',
        content: {
          title: 'Clipoda Extraction Complete!',
          body: `${totalFrames} screenshots ready across ${totalLines} subtitle lines.`,
          priority: Notifications.AndroidNotificationPriority.DEFAULT,
          sound: true,
          data: { silent: false },
        },
        trigger: null,
      });
    } catch {
      // ignore
    }
  }

  static async dismissProgress(): Promise<void> {
    try {
      await Notifications.dismissNotificationAsync('clipoda_ongoing_progress');
    } catch {
      // ignore
    }
  }
}

export class SubtitleParser {
  /**
   * Convert timestamp string (SRT or VTT) to milliseconds
   * Supports:
   *  - 00:01:23,456 or 00:01:23.456
   *  - 01:23.456 or 01:23,456
   *  - 01:23
   */
  static parseTimeToMs(timeStr: string): number {
    if (!timeStr) return 0;
    const clean = timeStr.trim().replace(',', '.');
    const parts = clean.split(':');

    if (parts.length === 3) {
      const h = parseFloat(parts[0]) || 0;
      const m = parseFloat(parts[1]) || 0;
      const s = parseFloat(parts[2]) || 0;
      return Math.round((h * 3600 + m * 60 + s) * 1000);
    }

    if (parts.length === 2) {
      const m = parseFloat(parts[0]) || 0;
      const s = parseFloat(parts[1]) || 0;
      return Math.round((m * 60 + s) * 1000);
    }

    const s = parseFloat(clean) || 0;
    return Math.round(s * 1000);
  }

  /**
   * Format milliseconds to MM:SS or HH:MM:SS
   */
  static formatMs(ms: number, includeSubSec = false): string {
    if (isNaN(ms) || ms < 0) return includeSubSec ? '00:00.00' : '00:00';
    const totalSecs = Math.floor(ms / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    const sub = Math.floor((ms % 1000) / 10);

    const pad = (n: number) => n.toString().padStart(2, '0');
    let base = `${pad(m)}:${pad(s)}`;
    if (h > 0) base = `${pad(h)}:${base}`;
    if (includeSubSec) base = `${base}.${pad(sub)}`;
    return base;
  }

  /**
   * Parse full SRT / VTT content into raw subtitle entries
   */
  static parse(content: string): Array<{ startMs: number; endMs: number; text: string }> {
    if (!content) return [];
    const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const results: Array<{ startMs: number; endMs: number; text: string }> = [];

    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();

      // Skip empty lines, WEBVTT headers, or single numeric counter lines
      if (!line || line.startsWith('WEBVTT') || line.startsWith('NOTE') || line.startsWith('X-TIMESTAMP')) {
        i++;
        continue;
      }

      // Check for SRT / VTT time range: "00:00:01.000 --> 00:00:04.500"
      const arrowMatch = line.match(/([\d:,.]+)\s*-->\s*([\d:,.]+)/);
      if (arrowMatch) {
        const startMs = this.parseTimeToMs(arrowMatch[1]);
        const endMs = Math.max(startMs + 500, this.parseTimeToMs(arrowMatch[2]));
        i++;

        // Collect all text lines following the timestamp
        const textParts: string[] = [];
        while (i < lines.length) {
          const textLine = lines[i].trim();
          if (!textLine) break; // End of subtitle block
          if (textLine.includes('-->')) break; // Next timestamp
          // Strip HTML tags like <b>, <i>, <font>
          const cleanText = textLine.replace(/<[^>]+>/g, '').trim();
          if (cleanText) textParts.push(cleanText);
          i++;
        }

        const text = textParts.join(' ');
        if (text) {
          results.push({ startMs, endMs, text });
        }
        continue;
      }

      // Fallback: Inline format like "[00:15] Dialog text" or "01:23 Dialog text"
      const inlineMatch = line.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\]?\s*[-:]?\s*(.+)$/);
      if (inlineMatch) {
        const startMs = this.parseTimeToMs(inlineMatch[1]);
        const text = inlineMatch[2].replace(/<[^>]+>/g, '').trim();
        if (text) {
          results.push({ startMs, endMs: startMs + 3000, text });
        }
      }

      i++;
    }

    return results;
  }
}

export class VideoFrameExtractor {
  // In-memory cache for extracted frames so repeat/overlapping requests are instant
  private static thumbnailCache = new Map<string, string>();

  static clearCache() {
    this.thumbnailCache.clear();
  }

  /**
   * Capture a single screenshot from a video at a given millisecond timestamp
   */
  static async captureFrameAt(
    videoUri: string,
    timeMs: number,
    quality = 0.65
  ): Promise<string> {
    const roundedTime = Math.max(0, Math.round(timeMs));
    const cacheKey = `${videoUri}_${roundedTime}`;
    if (this.thumbnailCache.has(cacheKey)) {
      return this.thumbnailCache.get(cacheKey)!;
    }

    try {
      const { uri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
        time: roundedTime,
        quality,
      });
      if (uri) {
        this.thumbnailCache.set(cacheKey, uri);
        return uri;
      }
    } catch (e: any) {
      console.warn(`[VideoFrameExtractor] Failed at ${roundedTime}ms:`, e?.message);
    }

    // Secondary attempt: offset slightly (+50ms) if exact keyframe boundary failed
    try {
      const altTime = roundedTime + 50;
      const { uri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
        time: altTime,
        quality,
      });
      if (uri) {
        this.thumbnailCache.set(cacheKey, uri);
        return uri;
      }
    } catch {
      // ignore
    }

    return '';
  }

  /**
   * Fast asynchronous worker pool to execute capture tasks concurrently
   */
  static async runPool<T, R>(
    items: T[],
    concurrency: number,
    fn: (item: T, index: number) => Promise<R>
  ): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let currentIndex = 0;

    const worker = async () => {
      while (currentIndex < items.length) {
        const idx = currentIndex++;
        results[idx] = await fn(items[idx], idx);
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }

  /**
   * Process video with subtitles:
   * 1. Calculates exact timestamps for each subtitle line based on user's fps.
   * 2. Extracts unique screenshots for each frame along the timeline.
   * 3. Silently updates background progress notifications.
   */
  static async processVideoWithSubtitles(
    videoUri: string,
    videoName: string,
    videoDurationMs: number,
    rawSubtitles: string,
    fps = 2,
    onProgress?: (progress: { currentLine: number; totalLines: number; percent: number }) => void
  ): Promise<ClipodaProject> {
    this.clearCache();

    const rawLines = SubtitleParser.parse(rawSubtitles);
    if (rawLines.length === 0) {
      throw new Error('No valid subtitle lines found in the SRT / VTT file.');
    }

    const safeFps = Math.max(1, Math.min(5, fps)); // Between 1 and 5 screenshots/sec
    const stepMs = Math.round(1000 / safeFps); // e.g. 500ms for 2 fps, 1000ms for 1 fps

    const lines: SubtitleLine[] = [];
    const allFrames: ClipodaFrame[] = [];
    const totalLines = rawLines.length;

    // Phase 1: Compute timestamps for each line according to its exact time range
    interface PendingCapture {
      lineIndex: number;
      frameIndex: number;
      timeMs: number;
      frameRef: ClipodaFrame;
    }
    const pendingCaptures: PendingCapture[] = [];

    for (let lineIdx = 0; lineIdx < totalLines; lineIdx++) {
      const raw = rawLines[lineIdx];
      const startMs = Math.max(0, raw.startMs);
      const endMs = Math.max(startMs + 500, raw.endMs);
      const durationMs = endMs - startMs;

      // Sample timestamps during this line's duration
      const sampleTimes: number[] = [];
      for (let t = startMs; t < endMs; t += stepMs) {
        sampleTimes.push(t);
      }

      // If line duration is very short, ensure we take at least `safeFps` frames or at least 2 frames
      if (sampleTimes.length < Math.min(2, safeFps)) {
        sampleTimes.length = 0;
        const step = Math.max(120, Math.floor(durationMs / Math.max(1, safeFps)));
        for (let s = 0; s < safeFps; s++) {
          sampleTimes.push(startMs + s * step);
        }
      }

      const lineFrames: ClipodaFrame[] = [];

      for (let fIdx = 0; fIdx < sampleTimes.length; fIdx++) {
        const timeMs = sampleTimes[fIdx];
        const frame: ClipodaFrame = {
          id: `frame_${lineIdx}_${fIdx}_${timeMs}`,
          timeMs,
          formattedTime: SubtitleParser.formatMs(timeMs, true),
          uri: '',
          lineIndex: lineIdx,
          frameIndexInLine: fIdx,
        };

        lineFrames.push(frame);
        allFrames.push(frame);
        pendingCaptures.push({
          lineIndex: lineIdx,
          frameIndex: fIdx,
          timeMs,
          frameRef: frame,
        });
      }

      const subLine: SubtitleLine = {
        id: `line_${lineIdx}`,
        index: lineIdx,
        startTimeMs: startMs,
        endTimeMs: endMs,
        formattedStart: SubtitleParser.formatMs(startMs),
        formattedEnd: SubtitleParser.formatMs(endMs),
        text: raw.text,
        frames: lineFrames,
      };

      lines.push(subLine);
    }

    // Phase 2: Sequential chronological extraction of every screenshot
    // Chronological order ensures Android hardware video decoder seeks forward naturally without frame collisions or dropped seeks
    let completedShots = 0;
    const totalShots = pendingCaptures.length;

    try {
      for (const task of pendingCaptures) {
        task.frameRef.uri = await this.captureFrameAt(videoUri, task.timeMs, 0.65);
        completedShots++;

        if (totalShots > 0) {
          const currentLine = Math.min(totalLines, Math.floor((completedShots / totalShots) * totalLines) + 1);
          const percent = Math.round((completedShots / totalShots) * 100);

          if (onProgress) {
            onProgress({
              currentLine,
              totalLines,
              percent,
            });
          }

          // Silent notification drawer update (only at 10% milestone marks)
          NotificationProgressManager.updateProgress(percent, currentLine, totalLines);
        }
      }

      // Notify completion once at the end
      await NotificationProgressManager.completeProgress(lines.length, allFrames.length);
    } catch (err) {
      await NotificationProgressManager.dismissProgress();
      throw err;
    }

    return {
      id: `project_${Date.now()}`,
      videoUri,
      videoName,
      videoDurationMs,
      fps: safeFps,
      totalLines: lines.length,
      totalFrames: allFrames.length,
      lines,
      allFrames,
      createdAt: new Date().toISOString(),
    };
  }
}
