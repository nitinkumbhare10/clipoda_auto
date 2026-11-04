import * as FileSystem from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import * as VideoThumbnails from 'expo-video-thumbnails';
import JSZip from 'jszip';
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

  static async updateProgress(percent: number, currentShot: number, totalShots: number): Promise<void> {
    const now = Date.now();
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
          body: `${milestone}% completed • Shot ${currentShot} of ${totalShots}`,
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

  static async completeProgress(totalFrames: number): Promise<void> {
    try {
      await this.ensureChannel();
      await Notifications.scheduleNotificationAsync({
        identifier: 'clipoda_ongoing_progress',
        content: {
          title: 'Clipoda Extraction Complete!',
          body: `${totalFrames} video screenshots ready for binding.`,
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
   * Parse full SRT / VTT / TXT content into raw subtitle entries
   */
  static parse(content: string, videoDurationMs = 0): Array<{ startMs: number; endMs: number; text: string; isAutoTimed?: boolean }> {
    if (!content) return [];

    const srtLines = this.parseSrtOrVtt(content);
    if (srtLines.length > 0) {
      return srtLines;
    }

    return this.parseTxt(content, videoDurationMs);
  }

  static parseSrtOrVtt(content: string): Array<{ startMs: number; endMs: number; text: string; isAutoTimed?: boolean }> {
    const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const results: Array<{ startMs: number; endMs: number; text: string; isAutoTimed?: boolean }> = [];

    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();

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

        const textParts: string[] = [];
        while (i < lines.length) {
          const textLine = lines[i].trim();
          if (!textLine) break;
          if (textLine.includes('-->')) break;
          const cleanText = textLine.replace(/<[^>]+>/g, '').trim();
          if (cleanText) textParts.push(cleanText);
          i++;
        }

        const text = textParts.join(' ');
        if (text) {
          results.push({ startMs, endMs, text, isAutoTimed: false });
        }
        continue;
      }

      // Fallback: Inline format like "[00:15] Dialog text" or "01:23 Dialog text"
      const inlineMatch = line.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\]?\s*[-:]?\s*(.+)$/);
      if (inlineMatch) {
        const startMs = this.parseTimeToMs(inlineMatch[1]);
        const text = inlineMatch[2].replace(/<[^>]+>/g, '').trim();
        if (text) {
          results.push({ startMs, endMs: startMs + 3000, text, isAutoTimed: false });
        }
      }

      i++;
    }

    return results;
  }

  static parseTxt(content: string, videoDurationMs = 0): Array<{ startMs: number; endMs: number; text: string; isAutoTimed?: boolean }> {
    if (!content) return [];
    const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!normalized) return [];

    let rawBlocks: string[] = [];
    if (/\n\s*\n/.test(normalized)) {
      rawBlocks = normalized.split(/\n\s*\n/);
    } else {
      rawBlocks = normalized.split('\n');
    }

    const blocks = rawBlocks
      .map((b) => b.trim())
      .filter((b) => b.length > 0 && !b.startsWith('#') && !b.startsWith('//'));

    if (blocks.length === 0) return [];

    const totalLines = blocks.length;
    const defaultDuration = videoDurationMs > 0
      ? Math.max(1000, Math.floor(videoDurationMs / totalLines))
      : 3000;

    return blocks.map((block, index) => {
      const cleanText = block.replace(/\n+/g, ' ').trim();
      const startMs = index * defaultDuration;
      const endMs = (videoDurationMs > 0 && index === totalLines - 1)
        ? videoDurationMs
        : startMs + defaultDuration;

      return {
        startMs,
        endMs,
        text: cleanText,
        isAutoTimed: true,
      };
    });
  }
}

export class VideoFrameExtractor {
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
    quality = 0.7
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

