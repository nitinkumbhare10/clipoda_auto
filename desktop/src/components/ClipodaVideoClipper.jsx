import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Film,
  Scissors,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Lock,
  Unlock,
  Bookmark,
  RefreshCw,
  Zap,
  Check,
  Loader2,
  Clock,
  Trash2,
  Keyboard,
  X,
  Plus,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Eye,
  Volume2,
  VolumeX,
  FlipHorizontal,
  Search,
  Grid,
  FileText,
  Upload,
  ArrowLeft,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { SubtitleParser } from '../services/subtitleParser';

/**
 * Modern Video Editor Dual-Handle Trimmer Slider
 * Has draggable Left Handle (Start cut) & Right Handle (End cut)
 */
function DualHandleTrimmer({
  clipNumber,
  clipStart,
  clipEnd,
  trimStart,
  trimEnd,
  currentTime,
  onTrimChange,
  onSeek,
  formatSec,
  onRemove = null,
  isRemovable = false,
  label = '',
}) {
  const trackRef = useRef(null);
  const [isDraggingLeft, setIsDraggingLeft] = useState(false);
  const [isDraggingRight, setIsDraggingRight] = useState(false);

  const clipDuration = Math.max(0.1, clipEnd - clipStart);

  const startPercent = Math.max(0, Math.min(100, ((trimStart - clipStart) / clipDuration) * 100));
  const endPercent = Math.max(0, Math.min(100, ((trimEnd - clipStart) / clipDuration) * 100));
  const playheadPercent = Math.max(0, Math.min(100, ((currentTime - clipStart) / clipDuration) * 100));

  // Dragging logic for Left & Right handles
  useEffect(() => {
    if (!isDraggingLeft && !isDraggingRight) return;

    const handleMouseMove = (e) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const clientX = e.clientX;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetTime = clipStart + ratio * clipDuration;

      if (isDraggingLeft) {
        const newStart = Math.max(clipStart, Math.min(trimEnd - 0.2, targetTime));
        const rounded = Number(newStart.toFixed(2));
        onTrimChange({ trimStart: rounded, trimEnd });
        if (onSeek) onSeek(rounded);
      } else if (isDraggingRight) {
        const newEnd = Math.min(clipEnd, Math.max(trimStart + 0.2, targetTime));
        const rounded = Number(newEnd.toFixed(2));
        onTrimChange({ trimStart, trimEnd: rounded });
        if (onSeek) onSeek(rounded);
      }
    };

    const handleMouseUp = () => {
      setIsDraggingLeft(false);
      setIsDraggingRight(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingLeft, isDraggingRight, clipStart, clipEnd, clipDuration, trimStart, trimEnd, onTrimChange, onSeek]);

  const handleTrackClick = (e) => {
    if (isDraggingLeft || isDraggingRight) return;
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = clipStart + ratio * clipDuration;
    const clampedTarget = Math.max(trimStart, Math.min(trimEnd, target));
    if (onSeek) onSeek(Number(clampedTarget.toFixed(2)));
  };

  const selectedLength = Math.max(0, trimEnd - trimStart).toFixed(2);

  return (
    <div className="clip-editor-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: '700', color: '#38bdf8' }}>
            {label || `Clip #${clipNumber}`}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: '700',
              color: '#38bdf8',
              background: 'rgba(56, 189, 248, 0.15)',
              padding: '3px 10px',
              borderRadius: '6px',
            }}
          >
            {selectedLength}s
          </span>

          {isRemovable && onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="merged-part-remove"
              title="Remove this clip from merge"
              style={{
                background: 'rgba(248, 81, 73, 0.15)',
                padding: '3px 8px',
                borderRadius: '6px',
                color: '#f85149',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: '600',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <Trash2 size={12} />
              <span>Remove</span>
            </button>
          )}
        </div>
      </div>

      {/* DUAL-HANDLE TRIMMER TRACK */}
      <div ref={trackRef} className="trimmer-track-wrap" onClick={handleTrackClick}>
        {/* Left Dimmed Out Portion */}
        <div className="trimmer-dimmed-left" style={{ left: 0, width: `${startPercent}%` }} />

        {/* Active Highlighted Trim Range */}
        <div
          className="trimmer-active-span"
          style={{
            left: `${startPercent}%`,
            width: `${Math.max(0, endPercent - startPercent)}%`,
          }}
        />

        {/* Right Dimmed Out Portion */}
        <div className="trimmer-dimmed-right" style={{ left: `${endPercent}%`, right: 0 }} />

        {/* Current Playhead Line */}
        {currentTime >= clipStart && currentTime <= clipEnd && (
          <div className="trimmer-playhead" style={{ left: `${playheadPercent}%` }} />
        )}

        {/* Left Handle (Drag to adjust Start) */}
        <div
          className={`trimmer-handle trimmer-handle-left ${isDraggingLeft ? 'handle-dragging' : ''}`}
          style={{ left: `${startPercent}%` }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setIsDraggingLeft(true);
          }}
          title="Drag left slider to trim start"
        >
          <div className="trimmer-handle-grip" />
        </div>

        {/* Right Handle (Drag to adjust End) */}
        <div
          className={`trimmer-handle trimmer-handle-right ${isDraggingRight ? 'handle-dragging' : ''}`}
          style={{ left: `${endPercent}%` }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setIsDraggingRight(true);
          }}
          title="Drag right slider to trim end"
        >
          <div className="trimmer-handle-grip" />
        </div>
      </div>
    </div>
  );
}

