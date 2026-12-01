/**
 * Auto Clipoda — Semantic Auto-Lock / Matching Engine
 *
 * PRD pipeline:
 *   1. Whisper (cloud) transcribes audio and aligns plain script lines to time
 *   2. TwelveLabs semantically searches each line against the indexed video
 *   3. Temporal proximity + semantic relevance + visual quality are combined,
 *      with a global monotonic ordering pass (line N+1 never precedes line N)
 *   4. >=85 auto-locks, 65-84 is flagged for review, <65 stays unbound
 *
 * Works for both Screenshot Mode (boundFrame) and Video Mode (boundClip).
 */

import { WhisperService } from './whisperService';
import { TwelveLabsService } from './twelveLabsService';
import { SemanticFrameMatcher } from './semanticMatcher';
import { SubtitleParser } from './subtitleParser';

const HIGH_THRESHOLD = 85;
const MEDIUM_THRESHOLD = 65;
const PAD_SEC = 0.4;
const MIN_CLIP_SEC = 1;
const MAX_CLIP_SEC = 12;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function levelFor(confidence) {
  if (confidence >= HIGH_THRESHOLD) return 'high';
  if (confidence >= MEDIUM_THRESHOLD) return 'medium';
  return 'low';
}

function formatSec(seconds) {
  return SubtitleParser.formatMs(Math.round(Math.max(0, seconds) * 1000));
}

/**
 * Build the exact boundClip shape used by the manual clipper and exporter.
 * clipNumber/clipIndex are included so the visual clip grids can highlight it.
 */
function buildBoundClip(startSec, endSec, videoDurationSec = 0, segmentDuration = 5) {
  let start = clamp(round2(startSec), 0, Math.max(0, videoDurationSec || Infinity));
  let end = clamp(round2(endSec), start + MIN_CLIP_SEC, start + MAX_CLIP_SEC);
  if (videoDurationSec > 0) end = Math.min(end, videoDurationSec);
  if (end - start < MIN_CLIP_SEC) start = Math.max(0, end - MIN_CLIP_SEC);

  const sliceDuration = Math.max(1, segmentDuration || 5);
  const clipNumber = Math.floor(start / sliceDuration) + 1;
  const formattedStart = formatSec(start);
  const formattedEnd = formatSec(end);
  const entry = {
    clipNumber,
    clipIndex: clipNumber - 1,
    startSec: start,
    endSec: end,
    formattedStart,
    formattedEnd,
    durationSec: round2(end - start),
  };

  return {
    startSec: start,
    endSec: end,
    formattedStart,
    formattedEnd,
    durationSec: entry.durationSec,
    clipNumber,
    clipIndex: clipNumber - 1,
    segments: [entry],
  };
}

function temporalConfidence(lineTimeMs, candidateTimeMs, videoDurationMs) {
  const sigma = Math.max(3000, (videoDurationMs || 600000) * 0.015);
  const diff = Math.abs((lineTimeMs || 0) - (candidateTimeMs || 0));
  return Math.exp(-0.5 * (diff / sigma) ** 2);
}

function videoPathOf(project) {
  const vf = project?.videoFile || {};
  return vf.filePath || vf.path || vf.originalPath || null;
}

function videoFileObject(project) {
  const vf = project?.videoFile;
  if (vf?.name || vf?.size || vf?.filePath) return vf;
  return {
    name: project?.videoName || 'video.mp4',
    size: vf?.size || 0,
    filePath: videoPathOf(project),
  };
}

function scoreSuggestion(suggestion, line, videoDurationMs) {
  const candidateMs =
    suggestion.suggestedFrame?.timeMs != null
      ? suggestion.suggestedFrame.timeMs
      : suggestion.suggestedClip
        ? suggestion.suggestedClip.startSec * 1000
        : line.startTimeMs || 0;
  const temporal = temporalConfidence(line.startTimeMs, candidateMs, videoDurationMs);
  const base = clamp(suggestion.confidence || 0, 0, 99);
  // Keep the engine's semantic/quality score dominant; temporal agreement acts
  // as a soft re-ranker instead of replacing the evidence entirely.
  const combined = Math.round(0.75 * base + 0.25 * temporal * 100);
  suggestion.confidence = clamp(combined, 1, 99);
  suggestion.confidenceLevel = levelFor(suggestion.confidence);
  suggestion.accepted = suggestion.confidenceLevel === 'high';
  suggestion.temporalScore = Math.round(temporal * 100);
  return suggestion;
}

