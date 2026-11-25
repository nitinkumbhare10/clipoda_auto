import { SubtitleParser } from './subtitleParser';
import JSZip from 'jszip';

export class VideoFrameExtractor {
  /**
   * Whole Video Screenshot Extraction
   * Extracts screenshots across the entire video timeline at the specified FPS.
   * @param {File|string} videoSource File object or URL string
   * @param {string} rawSubtitles SRT, VTT, or TXT content
   * @param {number} fps Screenshots per second (1 to 5)
   * @param {function} onProgress Progress callback ({ percent, currentShot, totalShots })
   */
  static async processVideoWithSubtitles(videoSource, rawSubtitles, fps = 2, onProgress) {
    const rawLines = SubtitleParser.parse(rawSubtitles);
    if (!rawLines || rawLines.length === 0) {
      throw new Error('No valid subtitle or script lines found.');
    }

    const safeFps = Math.max(1, Math.min(5, fps));
    const stepMs = Math.round(1000 / safeFps);

    // Create an offscreen video element
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    let videoUrl = '';
    let videoName = 'video.mp4';

    if (typeof videoSource === 'string') {
      videoUrl = videoSource;
      videoName = videoSource.split('/').pop() || 'video.mp4';
    } else if (videoSource instanceof File || videoSource instanceof Blob) {
      videoUrl = URL.createObjectURL(videoSource);
      videoName = videoSource.name || 'video.mp4';
    } else if (videoSource?.fileUrl) {
      videoUrl = videoSource.fileUrl;
      videoName = videoSource.name || 'video.mp4';
    }

    video.src = videoUrl;

    // Wait for metadata to load
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Failed to load video file. Please check format.'));
    });

    const videoDurationMs = (video.duration || 0) * 1000;
    const videoWidth = video.videoWidth || 1280;
    const videoHeight = video.videoHeight || 720;
    const aspectRatio = videoWidth / videoHeight;

    // Distribute auto-timed TXT lines evenly across video duration
    if (videoDurationMs > 0 && rawLines.some((l) => l.isAutoTimed)) {
      const slotMs = Math.floor(videoDurationMs / rawLines.length);
      rawLines.forEach((l, idx) => {
        l.startMs = idx * slotMs;
        l.endMs = idx === rawLines.length - 1 ? Math.floor(videoDurationMs) : (idx + 1) * slotMs;
      });
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoWidth;
    canvas.height = videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });

    // Compute sample timestamps across the video
    const effectiveDurationMs = Math.max(1000, videoDurationMs || 10000);
    const sampleSet = new Set();

    const isLongVideo = effectiveDurationMs > 600000; // > 10 minutes (full movie / episode)
    const hasTimedSubs = rawLines.some((l) => !l.isAutoTimed && (l.startMs || 0) > 0);

    if (isLongVideo && hasTimedSubs) {
      // Smart Subtitle Sampling: Capture key frames around each dialogue
      for (const line of rawLines) {
        const s = Math.max(0, line.startMs || 0);
        const e = Math.min(effectiveDurationMs, line.endMs || s + 2000);
        const mid = Math.round((s + e) / 2);

        sampleSet.add(Math.max(0, s - 600));
        sampleSet.add(s);
        sampleSet.add(mid);
        sampleSet.add(e);
      }

      // Add sparse background anchor shots every 15s to keep overview coverage
      const sparseStep = 15000;
      for (let t = 0; t < effectiveDurationMs; t += sparseStep) {
        sampleSet.add(t);
      }
    } else {
      // Standard video: uniform sampling at specified FPS
      for (let t = 0; t < effectiveDurationMs; t += stepMs) {
        sampleSet.add(t);
      }
    }

    if (sampleSet.size === 0) sampleSet.add(0);
    const sampleTimes = Array.from(sampleSet).sort((a, b) => a - b);


    const allFrames = [];
    const totalShots = sampleTimes.length;

    for (let i = 0; i < totalShots; i++) {
      const timeMs = sampleTimes[i];
      const seekSeconds = Math.max(0, timeMs / 1000);

      await new Promise((resolve) => {
        let isDone = false;
        const onSeeked = () => {
          if (!isDone) {
            isDone = true;
            video.removeEventListener('seeked', onSeeked);
            resolve();
          }
        };

        video.addEventListener('seeked', onSeeked, { once: true });
        video.currentTime = seekSeconds;

        setTimeout(() => {
          if (!isDone) {
            isDone = true;
            video.removeEventListener('seeked', onSeeked);
            resolve();
          }
        }, 300);
      });

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const uri = canvas.toDataURL('image/jpeg', 0.85);

      const frame = {
        id: `frame_${i}_${timeMs}`,
        index: i,
        timeMs,
        formattedTime: SubtitleParser.formatMs(timeMs, true),
        uri,
      };

      allFrames.push(frame);

      if (onProgress && totalShots > 0) {
        const percent = Math.round(((i + 1) / totalShots) * 100);
        onProgress({
          percent,
          currentShot: i + 1,
          totalShots,
        });
      }
    }

    // Build subtitle lines (initially unbound, user manually selects and locks)
    const lines = rawLines.map((raw, idx) => {
      return {
        id: `line_${idx}`,
        index: idx,
        startTimeMs: raw.startMs,
        endTimeMs: raw.endMs,
        formattedStart: SubtitleParser.formatMs(raw.startMs),
        formattedEnd: SubtitleParser.formatMs(raw.endMs),
        text: raw.text,
        boundFrame: null,
      };
    });

    return {
      id: `project_${Date.now()}`,
      videoName,
      videoDurationMs: effectiveDurationMs,
      fps: safeFps,
      totalLines: lines.length,
      totalFrames: allFrames.length,
      lines,
      allFrames,
      aspectRatio,
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Export bound screenshots as a sequential ZIP: 1.jpg, 2.jpg, 3.jpg ...
   */
  static async exportBoundScreenshotsZip(lines, videoName) {
    const boundLines = lines.filter((l) => !!l.boundFrame?.uri);
    if (boundLines.length === 0) {
      throw new Error('No screenshots have been bound to any lines yet.');
    }

    boundLines.sort((a, b) => a.index - b.index);

    const zip = new JSZip();

    for (let i = 0; i < boundLines.length; i++) {
      const line = boundLines[i];
      const base64Data = line.boundFrame.uri.replace(/^data:image\/[a-z]+;base64,/, '');
      const fileName = `${i + 1}.jpg`;
      zip.file(fileName, base64Data, { base64: true });
    }

    const manifest = boundLines
      .map((l, i) => `${i + 1}.jpg -> Line ${l.index + 1}: "${l.text}" (${l.boundFrame.formattedTime})`)
      .join('\n');
    zip.file('sequence_info.txt', manifest);

    if (window.electronAPI?.saveZipDialog && window.electronAPI?.writeFile) {
      const defaultName = `${(videoName || 'clipoda').replace(/\.[^/.]+$/, '')}_bound_seq.zip`;
      const targetPath = await window.electronAPI.saveZipDialog(defaultName);
      if (targetPath) {
        // Native JSZip base64 export - does not require Node Buffer in renderer
        const base64 = await zip.generateAsync({ type: 'base64' });
        const res = await window.electronAPI.writeFile(targetPath, base64);
        if (res && res.success === false) {
          throw new Error(res.error || 'Failed to save ZIP file to selected path.');
        }
        return { success: true, path: targetPath, count: boundLines.length };
      }
      return { canceled: true };
    } else {
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(videoName || 'clipoda').replace(/\.[^/.]+$/, '')}_bound_seq.zip`;
      a.click();
      URL.revokeObjectURL(url);
      return { success: true, count: boundLines.length };
    }
  }
}
