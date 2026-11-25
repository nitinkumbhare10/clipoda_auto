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
} from 'lucide-react';

export function ClipodaVideoClipper({
  project,
  lines,
  activeLineIndex,
  onSelectLine,
  onBindClipToLine,
  onAutoTrimAll,
  onUndoAutoTrim,
  canUndoAutoTrim = false,
  onResetProject,
  onSaveProject,
  onExportVideoClips,
  isExporting,
  exportProgress,
}) {
  const currentLine = lines[activeLineIndex] || lines[0];

  // Guarantee line number is NEVER NaN
  const displayLineIndex =
    typeof currentLine?.index === 'number' && !isNaN(currentLine.index)
      ? currentLine.index
      : activeLineIndex;
  const displayLineNum = displayLineIndex + 1;

  const videoRef = useRef(null);
  const previewTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoopingClip, setIsLoopingClip] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Active trim points for the current line (in seconds)
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(3);

  // Visual confirmation toast state
  const [toast, setToast] = useState(null);

  const showConfirmationToast = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 1800);
  }, []);

  // Format seconds to MM:SS.m
  const formatSec = (secs, precision = 1) => {
    if (isNaN(secs) || secs < 0) return '00:00.0';
    const totalSecs = Math.floor(secs);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    const frac = Math.floor((secs - totalSecs) * 10);
    const pad = (n) => n.toString().padStart(2, '0');
    return `${pad(m)}:${pad(s)}.${frac}`;
  };

  // Video source URL
  const videoSourceUrl = useMemo(() => {
    if (project?.videoFile?.fileUrl) return project.videoFile.fileUrl;
    if (project?.videoFile?.path) return `file://${project.videoFile.path}`;
    if (project?.videoFile && typeof project.videoFile.slice === 'function') {
      return URL.createObjectURL(project.videoFile);
    }
    return '';
  }, [project?.videoFile]);

  // Subtitle dialogue audio window (in seconds)
  const subStartSec = useMemo(() => {
    if (!currentLine) return 0;
    return Math.max(0, (currentLine.startTimeMs || 0) / 1000);
  }, [currentLine]);

  const subEndSec = useMemo(() => {
    if (!currentLine) return 3;
    return Math.max(
      subStartSec + 0.5,
      (currentLine.endTimeMs || (currentLine.startTimeMs || 0) + 2500) / 1000
    );
  }, [currentLine, subStartSec]);

  // Sync trim points when activeLineIndex changes or currentLine changes
  useEffect(() => {
    if (!currentLine) return;

    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    setIsPreviewing(false);

    if (currentLine.boundClip) {
      setTrimStart(currentLine.boundClip.startSec);
      setTrimEnd(currentLine.boundClip.endSec);
      if (videoRef.current) {
        videoRef.current.currentTime = currentLine.boundClip.startSec;
      }
    } else {
      // Auto-snap to subtitle dialogue timestamp
      setTrimStart(subStartSec);
      setTrimEnd(subEndSec);
      if (videoRef.current) {
        videoRef.current.currentTime = subStartSec;
      }
    }
  }, [activeLineIndex, currentLine?.id, subStartSec, subEndSec]);

  // Track playback time and loop check
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const t = videoRef.current.currentTime;
    setCurrentTime(t);

    if (isLoopingClip && t >= trimEnd) {
      videoRef.current.currentTime = trimStart;
      videoRef.current.play().catch(() => {});
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      const dur = videoRef.current.duration || 0;
      setDuration(dur);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
      setIsPreviewing(false);
      if (previewTimerRef.current) clearInterval(previewTimerRef.current);
    } else {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  // Preview trimmed clip (plays only from trimStart to trimEnd)
  const handlePreviewClip = () => {
    if (!videoRef.current) return;

    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }

    const start = currentLine?.boundClip ? currentLine.boundClip.startSec : trimStart;
    const end = currentLine?.boundClip ? currentLine.boundClip.endSec : trimEnd;

    videoRef.current.currentTime = start;
    videoRef.current.play().catch(() => {});
    setIsPlaying(true);
    setIsPreviewing(true);

    showConfirmationToast(`Previewing Clip: ${formatSec(start)} → ${formatSec(end)}`, 'preview');

    previewTimerRef.current = setInterval(() => {
      if (!videoRef.current) {
        clearInterval(previewTimerRef.current);
        return;
      }
      if (videoRef.current.currentTime >= end) {
        videoRef.current.pause();
        videoRef.current.currentTime = start;
        setIsPlaying(false);
        setIsPreviewing(false);
        clearInterval(previewTimerRef.current);
        previewTimerRef.current = null;
      }
    }, 40);
  };

  // Trimming In / Out Point Handlers with visual feedback
  const handleSetStartToCurrent = () => {
    const cur = videoRef.current ? videoRef.current.currentTime : currentTime;
    const newStart = Math.max(0, Math.min(cur, trimEnd - 0.2));
    const rounded = Number(newStart.toFixed(2));
    setTrimStart(rounded);
    showConfirmationToast(`✓ Start Time Set: ${formatSec(rounded)}`, 'start');
  };

  const handleSetEndToCurrent = () => {
    const cur = videoRef.current ? videoRef.current.currentTime : currentTime;
    const maxDur = duration || 999999;
    const newEnd = Math.min(maxDur, Math.max(cur, trimStart + 0.2));
    const rounded = Number(newEnd.toFixed(2));
    setTrimEnd(rounded);
    showConfirmationToast(`✓ End Time Set: ${formatSec(rounded)}`, 'end');
  };

  const handleSnapToSubtitle = () => {
    if (!currentLine) return;
    setTrimStart(subStartSec);
    setTrimEnd(subEndSec);
    if (videoRef.current) {
      videoRef.current.currentTime = subStartSec;
    }
    showConfirmationToast(`✓ Snapped to Dialogue: ${formatSec(subStartSec)} → ${formatSec(subEndSec)}`, 'info');
  };

  // Step seek playback by delta seconds (±0.5s for arrow navigation)
  const handleSeekDelta = (deltaSec) => {
    if (!videoRef.current) return;
    const target = Math.max(0, Math.min(duration || 999999, videoRef.current.currentTime + deltaSec));
    videoRef.current.currentTime = target;
    setCurrentTime(target);
  };

  // Lock / Unlock Video Clip to Active Line using SAME BUTTON
  const isCurrentLineLocked = Boolean(currentLine?.boundClip);

  const handleToggleLockClip = () => {
    if (!currentLine) return;

    if (isCurrentLineLocked) {
      // UNLOCK
      onBindClipToLine(activeLineIndex, null);
      showConfirmationToast(`✕ Line ${displayLineNum} Clip Unlocked / Removed`, 'unlock');
    } else {
      // LOCK
      const boundClip = {
        startSec: Number(trimStart.toFixed(2)),
        endSec: Number(trimEnd.toFixed(2)),
        formattedStart: formatSec(trimStart),
        formattedEnd: formatSec(trimEnd),
        durationSec: Number((trimEnd - trimStart).toFixed(2)),
      };
      onBindClipToLine(activeLineIndex, boundClip);
      showConfirmationToast(`✓ Line ${displayLineNum} Clip Locked (${boundClip.durationSec}s)`, 'lock');

      // Auto-advance to next line for fast flow
      if (activeLineIndex < lines.length - 1) {
        setTimeout(() => {
          onSelectLine(activeLineIndex + 1);
        }, 180);
      }
    }
  };

  // Keyboard Shortcuts:
  // - Ctrl + S: Set Start
  // - Ctrl + E: Set End
  // - ArrowLeft: -0.5s seek
  // - ArrowRight: +0.5s seek
  // - Ctrl + ArrowRight: Next Line
  // - Ctrl + ArrowLeft: Previous Line
  // - Space: Toggle Play/Pause
  // - P: Preview Clip
  // - L: Toggle Lock Clip
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        return;
      }

      const isCtrl = e.ctrlKey || e.metaKey;

      if (isCtrl && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        handleSetStartToCurrent();
        return;
      }

      if (isCtrl && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        handleSetEndToCurrent();
        return;
      }

      if (isCtrl && e.key === 'ArrowRight') {
        e.preventDefault();
        if (activeLineIndex < lines.length - 1) {
          onSelectLine(activeLineIndex + 1);
          showConfirmationToast(`Next Line (${activeLineIndex + 2}/${lines.length})`, 'nav');
        }
        return;
      }

      if (isCtrl && e.key === 'ArrowLeft') {
        e.preventDefault();
        if (activeLineIndex > 0) {
          onSelectLine(activeLineIndex - 1);
          showConfirmationToast(`Previous Line (${activeLineIndex}/${lines.length})`, 'nav');
        }
        return;
      }

      if (!isCtrl && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeekDelta(-0.5);
        return;
      }

      if (!isCtrl && e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeekDelta(0.5);
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        togglePlay();
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handlePreviewClip();
        return;
      }

      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleToggleLockClip();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeLineIndex,
    lines.length,
    currentTime,
    trimStart,
    trimEnd,
    duration,
    isPlaying,
    isCurrentLineLocked,
    currentLine,
    displayLineNum,
    showConfirmationToast,
    onSelectLine,
  ]);

  const boundCount = lines.filter((l) => !!l.boundClip).length;
  const clipDuration = Math.max(0, trimEnd - trimStart).toFixed(2);
  const dialogueDuration = Math.max(0, subEndSec - subStartSec).toFixed(2);

  return (
    <div className="viewer-container">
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

      {/* 1. TOP HEADER & TOOLBAR */}
      <div className="viewer-header-card">
        <div className="header-meta-row" style={{ alignItems: 'flex-start' }}>
          <div className="file-info-group">
            <div className="file-title-row">
              <Film size={18} className="video-icon" color="#c084fc" />
              <span className="video-filename">{project.videoName}</span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '700',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  background: 'rgba(168, 85, 247, 0.2)',
                  color: '#c084fc',
                  border: '1px solid rgba(168, 85, 247, 0.4)',
                }}
              >
                Movie Video Clipper
              </span>

              {/* Real-time Auto-save badge */}
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '600',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'rgba(16, 185, 129, 0.12)',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                }}
                title="Every lock, trim, and change is automatically saved"
              >
                <Check size={12} />
                <span>Auto-saved</span>
              </span>
            </div>

            {/* Line Counter & Direct Line Jump Selector */}
            <div
              className="line-counter-row"
              style={{
                marginTop: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <span className="line-pill">
                Line {displayLineNum} of {lines.length}
              </span>
              <span className="time-pill">
                {currentLine.formattedStart} → {currentLine.formattedEnd}
              </span>

              {/* JUMP TO ANY LINE DIRECT SELECTOR */}
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  padding: '3px 8px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <span style={{ fontSize: '11.5px', color: '#94a3b8', fontWeight: '600' }}>
                  Jump to:
                </span>
                <select
                  value={activeLineIndex}
                  onChange={(e) => onSelectLine(Number(e.target.value))}
                  style={{
                    background: '#161b22',
                    color: '#f0f6fc',
                    border: '1px solid #30363d',
                    borderRadius: '6px',
                    padding: '3px 8px',
                    fontSize: '11.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    maxWidth: '240px',
                    outline: 'none',
                  }}
                  title="Jump directly to any line in the script"
                >
                  {lines.map((l, idx) => {
                    const lNum = (typeof l.index === 'number' && !isNaN(l.index) ? l.index : idx) + 1;
                    return (
                      <option key={l.id || idx} value={idx}>
                        Line {lNum}: {l.boundClip ? '✓ ' : '○ '} {l.text?.slice(0, 32) || `Line ${lNum}`}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {/* Right Toolbar Actions */}
          <div className="header-actions-group" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {/* Export Video Clips Button */}
            <button
              type="button"
              className={`action-save-btn ${
                boundCount === lines.length && boundCount > 0 ? 'btn-save-green' : 'btn-save-red'
              }`}
              disabled={isExporting || boundCount === 0}
              onClick={onExportVideoClips}
              title="Cut and export all locked clips as sequential MP4 files (1.mp4, 2.mp4...)"
            >
              <Scissors size={14} />
              <span>Export Video Clips ({boundCount}/{lines.length})</span>
            </button>

            {/* Auto-Trim All Button */}
            {onAutoTrimAll && (
              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#00e5ff', borderColor: 'rgba(0, 229, 255, 0.4)' }}
                onClick={onAutoTrimAll}
                title="Automatically set & lock all lines to their dialogue subtitle window"
              >
                <Zap size={13} />
                <span>Auto-Trim All</span>
              </button>
            )}

            {/* Undo Auto-Trim Button */}
            {canUndoAutoTrim && onUndoAutoTrim && (
              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.4)' }}
                onClick={onUndoAutoTrim}
                title="Revert the last auto-trim and restore previous clips"
              >
                <RotateCcw size={13} />
                <span>Undo Auto-Trim</span>
              </button>
            )}

            {/* Shortcuts Guide Button */}
            <button
              type="button"
              className="action-pill-btn"
              style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
              onClick={() => setShowShortcutsModal(true)}
              title="View Keyboard Shortcuts Guide"
            >
              <Keyboard size={13} />
              <span>Shortcuts</span>
            </button>

            {/* Manual Save Button */}
            {onSaveProject && (
              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#10B981', borderColor: 'rgba(16, 185, 129, 0.4)' }}
                onClick={onSaveProject}
                title="Save video clipping project locally"
              >
                <Bookmark size={13} />
                <span>Save</span>
              </button>
            )}

            {/* New Project Button */}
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
          </div>
        </div>

        {/* Dialogue Card */}
        <p className="dialogue-text" style={{ margin: '10px 0 0 0' }}>
          "{currentLine.text}"
        </p>
      </div>

      {/* 2. CENTER: Interactive Video Player with Live Trimmer */}
      <div className="canvas-wrapper">
        <div
          className="canvas-container"
          style={{
            position: 'relative',
            background: '#05070a',
            borderRadius: '14px',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Main Video Element */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              maxHeight: '440px',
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
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              style={{
                width: '100%',
                maxHeight: '440px',
                objectFit: 'contain',
              }}
              playsInline
            />

            {/* Locked Clip Overlay */}
            {isCurrentLineLocked && (
              <div className="bound-canvas-overlay" style={{ background: 'rgba(16, 185, 129, 0.95)' }}>
                <CheckCircle2 size={13} style={{ marginRight: '4px' }} />
                <span>Video Clip Locked ({currentLine.boundClip.durationSec}s)</span>
              </div>
            )}

            {/* Big Play overlay icon on pause */}
            {!isPlaying && (
              <div
                style={{
                  position: 'absolute',
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(0, 0, 0, 0.65)',
                  border: '2px solid rgba(255, 255, 255, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                }}
              >
                <Play size={24} style={{ marginLeft: '4px' }} />
              </div>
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
              {formatSec(currentTime)} / {formatSec(duration)}
            </div>
          </div>

          {/* Precision Trimming Timeline Bar */}
          <div
            style={{
              background: '#0d1117',
              borderTop: '1px solid #21262d',
              padding: '14px 16px',
            }}
          >
            {/* Timeline Track with Trim Range & Dialogue Window Highlighting */}
            <div style={{ marginBottom: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '6px',
                  fontSize: '11.5px',
                  color: '#8b949e',
                }}
              >
                {/* START CUT BADGE */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#38bdf8',
                    fontWeight: '700',
                    background: 'rgba(56, 189, 248, 0.12)',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                  }}
                >
                  <span>START [ {formatSec(trimStart)}</span>
                </div>

                {/* DURATION & DIALOGUE WINDOW INFO */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      background: 'rgba(234, 179, 8, 0.15)',
                      color: '#eab308',
                      padding: '2px 8px',
                      borderRadius: '8px',
                      fontWeight: '700',
                      border: '1px solid rgba(234, 179, 8, 0.3)',
                    }}
                    title="Movie ke subtitle me ye dialogue kab shuru aur khatam hua"
                  >
                    Dialogue Window: {formatSec(subStartSec)} → {formatSec(subEndSec)} ({dialogueDuration}s)
                  </span>

                  <span
                    style={{
                      background: 'rgba(168, 85, 247, 0.2)',
                      color: '#c084fc',
                      padding: '2px 8px',
                      borderRadius: '8px',
                      fontWeight: '700',
                      border: '1px solid rgba(168, 85, 247, 0.4)',
                    }}
                  >
                    CUT DURATION: {clipDuration}s
                  </span>
                </div>

                {/* END CUT BADGE */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#f85149',
                    fontWeight: '700',
                    background: 'rgba(248, 81, 73, 0.12)',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid rgba(248, 81, 73, 0.3)',
                  }}
                >
                  <span>END ] {formatSec(trimEnd)}</span>
                </div>
              </div>

              {/* Scrubber Range with Double-Overlay (Dialogue Window & Cut Window) */}
              <div
                style={{
                  position: 'relative',
                  height: '28px',
                  background: '#161b22',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  border: '1px solid #30363d',
                }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickX = e.clientX - rect.left;
                  const ratio = clickX / rect.width;
                  const targetTime = ratio * (duration || 1);
                  if (videoRef.current) {
                    videoRef.current.currentTime = targetTime;
                  }
                }}
                title="Click anywhere to seek video playhead"
              >
                {/* 1. Subtitle Spoken Dialogue Window (Amber bar) */}
                {duration > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${(subStartSec / duration) * 100}%`,
                      width: `${Math.max(0.5, ((subEndSec - subStartSec) / duration) * 100)}%`,
                      top: '2px',
                      bottom: '2px',
                      background: 'rgba(234, 179, 8, 0.25)',
                      borderTop: '2px dashed #eab308',
                      borderBottom: '2px dashed #eab308',
                      zIndex: 1,
                      pointerEvents: 'none',
                    }}
                    title={`Dialogue Audio: ${formatSec(subStartSec)} - ${formatSec(subEndSec)}`}
                  />
                )}

                {/* 2. Trimmed Cut Window Highlight (Purple bar with cyan start & red end borders) */}
                {duration > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${(trimStart / duration) * 100}%`,
                      width: `${Math.max(1, ((trimEnd - trimStart) / duration) * 100)}%`,
                      top: 0,
                      bottom: 0,
                      background: 'rgba(168, 85, 247, 0.4)',
                      borderLeft: '3px solid #38bdf8',
                      borderRight: '3px solid #f85149',
                      zIndex: 2,
                    }}
                  />
                )}

                {/* 3. Current Playhead Cursor */}
                {duration > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${(currentTime / duration) * 100}%`,
                      top: 0,
                      bottom: 0,
                      width: '2px',
                      background: '#ffffff',
                      boxShadow: '0 0 8px rgba(255, 255, 255, 1)',
                      zIndex: 3,
                    }}
                  />
                )}
              </div>
            </div>

            {/* Easy-Cropping Quick Control Toolbar (Clean, No -1/+1 Step Clutter) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              {/* START CUT CONTROL */}
              <button
                type="button"
                className="action-pill-btn"
                style={{
                  color: '#38bdf8',
                  borderColor: 'rgba(56, 189, 248, 0.4)',
                  padding: '7px 14px',
                  fontWeight: '700',
                }}
                onClick={handleSetStartToCurrent}
                title="Set In-Point to current video time (Shortcut: Ctrl + S)"
              >
                <span>Set Start [ (Ctrl+S)</span>
              </button>

              {/* CENTER PLAYBACK & PREVIEW CONTROLS */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="action-pill-btn"
                  style={{
                    color: isPreviewing ? '#ffffff' : '#00e5ff',
                    borderColor: 'rgba(0, 229, 255, 0.5)',
                    background: isPreviewing ? 'rgba(0, 229, 255, 0.25)' : undefined,
                    padding: '7px 14px',
                    fontWeight: '700',
                  }}
                  onClick={handlePreviewClip}
                  title="Play only the selected trimmed range (trimStart → trimEnd) (Shortcut: P)"
                >
                  {isPreviewing ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                  <span>{isPreviewing ? 'Previewing...' : 'Preview Clip (P)'}</span>
                </button>

                <button
                  type="button"
                  className={`action-pill-btn ${isLoopingClip ? 'pill-active' : ''}`}
                  onClick={() => setIsLoopingClip(!isLoopingClip)}
                  title="Loop clip playback continuously"
                >
                  <RefreshCw size={13} />
                  <span>{isLoopingClip ? 'Looping On' : 'Loop'}</span>
                </button>

                <button
                  type="button"
                  className="action-pill-btn"
                  style={{ color: '#eab308', borderColor: 'rgba(234, 179, 8, 0.4)' }}
                  onClick={handleSnapToSubtitle}
                  title="Trim points ko dialogue ke exact start aur end time par set karta hai"
                >
                  <Zap size={13} />
                  <span>Snap Dialogue</span>
                </button>
              </div>

              {/* END CUT CONTROL */}
              <button
                type="button"
                className="action-pill-btn"
                style={{
                  color: '#f85149',
                  borderColor: 'rgba(248, 81, 73, 0.4)',
                  padding: '7px 14px',
                  fontWeight: '700',
                }}
                onClick={handleSetEndToCurrent}
                title="Set Out-Point to current video time (Shortcut: Ctrl + E)"
              >
                <span>Set End ] (Ctrl+E)</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3. PRIMARY ACTION: SAME BUTTON LOCK / UNLOCK TOGGLE */}
        <div style={{ marginTop: '14px' }}>
          <button
            type="button"
            className={`bind-main-btn ${
              isCurrentLineLocked ? 'bind-btn-locked' : 'bind-btn-primary'
            }`}
            onClick={handleToggleLockClip}
            style={{
              width: '100%',
              background: isCurrentLineLocked
                ? '#10B981'
                : 'linear-gradient(135deg, #a855f7, #6366f1)',
            }}
            title={isCurrentLineLocked ? 'Click to unlock clip (Shortcut: L)' : 'Click to lock clip (Shortcut: L)'}
          >
            {isCurrentLineLocked ? (
              <>
                <CheckCircle2 size={18} />
                <span>
                  ✓ Video Clip Locked ({currentLine.boundClip?.durationSec || clipDuration}s) — Click to Unlock (L)
                </span>
              </>
            ) : (
              <>
                <Lock size={18} />
                <span>Lock Video Clip ({clipDuration}s) to Line {displayLineNum} (Shortcut: L)</span>
              </>
            )}
          </button>

          {/* VISUAL CONFIRMATION ROW BELOW BUTTON */}
          <div
            style={{
              marginTop: '8px',
              textAlign: 'center',
              fontSize: '12.5px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            {isCurrentLineLocked ? (
              <span style={{ color: '#10b981' }}>
                ✓ Line {displayLineNum} Locked: [{currentLine.boundClip.formattedStart} → {currentLine.boundClip.formattedEnd}] ({currentLine.boundClip.durationSec}s)
              </span>
            ) : (
              <span style={{ color: '#94a3b8' }}>
                ○ Line {displayLineNum}: Is line ke liye abhi koi clip lock nahi hui hai (No clip locked)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 4. KEYBOARD SHORTCUTS MODAL / POPUP */}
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
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#8b949e',
                  cursor: 'pointer',
                  padding: '4px',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Set Start Time (In-Point)</span>
                <kbd style={kbdStyle}>Ctrl + S</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Set End Time (Out-Point)</span>
                <kbd style={kbdStyle}>Ctrl + E</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Seek Video ±0.5s</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <kbd style={kbdStyle}>←</kbd>
                  <kbd style={kbdStyle}>→</kbd>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Previous / Next Line</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <kbd style={kbdStyle}>Ctrl + ←</kbd>
                  <kbd style={kbdStyle}>Ctrl + →</kbd>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Play / Pause Video</span>
                <kbd style={kbdStyle}>Space</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Preview Selected Clip</span>
                <kbd style={kbdStyle}>P</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#c9d1d9' }}>Lock / Unlock Clip to Line</span>
                <kbd style={kbdStyle}>L</kbd>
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