/**
 * PRD step 3: enforce a monotonically increasing match sequence and apply the
 * confidence thresholds. Alternatives are considered first; if none fit the
 * timeline, the candidate is snapped forward with a confidence penalty.
 */
function enforceMonotonic(suggestions, videoDurationMs) {
  let lastTimeMs = -Infinity;

  suggestions.forEach((suggestion) => {
    const isFrame = Boolean(suggestion.suggestedFrame);
    const timeOf = (frameOrClip) =>
      isFrame
        ? frameOrClip?.timeMs || 0
        : (frameOrClip?.startSec || 0) * 1000;

    let primary = suggestion.suggestedFrame || suggestion.suggestedClip;
    let shifted = false;

    if (primary && timeOf(primary) <= lastTimeMs) {
      const usableAlternative = (suggestion.alternatives || []).find(
        (alt) => timeOf(alt.frame || alt.clip) > lastTimeMs
      );
      if (usableAlternative) {
        const altConfidence = clamp(usableAlternative.percent || suggestion.confidence, 1, 99);
        const oldPrimary = primary;
        const oldConfidence = suggestion.confidence;

        if (isFrame) {
          suggestion.suggestedFrame = usableAlternative.frame;
        } else {
          suggestion.suggestedClip = usableAlternative.clip;
        }

        suggestion.alternatives = [
          {
            ...(isFrame ? { frame: oldPrimary } : { clip: oldPrimary }),
            percent: oldConfidence,
            note: 'Previous suggestion',
          },
          ...suggestion.alternatives.filter((alt) => alt !== usableAlternative),
        ].slice(0, 4);
        suggestion.confidence = altConfidence;
        primary = suggestion.suggestedFrame || suggestion.suggestedClip;
        shifted = true;
      } else {
        const snapMs = lastTimeMs + (isFrame ? 200 : 100);
        if (isFrame) {
          const frames = suggestion.allFrames || [];
          const nextFrame = frames.find((f) => f.timeMs > lastTimeMs) || primary;
          suggestion.suggestedFrame = { ...nextFrame, timeMs: Math.max(nextFrame.timeMs, snapMs) };
        } else {
          const snapSec = snapMs / 1000;
          suggestion.suggestedClip = buildBoundClip(
            snapSec,
            snapSec + Math.max(MIN_CLIP_SEC, (primary.endSec || 0) - (primary.startSec || 0)),
            videoDurationMs / 1000,
            suggestion.segmentDuration || 5
          );
        }
        primary = suggestion.suggestedFrame || suggestion.suggestedClip;
        shifted = true;
      }
    }

    if (shifted) {
      suggestion.monotonicAdjusted = true;
      suggestion.confidence = clamp(suggestion.confidence - 8, 1, 99);
      suggestion.reason = `${suggestion.reason || 'Match'} • sequence-aligned`;
    }

    suggestion.confidenceLevel = levelFor(suggestion.confidence);
    suggestion.accepted = suggestion.confidenceLevel === 'high';
    if (primary) lastTimeMs = timeOf(primary);
  });

  return suggestions;
}