export function ClipodaVideoClipper({
  project,
  lines,
  activeLineIndex,
  segmentDuration = 5,
  onChangeSegmentDuration,
  onSelectLine,
  onUpdateLines,
  onBindClipToLine,
  onResetProject,
  onSaveProject,
  onExportVideoClips,
  isExporting,
  exportProgress,
  onStartAutoMatch,
  isMatching = false,
  matchProgress = null,
  onUndo,
  canUndo = false,
}) {
  const safeLines = Array.isArray(lines) && lines.length > 0 ? lines : [];
  const currentLine = safeLines[activeLineIndex] || safeLines[0] || {
    id: 'line_0',
    index: 0,
    startTimeMs: 0,
    endTimeMs: (segmentDuration || 5) * 1000,
    text: 'Line 1 Dialogue',
    boundClip: null,
  };

  // Guarantee line number is NEVER NaN
  const displayLineIndex =
    typeof currentLine?.index === 'number' && !isNaN(currentLine.index)
      ? currentLine.index
      : activeLineIndex;
  const displayLineNum = displayLineIndex + 1;

  const currentLineText =
    currentLine?.text && currentLine.text.trim()
      ? currentLine.text.trim()
      : `Line ${displayLineNum} Dialogue`;

  const videoRef = useRef(null);
  const previewTimerRef = useRef(null);
  const activePreviewPartRef = useRef(null);
  const toastTimerRef = useRef(null);
  const spacePressedRef = useRef(false);
  const spaceNavigatedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(project?.videoDuration || 0);

  // Keep duration synchronized if project duration updates or loads
  useEffect(() => {
    if (project?.videoDuration && project.videoDuration > 0) {
      setDuration((prev) => (prev > 0 ? prev : project.videoDuration));
    }
  }, [project?.videoDuration]);

  const [isLoopingClip, setIsLoopingClip] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showMergePickerModal, setShowMergePickerModal] = useState(false);

  // Fancy Grid Selectors State (replaces boring dropdowns with visual grids)
  const [showClipGridModal, setShowClipGridModal] = useState(false);
  const [clipGridSearch, setClipGridSearch] = useState('');
  const [showLineGridModal, setShowLineGridModal] = useState(false);
  const [lineGridSearch, setLineGridSearch] = useState('');
  const [lineGridFilter, setLineGridFilter] = useState('all'); // 'all' | 'locked' | 'unbound'

  // Active clip index being viewed in the deck
  const [activeClipIndex, setActiveClipIndex] = useState(0);

  // Primary clip trim points (strictly clamped to chosen segment duration)
  const [primaryTrimStart, setPrimaryTrimStart] = useState(0);
  const [primaryTrimEnd, setPrimaryTrimEnd] = useState(segmentDuration || 5);

  // Additional merged clips for this line:
  // Array of { id, clipIndex, clipNumber, clipStart, clipEnd, trimStart, trimEnd }
  const [mergedClips, setMergedClips] = useState([]);

  // Video Export Options (Mute audio, Horizontal Flip/Mirror)
  const [exportMuteAudio, setExportMuteAudio] = useState(false);
  const [exportFlipHorizontal, setExportFlipHorizontal] = useState(false);

  // On-demand Smart Clip Preview state (for 10-bit HEVC / MKV files)
  const [clipPreviewUrl, setClipPreviewUrl] = useState('');
  const [isLoadingClipPreview, setIsLoadingClipPreview] = useState(false);

  const isClipPreviewMode = useMemo(() => {
    const vf = project?.videoFile;
    if (!vf) return false;
    const p = (vf.originalPath || vf.path || vf.filePath || '').toLowerCase();
    return !!(
      vf.needsClipPreview ||
      vf.isHevcOr10Bit ||
      p.endsWith('.mkv') ||
      p.includes('10bit') ||
      p.includes('hevc') ||
      p.includes('x265')
    );
  }, [project?.videoFile]);

  // Script / Dialogue Import Modal State
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [scriptInputText, setScriptInputText] = useState('');
  const scriptFileInputRef = useRef(null);
  const seekCancelRef = useRef(null);

  // Visual confirmation toast state
  const [toast, setToast] = useState(null);

  const showConfirmationToast = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2000);
  }, []);

  // Format seconds to MM:SS.m
  const formatSec = (secs) => {
    if (isNaN(secs) || secs < 0) return '00:00.0';
    const totalSecs = Math.floor(secs);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    const frac = Math.floor((secs - totalSecs) * 10);
    const pad = (n) => n.toString().padStart(2, '0');
    return `${pad(m)}:${pad(s)}.${frac}`;
  };

  // Video source URL with clean URI encoding for spaces and special characters
  const videoSourceUrl = useMemo(() => {
    if (isClipPreviewMode && clipPreviewUrl) {
      if (clipPreviewUrl.startsWith('http://') || clipPreviewUrl.startsWith('https://')) {
        return clipPreviewUrl;
      }
      if (clipPreviewUrl.startsWith('file://')) {
        try {
          return encodeURI(decodeURI(clipPreviewUrl));
        } catch {
          return clipPreviewUrl;
        }
      }
      const normalized = clipPreviewUrl.replace(/\\/g, '/');
      const prefix = normalized.startsWith('/') ? 'file://' : 'file:///';
      return encodeURI(`${prefix}${normalized}`);
    }

    const raw = project?.videoFile?.fileUrl || project?.videoFile?.path || project?.videoFile?.filePath;
    if (raw && typeof raw === 'string') {
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        return raw;
      }
      if (raw.startsWith('file://')) {
        try {
          return encodeURI(decodeURI(raw));
        } catch {
          return raw;
        }
      }
      const normalized = raw.replace(/\\/g, '/');
      const prefix = normalized.startsWith('/') ? 'file://' : 'file:///';
      return encodeURI(`${prefix}${normalized}`);
    }
    if (project?.videoFile && typeof project.videoFile.slice === 'function') {
      return URL.createObjectURL(project.videoFile);
    }
    return '';
  }, [isClipPreviewMode, clipPreviewUrl, project?.videoFile]);

  // Subtitle dialogue audio window (in seconds)
  const subStartSec = useMemo(() => {
    if (!currentLine) return 0;
    return Math.max(0, (currentLine.startTimeMs || 0) / 1000);
  }, [currentLine]);

  // Generate All Equal Movie Clips
  const movieSlices = useMemo(() => {
    if (!duration || duration <= 0) return [];
    const segDur = Math.max(1, segmentDuration || 5);
    const count = Math.ceil(duration / segDur);
    const slices = [];
    for (let i = 0; i < count; i++) {
      const start = i * segDur;
      const end = Math.min(duration, (i + 1) * segDur);
      slices.push({
        index: i,
        clipNumber: i + 1,
        startSec: Number(start.toFixed(2)),
        endSec: Number(end.toFixed(2)),
        durationSec: Number((end - start).toFixed(2)),
        formattedStart: formatSec(start),
        formattedEnd: formatSec(end),
      });
    }
    return slices;
  }, [duration, segmentDuration]);

  // Active clip object
  const activeClip = movieSlices[activeClipIndex] || movieSlices[0] || {
    index: 0,
    clipNumber: 1,
    startSec: 0,
    endSec: segmentDuration || 5,
    durationSec: segmentDuration || 5,
    formattedStart: '00:00.0',
    formattedEnd: formatSec(segmentDuration || 5),
  };

  // On-demand Smart Clip Preview Effect (loads 5s HD preview for HEVC/MKVs in ~2s)
  useEffect(() => {
    if (!isClipPreviewMode || !project?.videoFile) return;

    let isMounted = true;
    const rawPath = project.videoFile.originalPath || project.videoFile.path || project.videoFile.filePath;
    if (!rawPath) return;

    setIsLoadingClipPreview(true);
    const startSec = activeClip.startSec || 0;
    const durSec = activeClip.durationSec || (segmentDuration || 5);

    if (window.electronAPI?.getClipPreview) {
      window.electronAPI
        .getClipPreview(rawPath, startSec, durSec, false)
        .then((res) => {
          if (!isMounted) return;
          setIsLoadingClipPreview(false);
          if (res && res.success && (res.fileUrl || res.path)) {
            const url = res.fileUrl || `file://${res.path}`;
            setClipPreviewUrl(url);

            // Sequential background pre-fetch only after current clip is ready
            const nextIdx = activeClipIndex + 1;
            if (movieSlices[nextIdx]) {
              const nextSlice = movieSlices[nextIdx];
              window.electronAPI
                .getClipPreview(rawPath, nextSlice.startSec, nextSlice.durationSec, true)
                .catch(() => {});
            }
          }
        })
        .catch((err) => {
          if (isMounted) setIsLoadingClipPreview(false);
          console.warn('Clip preview fetch note:', err);
        });
    } else {
      setIsLoadingClipPreview(false);
    }

    return () => {
      isMounted = false;
    };
  }, [
    isClipPreviewMode,
    activeClip.startSec,
    activeClip.durationSec,
    activeClipIndex,
    project?.videoFile,
    segmentDuration,
    movieSlices,
  ]);

  // Filtered lines for the Line Grid Modal
  const filteredLines = useMemo(() => {
    return safeLines
      .map((line, origIdx) => ({ line, origIdx }))
      .filter(({ line, origIdx }) => {
        const lNum = (typeof line.index === 'number' && !isNaN(line.index) ? line.index : origIdx) + 1;
        const textVal = (line.text && line.text.trim()) ? line.text.trim() : `Line ${lNum} Dialogue`;
        // Search filter
        if (lineGridSearch.trim()) {
          const q = lineGridSearch.trim().toLowerCase();
          const matchNum = lNum.toString().includes(q) || `line ${lNum}`.includes(q);
          const matchText = textVal.toLowerCase().includes(q);
          if (!matchNum && !matchText) return false;
        }
        // Category filter
        if (lineGridFilter === 'locked') return !!line.boundClip;
        if (lineGridFilter === 'unbound') return !line.boundClip;
        return true;
      });
  }, [safeLines, lineGridSearch, lineGridFilter]);

  // Filtered slices for the Clip Grid Modal
  const filteredMovieSlices = useMemo(() => {
    if (!clipGridSearch.trim()) return movieSlices;
    const q = clipGridSearch.trim().toLowerCase();
    return movieSlices.filter((s) => {
      return (
        s.clipNumber.toString().includes(q) ||
        `clip #${s.clipNumber}`.toLowerCase().includes(q) ||
        s.startSec.toString().includes(q) ||
        s.endSec.toString().includes(q)
      );
    });
  }, [movieSlices, clipGridSearch]);

  const prevActiveLineIndexRef = useRef(-1);
  const hasInitializedRef = useRef(false);

  // Sync state when activeLineIndex changes or currentLine changes
  useEffect(() => {
    if (!currentLine) return;

    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    activePreviewPartRef.current = null;
    setIsPreviewing(false);

    const isLineSwitch = prevActiveLineIndexRef.current !== activeLineIndex;
    prevActiveLineIndexRef.current = activeLineIndex;

    const isFirstInit = !hasInitializedRef.current;
    if (isFirstInit && (movieSlices.length > 0 || duration > 0)) {
      hasInitializedRef.current = true;
    }

    if (isLineSwitch && videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
      setIsPreviewing(false);
    }

    // If staying on the same line and it was unlocked, PRESERVE current clips on screen!
    if (!isLineSwitch && !isFirstInit && !currentLine.boundClip) {
      return;
    }

    if (currentLine.boundClip) {
      const segs = currentLine.boundClip.segments;
      if (Array.isArray(segs) && segs.length > 0) {
        const first = segs[0];
        const clipIdx = Math.max(0, Math.floor(first.startSec / (segmentDuration || 5)));
        setActiveClipIndex(clipIdx);
        setPrimaryTrimStart(first.startSec);
        setPrimaryTrimEnd(first.endSec);

        // Additional merged clips
        const extra = segs.slice(1).map((s, idx) => ({
          id: `merged_${idx}_${Date.now()}`,
          clipIndex: s.clipNumber ? s.clipNumber - 1 : Math.floor(s.startSec / (segmentDuration || 5)),
          clipNumber: s.clipNumber || Math.floor(s.startSec / (segmentDuration || 5)) + 1,
          clipStart: Math.floor(s.startSec / (segmentDuration || 5)) * (segmentDuration || 5),
          clipEnd: (Math.floor(s.startSec / (segmentDuration || 5)) + 1) * (segmentDuration || 5),
          trimStart: s.startSec,
          trimEnd: s.endSec,
        }));
        setMergedClips(extra);

        if (videoRef.current) {
          if (!isClipPreviewMode) {
            videoRef.current.currentTime = first.startSec;
          }
        }
        setCurrentTime(first.startSec);
      } else {
        const s = currentLine.boundClip.startSec;
        const e = currentLine.boundClip.endSec;
        const clipIdx = Math.max(0, Math.floor(s / (segmentDuration || 5)));
        setActiveClipIndex(clipIdx);
        setPrimaryTrimStart(s);
        setPrimaryTrimEnd(e);
        setMergedClips([]);
        if (videoRef.current) {
          if (!isClipPreviewMode) {
            videoRef.current.currentTime = s;
          }
        }
        setCurrentTime(s);
      }
    } else {
      // Determine default clip for this unbound line:
      // Follow the user's sequential workflow: pick (previous line's highest clip index + 1)
      let suggestedClipIdx = -1;
      for (let pIdx = activeLineIndex - 1; pIdx >= 0; pIdx--) {
        const pLine = lines[pIdx];
        if (pLine && pLine.boundClip) {
          if (Array.isArray(pLine.boundClip.segments) && pLine.boundClip.segments.length > 0) {
            const maxSegClipIdx = Math.max(
              ...pLine.boundClip.segments.map((s) => {
                if (s.clipNumber != null) return s.clipNumber - 1;
                return Math.floor(s.startSec / (segmentDuration || 5));
              })
            );
            suggestedClipIdx = maxSegClipIdx + 1;
          } else {
            const pStart = pLine.boundClip.startSec || 0;
            suggestedClipIdx = Math.floor(pStart / (segmentDuration || 5)) + 1;
          }
          break;
        }
      }

      if (suggestedClipIdx < 0) {
        // If no prior line is locked yet, fallback to subtitle dialogue start (or clip 0)
        suggestedClipIdx = Math.max(0, Math.floor(subStartSec / (segmentDuration || 5)));
      }

      const maxAvailable = Math.max(0, (movieSlices.length || 1) - 1);
      const targetClipIdx = Math.min(suggestedClipIdx, maxAvailable);

      setActiveClipIndex(targetClipIdx);
      const start = targetClipIdx * (segmentDuration || 5);
      const end = start + (segmentDuration || 5);
      setPrimaryTrimStart(start);
      setPrimaryTrimEnd(end);
      setMergedClips([]);
      if (videoRef.current) {
        if (!isClipPreviewMode) {
          videoRef.current.currentTime = start;
        }
      }
      setCurrentTime(start);
    }
  }, [activeLineIndex, currentLine?.id, subStartSec, segmentDuration, lines, movieSlices.length, isClipPreviewMode]);

  // Reliable frame seek & play helper without premature timeouts or stutter
  const seekAndPlay = useCallback((targetTime, onPlaybackStarted) => {
    if (!videoRef.current) return;
    const vid = videoRef.current;

    // Clean up any ongoing pending seek listeners
    if (seekCancelRef.current) {
      seekCancelRef.current();
      seekCancelRef.current = null;
    }

    const doPlay = () => {
      vid.muted = exportMuteAudio;
      const playPromise = vid.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
            if (onPlaybackStarted) onPlaybackStarted();
          })
          .catch((err) => {
            console.warn('Playback interrupted:', err);
          });
      }
    };

    const localTarget = isClipPreviewMode
      ? Math.max(0, Math.min(activeClip.durationSec || 5, targetTime - activeClip.startSec))
      : targetTime;

    // If playhead is already at target time and not seeking, play immediately!
    if (Math.abs(vid.currentTime - localTarget) < 0.04 && !vid.seeking) {
      doPlay();
      return;
    }

    let finished = false;
    let fallbackTimer = null;

    const cleanup = () => {
      finished = true;
      vid.removeEventListener('seeked', onSeeked);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (seekCancelRef.current === cleanup) {
        seekCancelRef.current = null;
      }
    };

    const onSeeked = () => {
      if (finished) return;
      cleanup();
      const globalNow = isClipPreviewMode ? activeClip.startSec + vid.currentTime : vid.currentTime;
      setCurrentTime(globalNow);
      doPlay();
    };

    seekCancelRef.current = cleanup;
    vid.addEventListener('seeked', onSeeked, { once: true });

    // Safe 3500ms safety timeout only if browser drops seeked event
    fallbackTimer = setTimeout(() => {
      if (finished) return;
      cleanup();
      doPlay();
    }, 3500);

    vid.currentTime = localTarget;
    setCurrentTime(targetTime);
  }, [exportMuteAudio, isClipPreviewMode, activeClip.startSec, activeClip.durationSec]);

  // When activeClip changes (via navigation or selector), snap primary trim points
  const handleSelectClipIndex = useCallback((newIdx) => {
    if (newIdx < 0 || newIdx >= (movieSlices.length || 1)) return;
    setActiveClipIndex(newIdx);
    const slice = movieSlices[newIdx];
    if (slice) {
      setPrimaryTrimStart(slice.startSec);
      setPrimaryTrimEnd(slice.endSec);
      setCurrentTime(slice.startSec);
      if (videoRef.current) {
        videoRef.current.pause();
        if (!isClipPreviewMode && Math.abs(videoRef.current.currentTime - slice.startSec) > 0.04) {
          videoRef.current.currentTime = slice.startSec;
        }
      }
      setIsPlaying(false);
      setIsPreviewing(false);
      if (previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      activePreviewPartRef.current = null;
      showConfirmationToast(`Switched to Clip #${slice.clipNumber} (${slice.durationSec}s)`, 'info');
    }
  }, [movieSlices, showConfirmationToast, isClipPreviewMode]);

  // Track playback time and enforce strict clip boundaries
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    // Ignore intermediate timeupdates while decoder is seeking
    if (videoRef.current.seeking) return;

    if (isClipPreviewMode) {
      const localT = videoRef.current.currentTime;
      const globalT = activeClip.startSec + localT;
      setCurrentTime(globalT);

      const localTrimEnd = Math.max(0, primaryTrimEnd - activeClip.startSec);
      const localTrimStart = Math.max(0, primaryTrimStart - activeClip.startSec);

      if (localT >= localTrimEnd) {
        if (isLoopingClip) {
          seekAndPlay(primaryTrimStart);
        } else {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      }
      return;
    }

    const t = videoRef.current.currentTime;
    setCurrentTime(t);

    // If currently previewing (single clip or multi-merged):
    if (isPreviewing && activePreviewPartRef.current) {
      if (t >= activePreviewPartRef.current.endSec) {
        activePreviewPartRef.current.advance();
      }
      return;
    }

    // Normal Playback Mode: STRICT boundary clamp (never overflow past selected duration!)
    if (t >= primaryTrimEnd) {
      if (isLoopingClip) {
        seekAndPlay(primaryTrimStart);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      // If project has videoDuration already, never let a 5s clip preview overwrite it!
      if (!project?.videoDuration || project.videoDuration <= 0) {
        const dur = videoRef.current.duration;
        if (typeof dur === 'number' && !isNaN(dur) && isFinite(dur) && dur > 0) {
          setDuration(dur);
        }
      }
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying || isPreviewing) {
      videoRef.current.pause();
      setIsPlaying(false);
      setIsPreviewing(false);
      if (previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      activePreviewPartRef.current = null;
    } else {
      const vid = videoRef.current;
      const effectiveCurrent = isClipPreviewMode ? currentTime : vid.currentTime;
      if (
        effectiveCurrent >= primaryTrimEnd - 0.05 ||
        effectiveCurrent < primaryTrimStart - 0.05
      ) {
        seekAndPlay(primaryTrimStart);
      } else {
        seekAndPlay(effectiveCurrent);
      }
    }
  };

  // Preview trimmed clip (strictly handles single cut or multiple merged parts sequentially)
  const handlePreviewClip = () => {
    if (!videoRef.current) return;

    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    activePreviewPartRef.current = null;

    const segmentsToPlay = [
      { startSec: primaryTrimStart, endSec: primaryTrimEnd },
      ...mergedClips.map((c) => ({ startSec: c.trimStart, endSec: c.trimEnd })),
    ].filter((s) => s.endSec > s.startSec);

    if (segmentsToPlay.length === 0) return;

    let currentPartIdx = 0;

    const stopPreview = () => {
      if (previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      activePreviewPartRef.current = null;
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = segmentsToPlay[0].startSec;
        setCurrentTime(segmentsToPlay[0].startSec);
      }
      setIsPlaying(false);
      setIsPreviewing(false);
    };

    const advanceToNextPart = () => {
      currentPartIdx++;
      if (currentPartIdx >= segmentsToPlay.length) {
        stopPreview();
      } else {
        playCurrentPart();
      }
    };

    const playCurrentPart = () => {
      if (currentPartIdx >= segmentsToPlay.length) {
        stopPreview();
        return;
      }

      const activePart = segmentsToPlay[currentPartIdx];
      activePreviewPartRef.current = {
        ...activePart,
        advance: advanceToNextPart,
      };

      if (previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }

      // Seek precisely to activePart.startSec and start playback only after frame is decoded!
      seekAndPlay(activePart.startSec, () => {
        setIsPreviewing(true);
      });
    };

    const totalDur = segmentsToPlay.reduce((acc, p) => acc + (p.endSec - p.startSec), 0).toFixed(1);
    showConfirmationToast(
      `Previewing ${segmentsToPlay.length > 1 ? `${segmentsToPlay.length} Merged Clips` : 'Clip'} (${totalDur}s)`,
      'preview'
    );
    playCurrentPart();
  };

  // Add another clip to merge
  const handleAddMergedClip = (slice) => {
    const newMerged = {
      id: `merged_${Date.now()}_${slice.index}`,
      clipIndex: slice.index,
      clipNumber: slice.clipNumber,
      clipStart: slice.startSec,
      clipEnd: slice.endSec,
      trimStart: slice.startSec,
      trimEnd: slice.endSec,
    };
    setMergedClips((prev) => [...prev, newMerged]);
    setShowMergePickerModal(false);
    showConfirmationToast(`+ Added Clip #${slice.clipNumber} to Merge`, 'lock');
  };

  const handleRemoveMergedClip = (idToRemove) => {
    setMergedClips((prev) => prev.filter((c) => c.id !== idToRemove));
    showConfirmationToast('Removed clip from merge', 'info');
  };

  const handleUpdateMergedTrim = (id, newTrim) => {
    setMergedClips((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, trimStart: newTrim.trimStart, trimEnd: newTrim.trimEnd } : c
      )
    );
  };

  // Apply imported or pasted script text
  const handleApplyScript = (textToApply) => {
    const raw = (textToApply || scriptInputText || '').trim();
    if (!raw) {
      alert('Please enter or select a script first.');
      return;
    }

    let parsed = [];
    // Check if format is SRT or WebVTT (has timestamps like 00:00:01,000 --> 00:00:04,000)
    if (raw.includes('-->')) {
      const srtList = SubtitleParser.parse(raw);
      if (srtList && srtList.length > 0) {
        parsed = srtList.map((item, idx) => ({
          id: `line_${idx}`,
          index: idx,
          startTimeMs: item.startMs ?? (item.startTimeMs || 0),
          endTimeMs: item.endMs ?? (item.endTimeMs || (item.startMs || 0) + 2500),
          formattedStart: SubtitleParser.formatMs(item.startMs ?? (item.startTimeMs || 0)),
          formattedEnd: SubtitleParser.formatMs(item.endMs ?? (item.endTimeMs || (item.startMs || 0) + 2500)),
          text: (item.text && item.text.trim()) ? item.text.trim() : `Line ${idx + 1} Dialogue`,
          boundClip: null,
        }));
      }
    }

    // If plain text (not SRT, e.g. text script)
    if (parsed.length === 0) {
      const rawLines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
      if (rawLines.length === 0) {
        alert('No valid text lines found in input.');
        return;
      }
      const segDur = segmentDuration || 5;
      parsed = rawLines.map((txt, idx) => {
        const sMs = idx * segDur * 1000;
        const eMs = (idx + 1) * segDur * 1000;
        return {
          id: `line_${idx}`,
          index: idx,
          startTimeMs: sMs,
          endTimeMs: eMs,
          formattedStart: SubtitleParser.formatMs(sMs),
          formattedEnd: SubtitleParser.formatMs(eMs),
          text: txt,
          boundClip: null,
        };
      });
    }

    if (onUpdateLines) {
      onUpdateLines(parsed);
      setShowScriptModal(false);
      setScriptInputText('');
      showConfirmationToast(`✓ Loaded ${parsed.length} script dialogue lines!`, 'lock');
    }
  };

  const handleScriptFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        setScriptInputText(content);
        handleApplyScript(content);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Clear / remove all clips for active line (explicit user action)
  const handleClearCurrentLineClips = () => {
    onBindClipToLine(activeLineIndex, null);
    setMergedClips([]);
    if (activeClip) {
      setPrimaryTrimStart(activeClip.startSec);
      setPrimaryTrimEnd(activeClip.endSec);
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = activeClip.startSec;
      }
      setIsPlaying(false);
      setIsPreviewing(false);
      if (previewTimerRef.current) {
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      activePreviewPartRef.current = null;
    }
    showConfirmationToast(`✕ Removed clips for Line ${displayLineNum}`, 'unlock');
  };

  // Lock / Unlock Video Clip to Active Line using SAME BUTTON
  const isCurrentLineLocked = Boolean(currentLine?.boundClip);

  const handleToggleLockClip = () => {
    if (!currentLine) return;

    if (isCurrentLineLocked) {
      // UNLOCK: Mark line as unlocked, but KEEP the clips/sliders intact on screen!
      onBindClipToLine(activeLineIndex, null);
      showConfirmationToast(`Line ${displayLineNum} Unlocked (Clips retained for editing)`, 'unlock');
    } else {
      // LOCK (Supports single sub-trimmed clip or multi-merged clips)
      const allParts = [
        {
          clipNumber: activeClip.clipNumber,
          startSec: Number(primaryTrimStart.toFixed(2)),
          endSec: Number(primaryTrimEnd.toFixed(2)),
          formattedStart: formatSec(primaryTrimStart),
          formattedEnd: formatSec(primaryTrimEnd),
          durationSec: Number((primaryTrimEnd - primaryTrimStart).toFixed(2)),
        },
        ...mergedClips.map((c) => ({
          clipNumber: c.clipNumber,
          startSec: Number(c.trimStart.toFixed(2)),
          endSec: Number(c.trimEnd.toFixed(2)),
          formattedStart: formatSec(c.trimStart),
          formattedEnd: formatSec(c.trimEnd),
          durationSec: Number((c.trimEnd - c.trimStart).toFixed(2)),
        })),
      ];

      const totalDur = allParts.reduce((acc, s) => acc + (s.endSec - s.startSec), 0);

      const boundClip = {
        startSec: allParts[0].startSec,
        endSec: allParts[0].endSec,
        formattedStart: allParts[0].formattedStart,
        formattedEnd: allParts[0].formattedEnd,
        durationSec: Number(totalDur.toFixed(2)),
        segments: allParts,
      };

      onBindClipToLine(activeLineIndex, boundClip);
      showConfirmationToast(
        `✓ Line ${displayLineNum} Locked (${boundClip.durationSec}s${allParts.length > 1 ? ` - ${allParts.length} clips merged` : ''})`,
        'lock'
      );

      // Auto-advance to next line for rapid clipping workflow
      if (activeLineIndex < safeLines.length - 1) {
        setTimeout(() => {
          onSelectLine(activeLineIndex + 1);
        }, 180);
      }
    }
  };

  // Keyboard Shortcuts:
  // - Space + Navigation (→ or ↓): Next Line
  // - Space + Navigation (← or ↑): Previous Line
  // - Space alone: Toggle Play/Pause
  // - ← / →: Switch Movie Clip
  // - U: Unlock / Clear Clip from current line
  // - L: Lock Clip to Line
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        return;
      }

      // Track Space key down
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        spacePressedRef.current = true;
        return;
      }

      const isSpace = spacePressedRef.current;
      const isCtrl = e.ctrlKey || e.metaKey;

      // Space + Navigation: Next Line (Space + ArrowRight or Space + ArrowDown)
      if ((isSpace || isCtrl) && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) {
        e.preventDefault();
        spaceNavigatedRef.current = true;
        if (activeLineIndex < safeLines.length - 1) {
          onSelectLine(activeLineIndex + 1);
          showConfirmationToast(`Next Line (${activeLineIndex + 2}/${safeLines.length})`, 'nav');
        }
        return;
      }

      // Space + Navigation: Previous Line (Space + ArrowLeft or Space + ArrowUp)
      if ((isSpace || isCtrl) && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) {
        e.preventDefault();
        spaceNavigatedRef.current = true;
        if (activeLineIndex > 0) {
          onSelectLine(activeLineIndex - 1);
          showConfirmationToast(`Previous Line (${activeLineIndex}/${safeLines.length})`, 'nav');
        }
        return;
      }

      // Arrow keys alone (without Space): Switch Chopped Clip
      if (!isSpace && !isCtrl && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSelectClipIndex(activeClipIndex - 1);
        return;
      }

      if (!isSpace && !isCtrl && e.key === 'ArrowRight') {
        e.preventDefault();
        handleSelectClipIndex(activeClipIndex + 1);
        return;
      }

      // U key: Unlock currently locked line
      if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        if (isCurrentLineLocked || mergedClips.length > 0) {
          handleClearCurrentLineClips();
        } else {
          showConfirmationToast(`Line ${displayLineNum} is already unlocked`, 'info');
        }
        return;
      }

      // L key: Toggle lock
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleToggleLockClip();
        return;
      }
    };

    const handleKeyUp = (e) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        // If Space was tapped without navigation, toggle play/pause!
        if (!spaceNavigatedRef.current) {
          togglePlay();
        }
        spacePressedRef.current = false;
        spaceNavigatedRef.current = false;
      }
    };

    const handleWindowBlur = () => {
      spacePressedRef.current = false;
      spaceNavigatedRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    activeLineIndex,
    safeLines.length,
    activeClipIndex,
    handleSelectClipIndex,
    isPlaying,
    isCurrentLineLocked,
    displayLineNum,
    showConfirmationToast,
    onSelectLine,
    handleToggleLockClip,
    handleClearCurrentLineClips,
    togglePlay,
  ]);

  const boundCount = safeLines.filter((l) => !!l.boundClip).length;
  const primaryDuration = Math.max(0, primaryTrimEnd - primaryTrimStart).toFixed(2);
  const totalMergedDuration = (
    Number(primaryDuration) +
    mergedClips.reduce((acc, c) => acc + Math.max(0, c.trimEnd - c.trimStart), 0)
  ).toFixed(2);

  return (
    <div className="viewer-container" style={{ width: '100%', marginBottom: '20px' }}>
      {/* Visual Confirmation Toast Banner */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '72px',
            right: '24px',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '10px',
            background:
              toast.type === 'start'
                ? 'rgba(6, 182, 212, 0.95)'
                : toast.type === 'end'
                ? 'rgba(244, 63, 94, 0.95)'
                : toast.type === 'lock'
                ? 'rgba(16, 185, 129, 0.95)'
                : toast.type === 'unlock'
                ? 'rgba(239, 68, 68, 0.95)'
                : toast.type === 'preview'
                ? 'rgba(168, 85, 247, 0.95)'
                : 'rgba(30, 41, 59, 0.95)',
            color: '#ffffff',
            boxShadow: '0 8px 30px rgba(0, 0, 0, 0.5)',
            fontSize: '13px',
            fontWeight: '700',
            letterSpacing: '0.3px',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            animation: 'fadeIn 0.2s ease-out',
          }}
        >
          {toast.type === 'lock' && <CheckCircle2 size={16} />}
          {toast.type === 'unlock' && <Trash2 size={16} />}
          {toast.type === 'preview' && <Play size={16} />}
          {toast.type === 'start' && <Clock size={16} />}
          {toast.type === 'end' && <Clock size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* TOP BAR: Left Upper Corner Back Button + Project Info */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
          padding: '2px 0',
        }}
      >
        <button
          type="button"
          onClick={onResetProject}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            borderRadius: '9px',
            background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.95))',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            color: '#f8fafc',
            fontSize: '13.5px',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.8)';
            e.currentTarget.style.background = 'rgba(30, 41, 59, 1)';
            e.currentTarget.style.transform = 'translateX(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.35)';
            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.95))';
            e.currentTarget.style.transform = 'none';
          }}
          title="Back to Home / Select another video"
        >
          <ArrowLeft size={16} color="#38bdf8" />
          <span>Back to Home</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              fontSize: '12px',
              color: 'rgba(255, 255, 255, 0.6)',
              background: 'rgba(15, 23, 42, 0.7)',
              padding: '6px 14px',
              borderRadius: '7px',
              border: '1px solid rgba(255, 255, 255, 0.1)',
            }}
          >
            🎬 {project?.videoName || 'Movie Project'}
          </span>
        </div>
      </div>

      {/* 2-COLUMN SPLIT LAYOUT (Left: Large Video Canvas + Menus, Right: Script Line + Trimmer + Merge + Lock) */}
      <div
        className="clipper-main-split"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)',
          gap: '20px',
          alignItems: 'start',
          width: '100%',
        }}
      >
        {/* LEFT COLUMN: Large Video Canvas + Controls & Menus below it */}
        <div
          className="clipper-left-col"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* 1. Large Video Canvas Container */}
          <div
            className="canvas-container"
            style={{
              position: 'relative',
              background: '#05070a',
              borderRadius: '14px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
            }}
          >
            {/* Main Video Element - Large & Prominent */}
            <div
              style={{
                position: 'relative',
                width: '100%',
                minHeight: '380px',
                maxHeight: '600px',
                aspectRatio: '16/9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                background: '#000000',
              }}
              onClick={togglePlay}
            >
              <video
                ref={videoRef}
                src={videoSourceUrl}
                preload="auto"
                muted={exportMuteAudio}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  transform: exportFlipHorizontal ? 'scaleX(-1)' : 'none',
                  transition: 'transform 0.25s ease',
                }}
                playsInline
              />

              {/* Active Export Effect Indicators on Player */}
              {(exportFlipHorizontal || exportMuteAudio) && (
                <div
                  style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    display: 'flex',
                    gap: '6px',
                    zIndex: 10,
                  }}
                >
                  {exportFlipHorizontal && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        color: '#38bdf8',
                        background: 'rgba(0, 0, 0, 0.75)',
                        border: '1px solid rgba(56, 189, 248, 0.6)',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <FlipHorizontal size={12} /> Mirrored
                    </span>
                  )}
                  {exportMuteAudio && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        color: '#f87171',
                        background: 'rgba(0, 0, 0, 0.75)',
                        border: '1px solid rgba(239, 68, 68, 0.6)',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <VolumeX size={12} /> Muted
                    </span>
                  )}
                </div>
              )}

              {/* On-demand Smart Clip Loader Overlay */}
              {isLoadingClipPreview ? (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(2, 6, 23, 0.85)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    zIndex: 20,
                  }}
                >
                  <Loader2 size={36} className="spin" color="#38bdf8" />
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#e0f2fe' }}>
                    Loading Clip #{activeClip.clipNumber} Preview...
                  </span>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Generating 5s slice from 10-bit MKV
                  </span>
                </div>
              ) : (
                !isPlaying && (
                  <div
                    style={{
                      position: 'absolute',
                      width: '62px',
                      height: '62px',
                      borderRadius: '50%',
                      background: 'rgba(0, 0, 0, 0.65)',
                      border: '2px solid rgba(255, 255, 255, 0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      boxShadow: '0 4px 20px rgba(0, 0, 0, 0.5)',
                    }}
                  >
                    <Play size={28} style={{ marginLeft: '4px' }} />
                  </div>
                )
              )}

              {/* Current Time Badge */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  left: '12px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  background: 'rgba(0, 0, 0, 0.8)',
                  color: '#f0f6fc',
                  fontSize: '12px',
                  fontWeight: '600',
                  fontFamily: 'monospace',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                }}
              >
                {formatSec(currentTime)}
              </div>
            </div>
          </div>

          {/* UNIFIED CONTROLS & EXPORT PANEL (Under Canvas) */}
          <div
            style={{
              background: '#0d1117',
              border: '1px solid #21262d',
              borderRadius: '12px',
              padding: '12px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {/* Row 1: Movie Clip Switcher & Matched Counter */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              {/* Clip Navigator & Visual Grid Modal Trigger */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (activeClipIndex > 0) handleSelectClipIndex(activeClipIndex - 1);
                  }}
                  disabled={activeClipIndex === 0}
                  className="studio-nav-btn"
                  title="Previous Clip (Shortcut: ←)"
                >
                  <ChevronLeft size={16} />
                </button>

                <button
                  type="button"
                  onClick={() => setShowClipGridModal(true)}
                  className="studio-grid-trigger-btn"
                  title="Open visual Clip Grid (browse all chopped movie clips)"
                >
                  <Film size={15} color="#38bdf8" />
                  <span style={{ fontWeight: '700', color: '#f0f6fc' }}>
                    Clip #{activeClip.clipNumber}
                  </span>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                    ({activeClip.durationSec}s)
                  </span>
                  <span
                    style={{
                      fontSize: '10.5px',
                      color: '#64748b',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: 'rgba(255, 255, 255, 0.05)',
                    }}
                  >
                    {movieSlices.length} total
                  </span>
                  <Grid size={13} color="#38bdf8" style={{ marginLeft: '2px' }} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (activeClipIndex < movieSlices.length - 1) handleSelectClipIndex(activeClipIndex + 1);
                  }}
                  disabled={activeClipIndex >= movieSlices.length - 1}
                  className="studio-nav-btn"
                  title="Next Clip (Shortcut: →)"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Matched Lines Counter Badge */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 12px',
                  borderRadius: '8px',
                  background: boundCount === safeLines.length && boundCount > 0
                    ? 'rgba(16, 185, 129, 0.22)'
                    : 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  color: '#10b981',
                  fontSize: '12px',
                  fontWeight: '800',
                  letterSpacing: '0.2px',
                }}
                title={`${boundCount} out of ${safeLines.length} lines have video clips locked`}
              >
                <CheckCircle2 size={14} />
                <span>{boundCount}/{safeLines.length} Lines Matched</span>
              </div>
            </div>

            {/* Row 2: Export Button, Mute Audio & Flip Horizontal Toggles */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
                borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                paddingTop: '10px',
              }}
            >
              {/* Export Video Clips Button */}
              <button
                type="button"
                className={`action-save-btn ${
                  boundCount === safeLines.length && boundCount > 0 ? 'btn-save-green' : 'btn-save-red'
                }`}
                disabled={isExporting || boundCount === 0}
                onClick={() =>
                  onExportVideoClips &&
                  onExportVideoClips({
                    muteAudio: exportMuteAudio,
                    flipHorizontal: exportFlipHorizontal,
                  })
                }
                title="Cut and export all locked clips as sequential MP4 files (1.mp4, 2.mp4...)"
              >
                {isExporting ? <Loader2 size={14} className="spin" /> : <Scissors size={14} />}
                <span>
                  {isExporting
                    ? `Exporting (${exportProgress?.percent || 0}%)...`
                    : `Export Clips (${boundCount}/${safeLines.length})`}
                </span>
              </button>

              {/* Toggles: Mute Video & Flip Video Horizontally */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !exportMuteAudio;
                    setExportMuteAudio(nextVal);
                    showConfirmationToast(
                      nextVal ? 'Export Audio Muted (Silent)' : 'Export Audio Enabled',
                      'info'
                    );
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    background: exportMuteAudio
                      ? 'rgba(239, 68, 68, 0.2)'
                      : 'rgba(255, 255, 255, 0.05)',
                    color: exportMuteAudio ? '#f87171' : '#94a3b8',
                    border: exportMuteAudio
                      ? '1px solid #ef4444'
                      : '1px solid rgba(255, 255, 255, 0.15)',
                    boxShadow: exportMuteAudio ? '0 0 10px rgba(239, 68, 68, 0.3)' : 'none',
                  }}
                  title={
                    exportMuteAudio
                      ? 'Audio will be MUTED in exported clips (Click to keep audio)'
                      : 'Audio will be kept in exported clips (Click to mute)'
                  }
                >
                  {exportMuteAudio ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  <span>Mute Audio: {exportMuteAudio ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !exportFlipHorizontal;
                    setExportFlipHorizontal(nextVal);
                    showConfirmationToast(
                      nextVal ? 'Export Video Flipped Horizontally (Mirrored)' : 'Export Video Normal',
                      'info'
                    );
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    background: exportFlipHorizontal
                      ? 'rgba(56, 189, 248, 0.2)'
                      : 'rgba(255, 255, 255, 0.05)',
                    color: exportFlipHorizontal ? '#38bdf8' : '#94a3b8',
                    border: exportFlipHorizontal
                      ? '1px solid #38bdf8'
                      : '1px solid rgba(255, 255, 255, 0.15)',
                    boxShadow: exportFlipHorizontal
                      ? '0 0 10px rgba(56, 189, 248, 0.3)'
                      : 'none',
                  }}
                  title={
                    exportFlipHorizontal
                      ? 'Videos will be FLIPPED HORIZONTALLY in export (Click to unflip)'
                      : 'Click to flip/mirror exported videos horizontally'
                  }
                >
                  <FlipHorizontal size={14} />
                  <span>Flip Horizontal: {exportFlipHorizontal ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            {/* Row 3: Auto-Match, Undo, Shortcuts, New */}
            <div
              style={{
                display: 'flex',
                gap: '6px',
                flexWrap: 'wrap',
                alignItems: 'center',
                borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                paddingTop: '8px',
              }}
            >
              {onStartAutoMatch && (
                <button
                  type="button"
                  className="action-pill-btn"
                  style={{
                    color: '#d8b4fe',
                    borderColor: 'rgba(168, 85, 247, 0.55)',
                    background: 'rgba(168, 85, 247, 0.14)',
                    fontWeight: '700',
                  }}
                  disabled={isMatching}
                  onClick={onStartAutoMatch}
                  title="Whisper + TwelveLabs: auto-lock dialogue clips (≥85%), review 65–84%"
                >
                  {isMatching ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                  <span>{isMatching ? 'Matching...' : 'Auto-Match'}</span>
                </button>
              )}

              {onUndo && (
                <button
                  type="button"
                  className="action-pill-btn"
                  disabled={!canUndo}
                  onClick={onUndo}
                  title="Undo last change (Ctrl+Z)"
                >
                  <RotateCcw size={13} />
                  <span>Undo</span>
                </button>
              )}

              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
                onClick={() => setShowShortcutsModal(true)}
                title="View Keyboard Shortcuts Guide"
              >
                <Keyboard size={13} />
                <span>Keys</span>
              </button>

              {onResetProject && (
                <button
                  type="button"
                  className="action-pill-btn"
                  onClick={onResetProject}
                  title="Load another movie and script"
                >
                  <RefreshCw size={13} />
                  <span>New</span>
                </button>
              )}

              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#fb923c', borderColor: 'rgba(251, 146, 60, 0.4)' }}
                onClick={() => {
                  const rawPath = project?.videoFile?.originalPath || project?.videoFile?.path || project?.videoFile?.filePath;
                  if (window.electronAPI?.openInVlc && rawPath) {
                    window.electronAPI.openInVlc(rawPath, currentTime);
                    showConfirmationToast(`Opening original video in VLC at ${formatSec(currentTime)}...`, 'info');
                  }
                }}
                title="Watch original full movie at current timestamp in external VLC Player"
              >
                <ExternalLink size={13} />
                <span>Open in VLC</span>
              </button>
            </div>

            {/* Inline Auto-Match Progress */}
            {isMatching && (
              <div
                style={{
                  padding: '10px 14px',
                  background: 'rgba(168, 85, 247, 0.08)',
                  border: '1px solid rgba(168, 85, 247, 0.45)',
                  borderRadius: 10,
                  marginTop: '4px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={15} color="#c084fc" />
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f0f6fc' }}>
                      {matchProgress?.message || 'Auto-matching dialogue clips...'}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#c084fc' }}>
                    {matchProgress?.percent || 0}%
                  </span>
                </div>
                <div
                  style={{
                    width: '100%',
                    height: 6,
                    background: 'rgba(0, 0, 0, 0.5)',
                    borderRadius: 3,
                    overflow: 'hidden',
                    marginTop: 8,
                  }}
                >
                  <div
                    style={{
                      width: `${matchProgress?.percent || 0}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #a855f7, #00e5ff)',
                      transition: 'width 0.25s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Inline Real-time Export Progress */}
            {isExporting && (
              <div
                style={{
                  padding: '12px 14px',
                  background: 'rgba(15, 23, 42, 0.95)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  borderRadius: '10px',
                  marginTop: '4px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Loader2 size={16} color="#00e5ff" className="spin" />
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#f0f6fc' }}>
                      Exporting Video Clips ({exportProgress?.percent != null ? `${exportProgress.percent}%` : '0%'})
                    </span>
                  </div>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: '#00e5ff' }}>
                    {exportProgress?.current != null && exportProgress?.total != null
                      ? `Clip ${exportProgress.current}/${exportProgress.total}`
                      : 'Processing...'}
                  </span>
                </div>

                <div
                  style={{
                    width: '100%',
                    height: '8px',
                    background: 'rgba(0, 0, 0, 0.5)',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${exportProgress?.percent || 0}%`,
                      background: 'linear-gradient(90deg, #10b981, #00e5ff)',
                      borderRadius: '4px',
                      transition: 'width 0.2s ease-out',
                      boxShadow: '0 0 12px rgba(0, 229, 255, 0.8)',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '11px', color: '#94a3b8', fontWeight: '500' }}>
                  <span>{exportProgress?.status || 'Cutting video clips...'}</span>
                  {exportProgress?.fileName && (
                    <span style={{ color: '#38bdf8', fontFamily: 'monospace', fontWeight: '700' }}>
                      {exportProgress.fileName}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Script Line + Trimmers + Merge Button + Lock Button */}
        <div
          className="clipper-right-col"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* 1. SCRIPT LINE (Container turns vibrant green when locked, with interactive Lock button) */}
          <div
            style={{
              padding: '16px 20px',
              background: isCurrentLineLocked
                ? 'rgba(16, 185, 129, 0.20)'
                : 'rgba(255, 255, 255, 0.04)',
              borderRadius: '14px',
              border: isCurrentLineLocked
                ? '2px solid #10b981'
                : '1px solid rgba(255, 255, 255, 0.12)',
              boxShadow: isCurrentLineLocked
                ? '0 0 28px rgba(16, 185, 129, 0.35)'
                : 'none',
              transition: 'all 0.25s ease',
            }}
          >
            {/* Dialogue Card Header: Line Switcher on Left, Dynamic Lock Button on Right */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '14px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              {/* Left: Line Dropdown & Duration */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ position: 'relative' }}>
                  <select
                    value={activeLineIndex}
                    onChange={(e) => onSelectLine(Number(e.target.value))}
                    style={{
                      background: isCurrentLineLocked ? 'rgba(16, 185, 129, 0.25)' : '#161b22',
                      color: isCurrentLineLocked ? '#a7f3d0' : '#38bdf8',
                      border: isCurrentLineLocked ? '1.5px solid #10b981' : '1.5px solid rgba(56, 189, 248, 0.5)',
                      borderRadius: '8px',
                      padding: '6px 28px 6px 12px',
                      fontSize: '13px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      appearance: 'none',
                      outline: 'none',
                    }}
                    title="Switch to any dialogue line"
                  >
                    {safeLines.map((l, idx) => {
                      const num = (typeof l.index === 'number' && !isNaN(l.index) ? l.index : idx) + 1;
                      const lockedMark = l.boundClip ? '✓ ' : '';
                      const snippet = l.text ? ` - "${l.text.slice(0, 32)}..."` : '';
                      return (
                        <option key={l.id || idx} value={idx}>
                          {lockedMark}Line {num}{snippet}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown
                    size={14}
                    color={isCurrentLineLocked ? '#10b981' : '#38bdf8'}
                    style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                  />
                </div>

                {currentLine.endTimeMs != null && currentLine.startTimeMs != null && (
                  <span
                    style={{
                      fontSize: '11.5px',
                      color: isCurrentLineLocked ? '#a7f3d0' : '#94a3b8',
                      fontFamily: 'monospace',
                      fontWeight: '600',
                      background: isCurrentLineLocked ? 'rgba(16, 185, 129, 0.25)' : 'rgba(0, 0, 0, 0.3)',
                      padding: '3px 8px',
                      borderRadius: '4px',
                    }}
                  >
                    {((currentLine.endTimeMs - currentLine.startTimeMs) / 1000).toFixed(1)}s
                  </span>
                )}
              </div>

              {/* Right: Dynamic Lock Button (Unlocked initially, solid Green when locked) */}
              <button
                type="button"
                onClick={handleToggleLockClip}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 16px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  background: isCurrentLineLocked
                    ? '#10b981'
                    : 'rgba(255, 255, 255, 0.08)',
                  color: isCurrentLineLocked ? '#ffffff' : '#cbd5e1',
                  border: isCurrentLineLocked
                    ? '1.5px solid #059669'
                    : '1px solid rgba(255, 255, 255, 0.2)',
                  boxShadow: isCurrentLineLocked
                    ? '0 0 16px rgba(16, 185, 129, 0.6)'
                    : 'none',
                }}
                title={
                  isCurrentLineLocked
                    ? 'Click to unlock clip (Shortcut: U or L)'
                    : 'Click to lock clip to this line (Shortcut: L)'
                }
              >
                {isCurrentLineLocked ? (
                  <>
                    <Lock size={15} strokeWidth={2.5} />
                    <span>Locked ✓</span>
                  </>
                ) : (
                  <>
                    <Unlock size={15} strokeWidth={2.2} />
                    <span>Unlocked</span>
                  </>
                )}
              </button>
            </div>

            {/* Label & Dialogue Text (Big, bold, high contrast, green when locked) */}
            <div style={{ marginTop: '8px' }}>
              <div
                style={{
                  fontSize: '10.5px',
                  fontWeight: '800',
                  letterSpacing: '1px',
                  textTransform: 'uppercase',
                  color: isCurrentLineLocked ? '#10b981' : '#38bdf8',
                  marginBottom: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>Dialogue Script / Subtitle:</span>
                {safeLines.length > 0 && (
                  <span style={{ color: isCurrentLineLocked ? '#a7f3d0' : '#64748b', fontWeight: '600' }}>
                    ({displayLineNum} of {safeLines.length})
                  </span>
                )}
              </div>

              <div
                style={{
                  padding: '14px 18px',
                  background: isCurrentLineLocked ? 'rgba(16, 185, 129, 0.16)' : 'rgba(0, 0, 0, 0.35)',
                  border: isCurrentLineLocked ? '1.5px solid rgba(16, 185, 129, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '10px',
                  fontSize: '22px',
                  fontWeight: '700',
                  color: isCurrentLineLocked ? '#ecfdf5' : '#ffffff',
                  lineHeight: '1.5',
                  letterSpacing: '0.2px',
                  wordBreak: 'break-word',
                  whiteSpace: 'pre-wrap',
                }}
              >
                "{currentLineText}"
              </div>
            </div>
          </div>

          {/* 2. TRIM SLIDER (Dual-Handle Trimmer) */}
          <div>
            <DualHandleTrimmer
              clipNumber={activeClip.clipNumber}
              clipStart={activeClip.startSec}
              clipEnd={activeClip.endSec}
              trimStart={primaryTrimStart}
              trimEnd={primaryTrimEnd}
              currentTime={currentTime}
              onTrimChange={({ trimStart, trimEnd }) => {
                setPrimaryTrimStart(trimStart);
                setPrimaryTrimEnd(trimEnd);
              }}
              onSeek={(t) => {
                if (videoRef.current) {
                  if (isClipPreviewMode) {
                    videoRef.current.currentTime = Math.max(0, Math.min(activeClip.durationSec || 5, t - activeClip.startSec));
                  } else {
                    videoRef.current.currentTime = t;
                  }
                }
                setCurrentTime(t);
              }}
              formatSec={formatSec}
              label={`Clip #${activeClip.clipNumber}`}
            />

            {mergedClips.map((mClip, idx) => (
              <DualHandleTrimmer
                key={mClip.id}
                clipNumber={mClip.clipNumber}
                clipStart={mClip.clipStart}
                clipEnd={mClip.clipEnd}
                trimStart={mClip.trimStart}
                trimEnd={mClip.trimEnd}
                currentTime={currentTime}
                onTrimChange={(newTrim) => handleUpdateMergedTrim(mClip.id, newTrim)}
                onSeek={(t) => {
                  if (videoRef.current) {
                    if (isClipPreviewMode) {
                      videoRef.current.currentTime = Math.max(0, Math.min(activeClip.durationSec || 5, t - activeClip.startSec));
                    } else {
                      videoRef.current.currentTime = t;
                    }
                  }
                  setCurrentTime(t);
                }}
                formatSec={formatSec}
                onRemove={() => handleRemoveMergedClip(mClip.id)}
                isRemovable={true}
                label={`Merged Clip #${mClip.clipNumber} (Part ${idx + 2})`}
              />
            ))}
          </div>

          {/* 3. MERGE BUTTON */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              className="action-pill-btn"
              style={{
                color: '#38bdf8',
                borderColor: 'rgba(56, 189, 248, 0.4)',
                background: 'rgba(56, 189, 248, 0.08)',
                padding: '8px 22px',
                fontWeight: '700',
                fontSize: '12.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                borderRadius: '10px',
                transition: 'all 0.2s ease',
              }}
              onClick={() => setShowMergePickerModal(true)}
              title="Merge another clip into this line"
            >
              <Plus size={15} />
              <span>+ Merge Another Clip</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5. MODAL: MERGE ANOTHER CLIP PICKER */}
      {showMergePickerModal && (
        <div
          className="fullscreen-modal-overlay"
          style={{ zIndex: 2000 }}
          onClick={() => setShowMergePickerModal(false)}
        >
          <div
            className="paste-modal-content"
            style={{
              maxWidth: '520px',
              padding: '24px',
              background: '#0d1117',
              border: '1px solid #30363d',
              borderRadius: '16px',
              textAlign: 'left',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.8)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '16px',
                borderBottom: '1px solid #21262d',
                paddingBottom: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={18} color="#38bdf8" />
                <h3 style={{ margin: 0, fontSize: '16px', color: '#f0f6fc', fontWeight: '700' }}>
                  Choose Clip to Merge with Line {displayLineNum}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMergePickerModal(false)}
                style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '12.5px', color: '#8b949e', marginTop: 0 }}>
              Select another chopped clip from the movie to append and merge with this line:
            </p>

            <div
              style={{
                maxHeight: '320px',
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                gap: '8px',
                paddingRight: '4px',
              }}
            >
              {movieSlices.map((slice) => {
                const isCurrent = slice.index === activeClipIndex;
                const isAlreadyMerged = mergedClips.some((c) => c.clipIndex === slice.index);

                return (
                  <div
                    key={slice.index}
                    onClick={() => {
                      if (!isCurrent && !isAlreadyMerged) {
                        handleAddMergedClip(slice);
                      }
                    }}
                    style={{
                      background: isCurrent ? 'rgba(56, 189, 248, 0.15)' : isAlreadyMerged ? 'rgba(16, 185, 129, 0.15)' : '#161b22',
                      border: `1px solid ${isCurrent ? '#38bdf8' : isAlreadyMerged ? '#10b981' : '#30363d'}`,
                      borderRadius: '8px',
                      padding: '8px',
                      cursor: isCurrent || isAlreadyMerged ? 'default' : 'pointer',
                      opacity: isCurrent || isAlreadyMerged ? 0.6 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: '700', color: '#f0f6fc', marginBottom: '6px' }}>
                      <span>Clip #{slice.clipNumber}</span>
                      <span style={{ color: '#38bdf8' }}>{slice.durationSec}s</span>
                    </div>
                    <div style={{ fontSize: '10.5px', fontWeight: '700', color: isCurrent ? '#38bdf8' : isAlreadyMerged ? '#10b981' : '#38bdf8' }}>
                      {isCurrent ? 'Primary Clip' : isAlreadyMerged ? 'Already Added' : '+ Add to Merge'}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowMergePickerModal(false)}
              style={{
                marginTop: '16px',
                width: '100%',
                padding: '8px',
                background: '#21262d',
                color: '#f0f6fc',
                border: '1px solid #30363d',
                borderRadius: '8px',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* 6. KEYBOARD SHORTCUTS MODAL / POPUP */}
      {showShortcutsModal && (
        <div
          className="fullscreen-modal-overlay"
          style={{ zIndex: 2000 }}
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="paste-modal-content"
            style={{
              maxWidth: '440px',
              padding: '24px',
              background: '#0d1117',
              border: '1px solid #30363d',
              borderRadius: '16px',
              textAlign: 'left',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.8)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '16px',
                borderBottom: '1px solid #21262d',
                paddingBottom: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Keyboard size={18} color="#38bdf8" />
                <h3 style={{ margin: 0, fontSize: '16px', color: '#f0f6fc', fontWeight: '700' }}>
                  Keyboard Shortcuts Guide
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Next Line</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <kbd style={kbdStyle}>Space + →</kbd>
                  <kbd style={kbdStyle}>Space + ↓</kbd>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Previous Line</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <kbd style={kbdStyle}>Space + ←</kbd>
                  <kbd style={kbdStyle}>Space + ↑</kbd>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Previous / Next Clip</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <kbd style={kbdStyle}>←</kbd>
                  <kbd style={kbdStyle}>→</kbd>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Play / Pause Video</span>
                <kbd style={kbdStyle}>Space</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Lock Clip to Line</span>
                <kbd style={kbdStyle}>L</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Unlock Clip from Line</span>
                <kbd style={kbdStyle}>U</kbd>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowShortcutsModal(false)}
              style={{
                marginTop: '18px',
                width: '100%',
                padding: '8px',
                background: '#21262d',
                color: '#f0f6fc',
                border: '1px solid #30363d',
                borderRadius: '8px',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* 7. MODAL: SCRIPT LINES DIRECTORY GRID */}
      {showLineGridModal && (
        <div
          className="fullscreen-modal-overlay"
          style={{ zIndex: 2000 }}
          onClick={() => setShowLineGridModal(false)}
        >
          <div
            className="paste-modal-content"
            style={{
              maxWidth: '860px',
              width: '92%',
              maxHeight: '85vh',
              padding: '24px',
              background: '#0d1117',
              border: '1px solid #30363d',
              borderRadius: '16px',
              textAlign: 'left',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85)',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #21262d',
                paddingBottom: '14px',
                marginBottom: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                  }}
                >
                  <Grid size={20} color="#10b981" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', color: '#f0f6fc', fontWeight: '800' }}>
                    Script Lines Directory
                  </h3>
                  <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Click any line to jump, inspect, trim, or lock clips
                  </span>
                </div>
              </div>

              {/* Progress & Counter: e.g. "12/25 Lines Matched (48%)" */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '13px', fontWeight: '800', color: '#10b981' }}>
                    {boundCount} / {safeLines.length} Lines Matched ({safeLines.length > 0 ? Math.round((boundCount / safeLines.length) * 100) : 0}%)
                  </div>
                  <div
                    style={{
                      width: '130px',
                      height: '6px',
                      background: 'rgba(255, 255, 255, 0.1)',
                      borderRadius: '3px',
                      overflow: 'hidden',
                      marginTop: '4px',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${safeLines.length > 0 ? (boundCount / safeLines.length) * 100 : 0}%`,
                        background: '#10b981',
                        borderRadius: '3px',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowLineGridModal(false)}
                  style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Filter Tabs & Search Bar */}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap' }}>
              {/* Search Input */}
              <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                <Search size={14} color="#8b949e" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  placeholder="Search line text or line # (e.g. 5 or hello)..."
                  value={lineGridSearch}
                  onChange={(e) => setLineGridSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '7px 10px 7px 32px',
                    background: '#161b22',
                    border: '1px solid #30363d',
                    borderRadius: '8px',
                    color: '#f0f6fc',
                    fontSize: '12.5px',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Filter buttons: All, Matched, Unmatched */}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setLineGridFilter('all')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    border: lineGridFilter === 'all' ? '1px solid #38bdf8' : '1px solid #30363d',
                    background: lineGridFilter === 'all' ? 'rgba(56, 189, 248, 0.15)' : '#161b22',
                    color: lineGridFilter === 'all' ? '#38bdf8' : '#8b949e',
                  }}
                >
                  All ({safeLines.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLineGridFilter('locked')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    border: lineGridFilter === 'locked' ? '1px solid #10b981' : '1px solid #30363d',
                    background: lineGridFilter === 'locked' ? 'rgba(16, 185, 129, 0.15)' : '#161b22',
                    color: lineGridFilter === 'locked' ? '#10b981' : '#8b949e',
                  }}
                >
                  ✓ Matched ({boundCount})
                </button>
                <button
                  type="button"
                  onClick={() => setLineGridFilter('unbound')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    border: lineGridFilter === 'unbound' ? '1px solid #f59e0b' : '1px solid #30363d',
                    background: lineGridFilter === 'unbound' ? 'rgba(245, 158, 11, 0.15)' : '#161b22',
                    color: lineGridFilter === 'unbound' ? '#f59e0b' : '#8b949e',
                  }}
                >
                  ○ Unmatched ({safeLines.length - boundCount})
                </button>
              </div>
            </div>

            {/* Grid of Lines */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                gap: '10px',
                paddingRight: '6px',
              }}
            >
              {filteredLines.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', padding: '30px', textAlign: 'center', color: '#8b949e', fontSize: '13px' }}>
                  No lines found matching your search.
                </div>
              ) : (
                filteredLines.map(({ line, origIdx }) => {
                  const lNum = (typeof line.index === 'number' && !isNaN(line.index) ? line.index : origIdx) + 1;
                  const isSelected = origIdx === activeLineIndex;
                  const isLocked = !!line.boundClip;
                  const lineDialogue = line.text && line.text.trim() ? line.text.trim() : `Line ${lNum} Dialogue`;

                  return (
                    <div
                      key={line.id || origIdx}
                      onClick={() => {
                        onSelectLine(origIdx);
                        setShowLineGridModal(false);
                      }}
                      style={{
                        background: isSelected
                          ? 'rgba(56, 189, 248, 0.12)'
                          : isLocked
                          ? 'rgba(16, 185, 129, 0.1)'
                          : '#161b22',
                        border: isSelected
                          ? '1.5px solid #38bdf8'
                          : isLocked
                          ? '1.5px solid #10b981'
                          : '1px solid #272e38',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxShadow: isLocked ? '0 0 14px rgba(16, 185, 129, 0.12)' : 'none',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span
                            style={{
                              fontSize: '13px',
                              fontWeight: '800',
                              color: isLocked ? '#10b981' : isSelected ? '#38bdf8' : '#e2e8f0',
                            }}
                          >
                            Line {lNum}
                          </span>

                          {/* Prominent Green Pick / Badge for Locked lines */}
                          {isLocked ? (
                            <span
                              style={{
                                fontSize: '11px',
                                background: '#10b981',
                                color: '#ffffff',
                                padding: '2px 8px',
                                borderRadius: '5px',
                                fontWeight: '800',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              <Check size={12} strokeWidth={3} />
                              Clip #{line.boundClip.clipNumber || '?'}
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: '10.5px',
                                background: 'rgba(255, 255, 255, 0.05)',
                                color: '#64748b',
                                padding: '2px 6px',
                                borderRadius: '5px',
                                fontWeight: '600',
                              }}
                            >
                              ○ Open
                            </span>
                          )}
                        </div>

                        <p
                          style={{
                            margin: 0,
                            fontSize: '13.5px',
                            fontWeight: '600',
                            color: isLocked ? '#f0fdf4' : '#f8fafc',
                            lineHeight: '1.5',
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            wordBreak: 'break-word',
                          }}
                        >
                          "{lineDialogue}"
                        </p>
                      </div>

                      {isLocked && (
                        <div
                          style={{
                            marginTop: '10px',
                            fontSize: '11px',
                            color: '#10b981',
                            fontWeight: '700',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <span>✓ {line.boundClip.durationSec}s attached</span>
                          {line.boundClip.segments?.length > 1 && (
                            <span style={{ color: '#38bdf8' }}>({line.boundClip.segments.length} merged)</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 8. MODAL: MOVIE CLIPS DIRECTORY GRID */}
      {showClipGridModal && (
        <div
          className="fullscreen-modal-overlay"
          style={{ zIndex: 2000 }}
          onClick={() => setShowClipGridModal(false)}
        >
          <div
            className="paste-modal-content"
            style={{
              maxWidth: '860px',
              width: '92%',
              maxHeight: '85vh',
              padding: '24px',
              background: '#0d1117',
              border: '1px solid #30363d',
              borderRadius: '16px',
              textAlign: 'left',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85)',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #21262d',
                paddingBottom: '14px',
                marginBottom: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(56, 189, 248, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                  }}
                >
                  <Film size={20} color="#38bdf8" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', color: '#f0f6fc', fontWeight: '800' }}>
                    Movie Slices Grid ({movieSlices.length} Clips)
                  </h3>
                  <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Chopped into equal {segmentDuration}s segments. Select any clip to preview & trim
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowClipGridModal(false)}
                style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', marginBottom: '14px' }}>
              <Search size={14} color="#8b949e" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search clip number (e.g. 15 or 85s)..."
                value={clipGridSearch}
                onChange={(e) => setClipGridSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px 7px 32px',
                  background: '#161b22',
                  border: '1px solid #30363d',
                  borderRadius: '8px',
                  color: '#f0f6fc',
                  fontSize: '12.5px',
                  outline: 'none',
                }}
              />
            </div>

            {/* Grid of Clips */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                gap: '10px',
                paddingRight: '6px',
              }}
            >
              {filteredMovieSlices.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', padding: '30px', textAlign: 'center', color: '#8b949e', fontSize: '13px' }}>
                  No clips found matching your search.
                </div>
              ) : (
                filteredMovieSlices.map((slice) => {
                  const isSelected = slice.index === activeClipIndex;
                  // Check if this clip is bound to any line
                  const boundLine = safeLines.find(
                    (l) => l.boundClip?.clipIndex === slice.index ||
                           l.boundClip?.segments?.some((seg) => seg.clipIndex === slice.index)
                  );

                  return (
                    <div
                      key={slice.index}
                      onClick={() => {
                        handleSelectClipIndex(slice.index);
                        setShowClipGridModal(false);
                      }}
                      style={{
                        background: isSelected
                          ? 'rgba(56, 189, 248, 0.15)'
                          : boundLine
                          ? 'rgba(16, 185, 129, 0.1)'
                          : '#161b22',
                        border: isSelected
                          ? '1.5px solid #38bdf8'
                          : boundLine
                          ? '1.5px solid #10b981'
                          : '1px solid #272e38',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '800', color: isSelected ? '#38bdf8' : '#f0f6fc' }}>
                          Clip #{slice.clipNumber}
                        </span>
                        <span style={{ fontSize: '11px', color: '#38bdf8', fontWeight: '700' }}>
                          {slice.durationSec}s
                        </span>
                      </div>

                      <div style={{ fontSize: '11px', color: '#8b949e', fontFamily: 'monospace', marginBottom: '6px' }}>
                        {formatSec(slice.startSec)} - {formatSec(slice.endSec)}
                      </div>

                      {boundLine ? (
                        <div style={{ fontSize: '10.5px', color: '#10b981', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          <Check size={11} strokeWidth={3} /> Line {boundLine.index != null ? boundLine.index + 1 : '?'}
                        </div>
                      ) : isSelected ? (
                        <div style={{ fontSize: '10.5px', color: '#38bdf8', fontWeight: '700' }}>
                          Active Clip
                        </div>
                      ) : (
                        <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                          Available
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SCRIPT / SUBTITLE IMPORT & PASTE MODAL */}
      {showScriptModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px',
          }}
          onClick={() => setShowScriptModal(false)}
        >
          <div
            style={{
              background: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: '16px',
              padding: '24px',
              width: '100%',
              maxWidth: '650px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={22} color="#38bdf8" />
                <h3 style={{ margin: 0, fontSize: '18px', color: '#f0f6fc', fontWeight: '800' }}>
                  Import or Paste Script
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px',
                }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8', lineHeight: '1.5' }}>
              Upload your movie script file (<code style={{ color: '#38bdf8' }}>.txt</code>, <code style={{ color: '#38bdf8' }}>.srt</code>, or <code style={{ color: '#38bdf8' }}>.vtt</code>) or paste dialogue lines directly below. Each line will become a dialogue step to match your movie clips with!
            </p>

            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                ref={scriptFileInputRef}
                type="file"
                accept=".txt,.srt,.vtt"
                style={{ display: 'none' }}
                onChange={handleScriptFileUpload}
              />
              <button
                type="button"
                onClick={() => scriptFileInputRef.current?.click()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(56, 189, 248, 0.12)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#38bdf8',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                <Upload size={16} />
                <span>Upload File (.txt, .srt, .vtt)</span>
              </button>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#cbd5e1', marginBottom: '6px' }}>
                Or Paste Script / Dialogue Lines Here:
              </label>
              <textarea
                value={scriptInputText}
                onChange={(e) => setScriptInputText(e.target.value)}
                placeholder="Paste your dialogue lines or movie narration script here...&#10;Line 1: Monk Tang arrives at the river...&#10;Line 2: Monkey King looks around carefully...&#10;Line 3: The battle begins..."
                style={{
                  width: '100%',
                  height: '180px',
                  background: '#090d16',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  padding: '12px',
                  color: '#f8fafc',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                style={{
                  padding: '8px 16px',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  color: '#94a3b8',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleApplyScript()}
                disabled={!scriptInputText.trim()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 20px',
                  background: scriptInputText.trim()
                    ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)'
                    : '#1e293b',
                  border: 'none',
                  borderRadius: '8px',
                  color: scriptInputText.trim() ? '#ffffff' : '#64748b',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: scriptInputText.trim() ? 'pointer' : 'not-allowed',
                  boxShadow: scriptInputText.trim() ? '0 4px 14px rgba(2, 132, 199, 0.4)' : 'none',
                }}
              >
                <Check size={16} />
                <span>Apply Script Lines</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const kbdStyle = {
  background: '#161b22',
  border: '1px solid #30363d',
  borderRadius: '6px',
  padding: '3px 8px',
  fontSize: '12px',
  fontFamily: 'monospace',
  color: '#58a6ff',
  fontWeight: '700',
  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.4)',
};

const fancySelectStyle = {
  background: 'linear-gradient(135deg, #0d1117 0%, #161b22 100%)',
  color: '#f0f6fc',
  border: '1.5px solid rgba(56, 189, 248, 0.55)',
  borderRadius: '10px',
  padding: '6px 36px 6px 14px',
  fontSize: '12.5px',
  fontWeight: '700',
  letterSpacing: '0.3px',
  cursor: 'pointer',
  outline: 'none',
  boxShadow: '0 4px 16px rgba(0, 229, 255, 0.15)',
  appearance: 'none',
  WebkitAppearance: 'none',
  backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2338bdf8' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 12px center',
  backgroundSize: '14px 14px',
  transition: 'all 0.2s ease',
};

const fancyOptionStyle = {
  background: '#0d1117',
  color: '#f0f6fc',
  padding: '10px 14px',
  fontSize: '13px',
  fontWeight: '600',
};