    // Secondary attempt: offset slightly (+50ms)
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
   * Whole Video Extraction Workflow:
   * Extracts screenshots across the ENTIRE video at the chosen FPS (not constrained by subtitle timestamps).
   * Also parses subtitle / script lines so the user can bind screenshots to each line.
   */
  static async processVideoWithSubtitles(
    videoUri: string,
    videoName: string,
    videoDurationMs: number,
    rawSubtitles: string,
    fps = 2,
    onProgress?: (progress: { currentShot: number; totalShots: number; percent: number }) => void
  ): Promise<ClipodaProject> {
    this.clearCache();

    // 1. Parse Subtitle / Script Lines
    const rawLines = SubtitleParser.parse(rawSubtitles, videoDurationMs);
    if (rawLines.length === 0) {
      throw new Error('No valid subtitle or script lines found.');
    }

    if (videoDurationMs > 0 && rawLines.some((l) => l.isAutoTimed)) {
      const slotMs = Math.floor(videoDurationMs / rawLines.length);
      rawLines.forEach((l, idx) => {
        l.startMs = idx * slotMs;
        l.endMs = idx === rawLines.length - 1 ? Math.floor(videoDurationMs) : (idx + 1) * slotMs;
      });
    }

    // 2. Compute sample timestamps across the entire video
    const safeFps = Math.max(1, Math.min(5, fps));
    const stepMs = Math.round(1000 / safeFps);
    const effectiveDurationMs = Math.max(1000, videoDurationMs || 10000);

    const sampleTimes: number[] = [];
    for (let t = 0; t < effectiveDurationMs; t += stepMs) {
      sampleTimes.push(t);
    }
    if (sampleTimes.length === 0) {
      sampleTimes.push(0);
    }

    // Safety limit to avoid running out of mobile RAM if video is extremely long
    // If frames > 500, adjust step to sample around 400 frames
    if (sampleTimes.length > 500) {
      const adjustedStep = Math.ceil(effectiveDurationMs / 400);
      sampleTimes.length = 0;
      for (let t = 0; t < effectiveDurationMs; t += adjustedStep) {
        sampleTimes.push(t);
      }
    }

    const allFrames: ClipodaFrame[] = [];
    const totalShots = sampleTimes.length;

    try {
      for (let i = 0; i < totalShots; i++) {
        const timeMs = sampleTimes[i];
        const uri = await this.captureFrameAt(videoUri, timeMs, 0.7);

        const frame: ClipodaFrame = {
          id: `frame_${i}_${timeMs}`,
          index: i,
          timeMs,
          formattedTime: SubtitleParser.formatMs(timeMs, true),
          uri,
        };
        allFrames.push(frame);

        const currentShot = i + 1;
        const percent = Math.round((currentShot / totalShots) * 100);

        if (onProgress) {
          onProgress({ currentShot, totalShots, percent });
        }

        NotificationProgressManager.updateProgress(percent, currentShot, totalShots);
      }

      await NotificationProgressManager.completeProgress(allFrames.length);
    } catch (err) {
      await NotificationProgressManager.dismissProgress();
      throw err;
    }

    // 3. Create Subtitle Lines (initially with smart suggested bound frame based on timestamp)
    const lines: SubtitleLine[] = rawLines.map((raw, idx) => {
      // Find the closest frame to the line's start time as an initial suggestion
      let suggestedFrame: ClipodaFrame | null = null;
      if (allFrames.length > 0) {
        const targetTime = raw.startMs;
        let closest = allFrames[0];
        let minDiff = Math.abs(closest.timeMs - targetTime);

        for (let f = 1; f < allFrames.length; f++) {
          const diff = Math.abs(allFrames[f].timeMs - targetTime);
          if (diff < minDiff) {
            minDiff = diff;
            closest = allFrames[f];
          }
        }
        suggestedFrame = closest;
      }

      return {
        id: `line_${idx}`,
        index: idx,
        text: raw.text,
        startTimeMs: raw.startMs,
        endTimeMs: raw.endMs,
        formattedStart: SubtitleParser.formatMs(raw.startMs),
        formattedEnd: SubtitleParser.formatMs(raw.endMs),
        boundFrame: suggestedFrame, // Smart initial binding which user can easily change or lock
      };
    });

    return {
      id: `project_${Date.now()}`,
      videoUri,
      videoName,
      videoDurationMs: effectiveDurationMs,
      fps: safeFps,
      totalLines: lines.length,
      totalFrames: allFrames.length,
      lines,
      allFrames,
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Export ONLY bound screenshots into a ZIP file renamed in sequential order:
   * 1.jpg, 2.jpg, 3.jpg, 4.jpg ...
   */
  static async exportBoundScreenshotsZip(
    lines: SubtitleLine[],
    onProgress?: (progressText: string) => void
  ): Promise<string> {
    const boundLines = lines.filter((l) => !!l.boundFrame?.uri);

    if (boundLines.length === 0) {
      throw new Error('No screenshots have been bound to any lines yet.');
    }

    // Sort by line index (0, 1, 2...) to ensure strict sequence
    boundLines.sort((a, b) => a.index - b.index);

    const zip = new JSZip();

    for (let i = 0; i < boundLines.length; i++) {
      const line = boundLines[i];
      const uri = line.boundFrame!.uri;

      if (onProgress) {
        onProgress(`Compressing screenshot ${i + 1} of ${boundLines.length}...`);
      }

      let base64 = '';
      if (uri.startsWith('data:image')) {
        base64 = uri.replace(/^data:image\/[a-z]+;base64,/, '');
      } else {
        base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
      }

      // Rename strictly in sequence: 1.jpg, 2.jpg, 3.jpg ...
      const fileName = `${i + 1}.jpg`;
      zip.file(fileName, base64, { base64: true });
    }

    // Add manifest text file documenting which image belongs to which line
    const manifest = boundLines
      .map((l, i) => `${i + 1}.jpg -> Line ${l.index + 1}: "${l.text}" (${l.boundFrame?.formattedTime})`)
      .join('\n');
    zip.file('sequence_info.txt', manifest);

    if (onProgress) {
      onProgress('Packaging ZIP archive...');
    }

    const zipBase64 = await zip.generateAsync({ type: 'base64' });
    const targetFile = `${FileSystem.documentDirectory}clipoda_bound_seq_${Date.now()}.zip`;

    await FileSystem.writeAsStringAsync(targetFile, zipBase64, {
      encoding: FileSystem.EncodingType.Base64,
    });

    // Share / save using native system dialog
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(targetFile, {
        mimeType: 'application/zip',
        dialogTitle: 'Save Bound Screenshots (Sequence 1, 2, 3...)',
        UTI: 'public.zip-archive',
      });
    }

    return targetFile;
  }
}