async function ensureTwelveLabsIndex(project, onProgress) {
  const videoName = project.videoName || project.videoFile?.name || 'video';
  const videoSize = project.videoFile?.size || 0;
  const cached = TwelveLabsService.getCachedIndex(videoName, videoSize);
  if (cached?.indexId) return cached.indexId;

  const filePath = videoPathOf(project);
  if (!filePath) {
    throw new Error('Original video path is required to index with TwelveLabs.');
  }

  if (onProgress) {
    onProgress({
      stage: 'indexing',
      percent: 25,
      message: 'Creating TwelveLabs video index (first run only)...',
    });
  }

  const indexId = await TwelveLabsService.createIndex(`clipoda_${Date.now()}`);
  const fileObj = videoFileObject(project);
  const result = await TwelveLabsService.uploadAndIndexVideo(indexId, fileObj, (p) => {
    if (onProgress && p?.percent != null) {
      onProgress({
        stage: 'indexing',
        percent: clamp(Math.round(p.percent * 0.5 + 25), 25, 60),
        message: p.message || 'Indexing video with TwelveLabs...',
      });
    }
  });

  TwelveLabsService.setCachedIndex(videoName, videoSize, {
    indexId,
    videoId: result.videoId,
    indexedAt: new Date().toISOString(),
  });
  return indexId;
}

/**
 * Video Mode: build clip candidates from Whisper line timing (+ padding),
 * extended by TwelveLabs scene boundaries when a strong hit is nearby.
 */
async function matchVideoClips(eligibleLines, project, useSemantic, onProgress) {
  const durationSec = project.videoDuration || 0;
  const segmentDuration = project.segmentDuration || 5;
  const videoDurationMs = durationSec * 1000;
  const suggestions = [];

  let indexId = null;
  if (useSemantic && TwelveLabsService.hasApiKey()) {
    indexId = await ensureTwelveLabsIndex(project, onProgress);
  }

  for (let i = 0; i < eligibleLines.length; i++) {
    const line = eligibleLines[i];
    if (onProgress) {
      onProgress({
        stage: 'searching',
        percent: Math.round(60 + ((i + 1) / eligibleLines.length) * 35),
        message: `Matching clip ${i + 1}/${eligibleLines.length}...`,
      });
    }

    const startSec = Math.max(0, (line.startTimeMs || 0) / 1000 - PAD_SEC);
    const endSec = Math.max(startSec + MIN_CLIP_SEC, (line.endTimeMs || line.startTimeMs + 3000) / 1000 + PAD_SEC);
    let clipStart = startSec;
    let clipEnd = Math.min(endSec, durationSec || endSec);
    let semanticScore = null;
    let thumbnailUrl = '';
    let reason = line.timingSource === 'whisper'
      ? `Whisper dialogue timing (${formatSec(clipStart)})`
      : `Estimated script timing (${formatSec(clipStart)})`;
    const alternatives = [];

    if (indexId) {
      let hits = [];
      try {
        hits = await TwelveLabsService.searchLineClips(indexId, line.text || '');
      } catch (err) {
        console.warn(`TwelveLabs clip search failed for line ${i + 1}:`, err);
      }

      const ranked = (hits || [])
        .map((hit) => {
          const hitStart = Number(hit.start);
          const hitEnd = Number(hit.end);
          return {
            ...hit,
            hitStart: Number.isFinite(hitStart) ? hitStart : 0,
            hitEnd: Number.isFinite(hitEnd) ? hitEnd : hitStart + 3,
            scoreValue: clamp(Number(hit.score) || 70, 0, 99),
          };
        })
        .filter((hit) => Number.isFinite(hit.hitStart))
        .sort((a, b) => b.scoreValue - a.scoreValue);

      if (ranked.length > 0) {
        const best = ranked[0];
        const diffSec = Math.abs(best.hitStart - startSec);
        semanticScore = best.scoreValue / 100;
        thumbnailUrl = best.thumbnail_url || '';

        // Extend the Whisper line range to the semantic scene when the hit is
        // close in time and its length is sane. Otherwise keep line timing.
        if (diffSec <= 20 && best.hitEnd > best.hitStart && best.hitEnd - best.hitStart <= 20) {
          const candidateStart = Math.min(clipStart, best.hitStart);
          const candidateEnd = Math.max(clipEnd, best.hitEnd);
          if (candidateEnd - candidateStart <= MAX_CLIP_SEC) {
            clipStart = candidateStart;
            clipEnd = candidateEnd;
          }
        }
        reason = `Whisper timing + TwelveLabs scene (score ${best.scoreValue}%) • ${formatSec(clipStart)}`;

        ranked.slice(0, 4).forEach((hit) => {
          const altClip = buildBoundClip(hit.hitStart, hit.hitEnd, durationSec, segmentDuration);
          alternatives.push({
            clip: altClip,
            percent: hit.scoreValue,
            note: `TwelveLabs (${Math.round(Math.abs(hit.hitStart - startSec))}s away)`,
            thumbnailUrl: hit.thumbnail_url || '',
          });
        });
      }
    }

    const lineDurSec = Math.max(0.5, (line.endTimeMs || line.startTimeMs + 3000) / 1000 - (line.startTimeMs || 0) / 1000);
    const semanticPart = semanticScore != null ? semanticScore : 0.5;
    const temporalPart = temporalConfidence(line.startTimeMs, clipStart * 1000, videoDurationMs);
    const timingReliability = line.timingSource === 'whisper' ? 0.95 : 0.7;
    const baseConfidence =
      semanticScore != null
        ? 0.55 * semanticPart + 0.3 * temporalPart + 0.15 * timingReliability
        : 0.7 * temporalPart + 0.3 * timingReliability;

    suggestions.push({
      lineIndex: line.index,
      lineId: line.id,
      lineText: line.text,
      formattedStart: line.formattedStart,
      formattedEnd: line.formattedEnd,
      startTimeMs: line.startTimeMs,
      endTimeMs: line.endTimeMs,
      suggestedClip: buildBoundClip(clipStart, clipEnd, durationSec, segmentDuration),
      suggestedFrame: null,
      thumbnailUrl,
      confidence: clamp(Math.round(baseConfidence * 100), 1, 99),
      confidenceLevel: 'medium',
      reason,
      alternatives,
      accepted: false,
      engine: indexId ? 'Whisper + TwelveLabs Marengo' : 'Whisper Timing Engine',
      timingSource: line.timingSource || 'original',
      semanticScore: semanticScore == null ? null : Math.round(semanticScore * 100),
      temporalScore: Math.round(temporalPart * 100),
      lineDurationSec: round2(lineDurSec),
      segmentDuration,
      allFrames: [],
    });
  }

  return enforceMonotonic(suggestions, videoDurationMs);
}

