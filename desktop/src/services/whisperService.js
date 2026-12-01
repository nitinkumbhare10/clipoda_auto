/**
 * Cloud Whisper transcription + script alignment service.
 *
 * Step 1 of the Auto-Match PRD: turn the video's audio into timed transcript
 * segments, then align plain line-separated script text to those timestamps.
 *
 * Works with OpenAI Whisper and any OpenAI-compatible endpoint (Groq, etc.).
 * All heavy lifting happens in the cloud, which keeps the desktop app usable
 * on low-core i3 machines.
 */

import { SubtitleParser } from './subtitleParser';

const STORAGE_KEY_API_KEY = 'clipoda_whisper_api_key';
const STORAGE_KEY_BASE_URL = 'clipoda_whisper_base_url';
const STORAGE_KEY_MODEL = 'clipoda_whisper_model';
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'whisper-1';
const CHUNK_SECONDS = 600; // 10 minutes ≈ 1.8 MB as 16 kHz / 24 kbps mono MP3

function readStorage(key, fallback = '') {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value) localStorage.setItem(key, String(value).trim());
    else localStorage.removeItem(key);
  } catch (err) {
    console.warn('Whisper settings could not be persisted:', err);
  }
}

function base64ToBlob(base64, mime = 'audio/mpeg') {
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(text) {
  return new Set(normalizeText(text).split(' ').filter((word) => word.length > 1));
}

function tokenSimilarity(a, b) {
  const setA = tokenSet(a);
  const setB = tokenSet(b);
  if (!setA.size || !setB.size) return 0;
  let shared = 0;
  setA.forEach((word) => {
    if (setB.has(word)) shared++;
  });
  return (2 * shared) / (setA.size + setB.size);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class WhisperService {
  // ---------------------------------------------------------------- config

  static getConfig() {
    const fileKeys = (typeof window !== 'undefined' && window.aiKeys) || {};
    return {
      apiKey: readStorage(STORAGE_KEY_API_KEY) || fileKeys.whisperApiKey || '',
      baseUrl: (
        readStorage(STORAGE_KEY_BASE_URL) ||
        fileKeys.whisperBaseUrl ||
        DEFAULT_BASE_URL
      ).replace(/\/+$/, ''),
      model: readStorage(STORAGE_KEY_MODEL) || fileKeys.whisperModel || DEFAULT_MODEL,
    };
  }

  static getApiKey() {
    return WhisperService.getConfig().apiKey;
  }

  static hasApiKey() {
    return Boolean(WhisperService.getApiKey().trim());
  }

  static setApiKey(key) {
    writeStorage(STORAGE_KEY_API_KEY, (key || '').trim());
  }

  static getBaseUrl() {
    return WhisperService.getConfig().baseUrl;
  }

  static setBaseUrl(url) {
    writeStorage(STORAGE_KEY_BASE_URL, (url || '').trim() || DEFAULT_BASE_URL);
  }

  static getModel() {
    return WhisperService.getConfig().model;
  }

  static setModel(model) {
    writeStorage(STORAGE_KEY_MODEL, (model || '').trim() || DEFAULT_MODEL);
  }

  static async validateApiKey(key, baseUrl) {
    const apiKey = (key || WhisperService.getApiKey()).trim();
    const url = ((baseUrl || WhisperService.getBaseUrl()) || DEFAULT_BASE_URL).replace(/\/+$/, '');
    if (!apiKey) return { success: false, error: 'API Key is empty.' };

    try {
      const res = await fetch(`${url}/models`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) {
        return { success: false, error: `Transcription provider returned HTTP ${res.status}.` };
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message || 'Network error connecting to transcription provider.' };
    }
  }

  // ------------------------------------------------------------ transcribe

  static async extractAudio(filePath, onProgress) {
    if (!window.electronAPI?.extractAudioForTranscription) {
      throw new Error('Audio extraction requires the Auto Clipoda desktop app.');
    }
    const result = await window.electronAPI.extractAudioForTranscription(filePath, CHUNK_SECONDS);
    if (!result?.success) {
      throw new Error(result?.error || 'Could not extract audio from the video.');
    }
    if (onProgress && window.electronAPI.onAudioExtractProgress) {
      // Main process emits progress while chunks are written; callers can subscribe
      // separately through onAudioExtractProgress if they want a live bar.
    }
    return result;
  }

  static async transcribeChunk(audio, config) {
    const buildBody = (withTimestamps) => {
      const body = new FormData();
      body.append('file', base64ToBlob(audio.base64), audio.name || 'audio.mp3');
      body.append('model', config.model);
      body.append('response_format', withTimestamps ? 'verbose_json' : 'json');
      if (withTimestamps) body.append('timestamp_granularities[]', 'segment');
      return body;
    };

    const request = async (withTimestamps) => {
      const res = await fetch(`${config.baseUrl}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey}` },
        body: buildBody(withTimestamps),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        let message = text;
        try {
          const parsed = JSON.parse(text);
          message = parsed.error?.message || parsed.message || message;
        } catch {}
        const err = new Error(message || `Whisper transcription failed: HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return res.json();
    };

    // Providers that do not support verbose_json / timestamp granularities
    // still work with the plain JSON response; we then estimate timing from
    // the line positions in the transcript text.
    try {
      return await request(true);
    } catch (err) {
      if (err.status !== 400 && err.status !== 422 && err.status !== 404) throw err;
      return request(false);
    }
  }

  static async transcribeVideo(filePath, onProgress) {
    const config = WhisperService.getConfig();
    if (!config.apiKey) {
      throw new Error('Whisper API key is missing. Add it in AI Settings to align scripts with audio.');
    }

    const report = (stage, percent, message) => {
      if (onProgress) onProgress({ stage, percent, message });
    };

    report('extracting', 5, 'Extracting audio from video (compressed in chunks)...');
    const audioResult = await WhisperService.extractAudio(filePath, onProgress);
    const files = audioResult.files || [];
    if (!files.length) throw new Error('No audio chunks were produced for this video.');

    const segments = [];
    const textParts = [];
    let durationSec = audioResult.totalDurationSec || 0;

    for (let i = 0; i < files.length; i++) {
      const audio = files[i];
      report(
        'transcribing',
        Math.round(10 + ((i + 1) / files.length) * 75),
        `Whisper transcription: audio chunk ${i + 1}/${files.length}...`
      );

      let data;
      try {
        data = await WhisperService.transcribeChunk(audio, config);
      } catch (err) {
        throw new Error(`Whisper failed on chunk ${i + 1}: ${err.message}`);
      }

      const chunkText = String(data?.text || '').trim();
      if (chunkText) textParts.push(chunkText);
      if (Number(data?.duration) > 0) durationSec = Math.max(durationSec, audio.startSec + Number(data.duration));

      if (Array.isArray(data?.segments)) {
        data.segments.forEach((seg) => {
          const start = Number(seg.start);
          const end = Number(seg.end);
          if (!Number.isFinite(start)) return;
          segments.push({
            start: start + audio.startSec,
            end: Number.isFinite(end) ? end + audio.startSec : start + audio.startSec + 2,
            text: String(seg.text || '').trim(),
          });
        });
      }
    }

    segments.sort((a, b) => a.start - b.start);

    return {
      text: textParts.join(' ').trim(),
      segments,
      durationSec,
      hasTimestamps: segments.length > 0,
    };
  }

  // -------------------------------------------------------------- alignment

  /**
   * Align line-separated script text to Whisper output.
   * Uses a monotonic dynamic-programming match when segments carry timestamps,
   * and falls back to proportional word-position mapping otherwise.
   */
  static alignScriptLines(lines, transcript, videoDurationMs = 0) {
    if (!Array.isArray(lines) || lines.length === 0) return [];

    const updated = lines.map((line) => ({ ...line }));
    const transcriptDurationMs =
      transcript?.durationSec > 0 ? transcript.durationSec * 1000 : videoDurationMs || 0;
    const durationMs = transcriptDurationMs || updated.length * 4000;
    const segments = Array.isArray(transcript?.segments) ? transcript.segments : [];

    if (!transcript?.text && segments.length === 0) {
      return updated.map((line) => ({ ...line, timingSource: 'original' }));
    }

    if (segments.length > 0) {
      WhisperService.alignWithSegments(updated, segments, durationMs);
    } else {
      WhisperService.alignWithWords(updated, transcript.text || '', durationMs);
    }

    return updated;
  }

  static alignWithSegments(lines, segments, durationMs) {
    const n = lines.length;
    const m = segments.length;
    const sigma = Math.max(1500, (durationMs / n) * 1.25);
    const dp = Array.from({ length: n }, () => new Float64Array(m).fill(-Infinity));
    const choice = Array.from({ length: n }, () => new Int32Array(m).fill(-1));

    for (let i = 0; i < n; i++) {
      // Prefix maxima of the previous row keep the DP at O(lines * segments)
      // even for long movies with thousands of Whisper segments.
      const prefixBest = new Float64Array(m).fill(-Infinity);
      const prefixIndex = new Int32Array(m).fill(-1);
      if (i > 0) {
        let running = -Infinity;
        let runningIndex = -1;
        for (let j = 0; j < m; j++) {
          if (dp[i - 1][j] > running) {
            running = dp[i - 1][j];
            runningIndex = j;
          }
          prefixBest[j] = running;
          prefixIndex[j] = runningIndex;
        }
      }

      for (let j = 0; j < m; j++) {
        const bestPrev = i === 0 ? 0 : prefixBest[j];
        choice[i][j] = i === 0 ? -1 : prefixIndex[j];

        if (bestPrev === -Infinity) continue;

        const seg = segments[j];
        const expectedStart = (i / n) * durationMs;
        const diff = Math.abs(seg.start * 1000 - expectedStart);
        const similarity = tokenSimilarity(lines[i].text, seg.text);
        const timeScore = Math.exp(-0.5 * (diff / sigma) ** 2);
        const score = 0.8 * similarity + 0.2 * timeScore;
        if (score < 0.05) continue;
        dp[i][j] = bestPrev + score;
      }
    }

    const assigned = new Array(n).fill(-1);
    let bestEnd = -1;
    let bestScore = -Infinity;
    for (let j = 0; j < m; j++) {
      if (dp[n - 1][j] > bestScore) {
        bestScore = dp[n - 1][j];
        bestEnd = j;
      }
    }

    if (bestEnd >= 0 && bestScore > -Infinity) {
      let cursor = bestEnd;
      for (let i = n - 1; i >= 0; i--) {
        assigned[i] = cursor;
        cursor = choice[i][cursor];
        if (cursor < 0) break;
      }
    }

    const avgLineMs = durationMs / n;
    for (let i = 0; i < n; i++) {
      let startMs;
      let endMs;
      let confidence = 0;

      if (assigned[i] >= 0) {
        const seg = segments[assigned[i]];
        startMs = seg.start * 1000;
        endMs = seg.end * 1000;
        confidence = Math.round(tokenSimilarity(lines[i].text, seg.text) * 100);
      } else {
        const prev = assigned.findIndex((val, idx) => idx < i && val >= 0);
        let next = -1;
        for (let k = i + 1; k < n; k++) {
          if (assigned[k] >= 0) {
            next = k;
            break;
          }
        }
        const prevEnd = prev >= 0 ? segments[assigned[prev]].end * 1000 : 0;
        const nextStart = next >= 0 ? segments[assigned[next]].start * 1000 : durationMs;
        const span = Math.max(1, next - (prev >= 0 ? prev : -1));
        startMs = prevEnd + ((nextStart - prevEnd) * (i - (prev >= 0 ? prev : -1))) / span;
        endMs = startMs + avgLineMs;
      }

      startMs = clamp(startMs, 0, Math.max(0, durationMs - 500));
      endMs = clamp(Math.max(endMs, startMs + 600), startMs + 500, startMs + 9000);
      if (durationMs > 0) endMs = Math.min(endMs, durationMs);

      lines[i] = {
        ...lines[i],
        startTimeMs: Math.round(startMs),
        endTimeMs: Math.round(endMs),
        formattedStart: SubtitleParser.formatMs(startMs),
        formattedEnd: SubtitleParser.formatMs(endMs),
        timingSource: assigned[i] >= 0 ? 'whisper' : 'whisper_estimated',
        timingConfidence: confidence,
      };
    }

    // Guarantee a strictly increasing timeline (PRD step 3 monotonic requirement)
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].startTimeMs <= lines[i - 1].startTimeMs) {
        const shifted = Math.min(lines[i - 1].endTimeMs, lines[i - 1].startTimeMs + 700);
        lines[i].startTimeMs = shifted;
        lines[i].endTimeMs = Math.max(shifted + 600, lines[i].endTimeMs);
        lines[i].formattedStart = SubtitleParser.formatMs(shifted);
        lines[i].formattedEnd = SubtitleParser.formatMs(lines[i].endTimeMs);
        lines[i].timingSource = 'whisper_estimated';
      }
    }
  }

  static alignWithWords(lines, transcriptText, durationMs) {
    const words = String(transcriptText || '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
    if (!words.length) {
      lines.forEach((line, i) => {
        const startMs = (i / lines.length) * durationMs;
        const endMs = ((i + 1) / lines.length) * durationMs;
        lines[i] = {
          ...line,
          startTimeMs: Math.round(startMs),
          endTimeMs: Math.round(endMs),
          formattedStart: SubtitleParser.formatMs(startMs),
          formattedEnd: SubtitleParser.formatMs(endMs),
          timingSource: 'whisper_estimated',
          timingConfidence: 0,
        };
      });
      return;
    }

    lines.forEach((line, i) => {
      const lineWords = normalizeText(line.text).split(' ').filter(Boolean);
      const windowSize = clamp(lineWords.length || 5, 3, 30);
      const expectedIdx = Math.round((i / lines.length) * words.length);
      const searchStart = Math.max(0, expectedIdx - windowSize * 2);
      const searchEnd = Math.min(words.length - windowSize, expectedIdx + windowSize * 2);

      let bestIdx = clamp(expectedIdx, 0, Math.max(0, words.length - windowSize));
      let bestScore = -1;
      for (let pos = searchStart; pos <= searchEnd; pos++) {
        const candidate = words.slice(pos, pos + windowSize).join(' ');
        const score = tokenSimilarity(line.text, candidate);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = pos;
        }
      }

      const startMs = (bestIdx / words.length) * durationMs;
      const endMs = ((bestIdx + windowSize) / words.length) * durationMs;
      lines[i] = {
        ...line,
        startTimeMs: Math.round(startMs),
        endTimeMs: Math.round(Math.min(durationMs, Math.max(startMs + 600, endMs))),
        formattedStart: SubtitleParser.formatMs(startMs),
        formattedEnd: SubtitleParser.formatMs(Math.min(durationMs, Math.max(startMs + 600, endMs))),
        timingSource: bestScore > 0.2 ? 'whisper_estimated' : 'whisper_fallback',
        timingConfidence: Math.round(Math.max(0, bestScore) * 100),
      };
    });
  }
}