/**
 * Screenshot Mode: reuse the existing frame matcher (offline heuristics or
 * TwelveLabs frame snapping), then apply the shared scoring/alignment rules.
 */
async function matchScreenshots(eligibleLines, project, useSemantic, onProgress) {
  const frames = project.allFrames || [];
  const videoDurationMs = project.videoDurationMs || (frames.at(-1)?.timeMs || 0) + 2000;
  let suggestions = [];

  if (useSemantic && TwelveLabsService.hasApiKey()) {
    try {
      suggestions = await TwelveLabsService.matchLinesWithTwelveLabs(
        eligibleLines,
        frames,
        videoFileObject(project),
        onProgress
      );
    } catch (err) {
      console.warn('TwelveLabs screenshot match failed, using offline matcher:', err);
      suggestions = await SemanticFrameMatcher.matchLinesToFrames(eligibleLines, frames, onProgress);
    }
  } else {
    suggestions = await SemanticFrameMatcher.matchLinesToFrames(eligibleLines, frames, onProgress);
  }

  const byIndex = new Map(eligibleLines.map((line) => [line.index, line]));
  suggestions.forEach((suggestion) => {
    const line = byIndex.get(suggestion.lineIndex) || eligibleLines[0];
    suggestion.endTimeMs = line?.endTimeMs;
    suggestion.suggestedClip = null;
    suggestion.timingSource = line?.timingSource || 'original';
    suggestion.allFrames = frames;
    if (line?.timingSource === 'whisper' || line?.timingSource === 'whisper_estimated') {
      suggestion.reason = `Whisper-aligned • ${suggestion.reason || 'semantic match'}`;
    }
    scoreSuggestion(suggestion, line || {}, videoDurationMs);
  });

  return enforceMonotonic(suggestions, videoDurationMs);
}

export const AutoMatchEngine = {
  HIGH_THRESHOLD,
  MEDIUM_THRESHOLD,

  /**
   * @param {object} options
   * @param {object} options.project current desktop project
   * @param {'ai'|'offline'} options.engine chosen engine
   * @param {(progress:{stage:string,percent:number,message:string})=>void} [options.onProgress]
   */
  async runAutoMatch({ project, videoFile, engine = 'ai', onProgress }) {
    if (!project || !Array.isArray(project.lines) || project.lines.length === 0) {
      throw new Error('No script lines are available for auto-matching.');
    }

    // Older screenshot projects did not persist the source video object.
    // Fall back to the App's current selection so Whisper/TwelveLabs still work.
    const activeProject = {
      ...project,
      videoFile: project.videoFile || videoFile || null,
    };

    const report = (stage, percent, message) => {
      if (onProgress) onProgress({ stage, percent, message });
    };
    const warnings = [];
    const useSemantic = engine !== 'offline';
    const isVideoMode = project.type === 'video_clips';

    // PRD step 1: Whisper alignment (skipped for offline and for already-bound lines)
    let alignedLines = project.lines.map((line) => ({ ...line }));
    let timingSource = 'original';

    if (useSemantic) {
      const filePath = videoPathOf(activeProject);
      if (WhisperService.hasApiKey() && filePath) {
        let unsubscribeAudio = null;
        try {
          if (window.electronAPI?.onAudioExtractProgress) {
            unsubscribeAudio = window.electronAPI.onAudioExtractProgress((audioProgress) => {
              report(
                'extracting',
                3 + Math.round((audioProgress.percent || 0) * 0.07),
                `Preparing compressed audio (${audioProgress.current}/${audioProgress.total})...`
              );
            });
          }
          const transcript = await WhisperService.transcribeVideo(filePath, (progress) => {
            report(progress.stage, clamp(progress.percent || 0, 0, 20), progress.message || 'Transcribing audio...');
          });
          alignedLines = WhisperService.alignScriptLines(
            alignedLines,
            transcript,
            project.videoDurationMs || (project.videoDuration || 0) * 1000
          );
          timingSource = transcript.hasTimestamps ? 'whisper' : 'whisper_estimated';
        } catch (err) {
          warnings.push(`Whisper alignment skipped: ${err.message}`);
          report('whisper_fallback', 18, 'Whisper unavailable — using existing script timing.');
        } finally {
          if (typeof unsubscribeAudio === 'function') unsubscribeAudio();
        }
      } else {
        warnings.push(
          WhisperService.hasApiKey()
            ? 'Video path unavailable — using existing script timing.'
            : 'Whisper API key not configured — using existing script timing.'
        );
      }
    }

    // PRD conditional locking: never overwrite a manual lock.
    const eligibleLines = alignedLines.filter((line) => !line.boundFrame && !line.boundClip);
    const skippedCount = alignedLines.length - eligibleLines.length;
    if (eligibleLines.length === 0) {
      return {
        suggestions: [],
        alignedLines,
        timingSource,
        warnings,
        skippedCount,
        stats: { high: 0, medium: 0, low: 0, locked: 0, review: 0, unbound: 0 },
      };
    }

    if (!isVideoMode && !(project.allFrames || []).length) {
      throw new Error('No screenshots found. Load screenshots before auto-matching.');
    }

    report('matching', 30, 'Aligning script lines to visual scenes...');

    const suggestions = isVideoMode
      ? await matchVideoClips(eligibleLines, activeProject, useSemantic, onProgress)
      : await matchScreenshots(eligibleLines, activeProject, useSemantic, onProgress);

    const stats = {
      high: suggestions.filter((s) => s.confidenceLevel === 'high').length,
      medium: suggestions.filter((s) => s.confidenceLevel === 'medium').length,
      low: suggestions.filter((s) => s.confidenceLevel === 'low').length,
      locked: 0,
      review: 0,
      unbound: 0,
    };
    stats.locked = stats.high;
    stats.review = stats.medium;
    stats.unbound = stats.low;

    report('done', 100, 'Auto-match analysis complete.');

    return { suggestions, alignedLines, timingSource, warnings, skippedCount, stats };
  },
};
