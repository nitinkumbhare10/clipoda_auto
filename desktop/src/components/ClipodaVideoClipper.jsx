import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Film,
  Scissors,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Lock,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  RefreshCw,
  FolderOpen,
  Volume2,
  VolumeX,
  FastForward,
  Sparkles,
  Zap,
  Sliders,
  Check,
  Download,
  Loader2,
} from 'lucide-react';

export function ClipodaVideoClipper({
  project,
  lines,
  activeLineIndex,
  onSelectLine,
  onBindClipToLine,
  onAutoTrimAll,
  onResetProject,
  onSaveProject,
  onExportVideoClips,
  isExporting,
  exportProgress,
}) {
  const currentLine = lines[activeLineIndex] || lines[0];

  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isLoopingClip, setIsLoopingClip] = useState(false);

  // Active trim points for the current line (in seconds)
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(3);

  // Video source URL
  const videoSourceUrl = useMemo(() => {
    if (project?.videoFile?.fileUrl) return project.videoFile.fileUrl;
    if (project?.videoFile?.path) return `file://${project.videoFile.path}`;
    if (project?.videoFile && typeof project.videoFile.slice === 'function') {
      return URL.createObjectURL(project.videoFile);
    }
    return '';
  }, [project?.videoFile]);

  // Sync trim points when activeLineIndex changes or currentLine changes
  useEffect(() => {
    if (!currentLine) return;

    if (currentLine.boundClip) {
      setTrimStart(currentLine.boundClip.startSec);
      setTrimEnd(currentLine.boundClip.endSec);
      if (videoRef.current) {
        videoRef.current.currentTime = currentLine.boundClip.startSec;
      }
    } else {
      // Auto-snap to subtitle dialogue timestamp
      const subStartSec = Math.max(0, (currentLine.startTimeMs || 0) / 1000);
      const subEndSec = Math.max(
        subStartSec + 0.5,
        (currentLine.endTimeMs || (currentLine.startTimeMs || 0) + 2500) / 1000
      );
      setTrimStart(subStartSec);
      setTrimEnd(subEndSec);
      if (videoRef.current) {
        videoRef.current.currentTime = subStartSec;
      }
    }
  }, [activeLineIndex, currentLine?.id]);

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
    } else {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  // Preview trimmed clip (plays from trimStart to trimEnd)
  const handlePreviewClip = () => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = trimStart;
    videoRef.current.play().catch(() => {});
    setIsPlaying(true);

    const checkInterval = setInterval(() => {
      if (!videoRef.current) {
        clearInterval(checkInterval);
        return;
      }
      if (videoRef.current.currentTime >= trimEnd) {
        videoRef.current.pause();
        setIsPlaying(false);
        clearInterval(checkInterval);
      }
    }, 50);
  };

  // Format seconds to HH:MM:SS.mmm or MM:SS.m
  const formatSec = (secs, precision = 1) => {
    if (isNaN(secs) || secs < 0) return '00:00.0';
    const totalSecs = Math.floor(secs);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    const frac = Math.floor((secs - totalSecs) * 10);
    const pad = (n) => n.toString().padStart(2, '0');
    return `${pad(m)}:${pad(s)}.${frac}`;
  };

  // Trimming Actions
  const handleSetStartToCurrent = () => {
    const newStart = Math.min(currentTime, trimEnd - 0.2);
    setTrimStart(newStart);
  };

  const handleSetEndToCurrent = () => {
    const newEnd = Math.max(currentTime, trimStart + 0.2);
    setTrimEnd(newEnd);
  };

  const handleSnapToSubtitle = () => {
    if (!currentLine) return;
    const s = Math.max(0, (currentLine.startTimeMs || 0) / 1000);
    const e = Math.max(s + 0.5, (currentLine.endTimeMs || (currentLine.startTimeMs || 0) + 2500) / 1000);
    setTrimStart(s);
    setTrimEnd(e);
    if (videoRef.current) {
      videoRef.current.currentTime = s;
    }
  };

  const handleNudgeStart = (delta) => {
    const newStart = Math.max(0, Math.min(trimEnd - 0.2, trimStart + delta));
    setTrimStart(Number(newStart.toFixed(2)));
    if (videoRef.current) videoRef.current.currentTime = newStart;
  };

  const handleNudgeEnd = (delta) => {
    const newEnd = Math.max(trimStart + 0.2, Math.min(duration || 999999, trimEnd + delta));
    setTrimEnd(Number(newEnd.toFixed(2)));
    if (videoRef.current) videoRef.current.currentTime = newEnd;
  };

  // Lock / Unlock Video Clip to Active Line
  const isCurrentLineLocked = Boolean(currentLine?.boundClip);

  const handleToggleLockClip = () => {
    if (!currentLine) return;

    if (isCurrentLineLocked) {
      onBindClipToLine(activeLineIndex, null);
    } else {
      const boundClip = {
        startSec: Number(trimStart.toFixed(2)),
        endSec: Number(trimEnd.toFixed(2)),
        formattedStart: formatSec(trimStart),
        formattedEnd: formatSec(trimEnd),
        durationSec: Number((trimEnd - trimStart).toFixed(2)),
      };
      onBindClipToLine(activeLineIndex, boundClip);

      // Auto-advance to next line for fast flow
      if (activeLineIndex < lines.length - 1) {
        setTimeout(() => {
          onSelectLine(activeLineIndex + 1);
        }, 180);
      }
    }
  };

  // Keyboard Shortcuts for professional editing (I/O, Space, Left/Right)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't intercept if user is typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === '[' || e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        handleSetStartToCurrent();
      } else if (e.key === ']' || e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        handleSetEndToCurrent();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handlePreviewClip();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleToggleLockClip();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const boundCount = lines.filter((l) => !!l.boundClip).length;
  const isFirstLine = activeLineIndex === 0;
  const isLastLine = activeLineIndex === lines.length - 1;
  const clipDuration = Math.max(0, trimEnd - trimStart).toFixed(2);

  return (
    <div className="viewer-container">
      {/* 1. TOP HEADER & TOOLBAR */}
      <div className="viewer-header-card">
        <div className="header-meta-row">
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
            </div>
            <div className="line-counter-row">
              <span className="line-pill">
                Line {activeLineIndex + 1} of {lines.length}
              </span>
              <span className="time-pill">
                {currentLine.formattedStart} → {currentLine.formattedEnd}
              </span>
            </div>
          </div>

          {/* Right Toolbar Actions */}
          <div className="header-actions-group">
            <button
              type="button"
              className={`action-save-btn ${
                boundCount === lines.length && boundCount > 0 ? 'btn-save-green' : 'btn-save-red'
              }`}
              disabled={isExporting || boundCount === 0}
              onClick={onExportVideoClips}
              title="Cut and export all locked video clips as sequential MP4 files (1.mp4, 2.mp4...)"
            >
              <Scissors size={14} />
              <span>Export Video Clips ({boundCount}/{lines.length})</span>
            </button>

            {onAutoTrimAll && (
              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#00e5ff', borderColor: 'rgba(0, 229, 255, 0.4)' }}
                onClick={onAutoTrimAll}
                title="Automatically set & lock all lines to their exact dialogue subtitle window"
              >
                <Zap size={13} />
                <span>Auto-Trim All</span>
              </button>
            )}

            {onSaveProject && (
              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#10B981', borderColor: 'rgba(168, 185, 129, 0.4)' }}
                onClick={onSaveProject}
                title="Save video clipping project locally"
              >
                <Bookmark size={13} />
                <span>Save</span>
              </button>
            )}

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
        <p className="dialogue-text">"{currentLine.text}"</p>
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
              <div className="bound-canvas-overlay" style={{ background: 'rgba(16, 185, 129, 0.9)' }}>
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
                background: 'rgba(0, 0, 0, 0.75)',
                color: '#f0f6fc',
                fontSize: '12px',
                fontWeight: '600',
                fontFamily: 'monospace',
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
            {/* Timeline track with Trim Range Highlighting */}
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
                <span style={{ color: '#38bdf8', fontWeight: '700' }}>
                  START [ {formatSec(trimStart)}
                </span>
                <span
                  style={{
                    background: 'rgba(168, 85, 247, 0.15)',
                    color: '#c084fc',
                    padding: '2px 8px',
                    borderRadius: '8px',
                    fontWeight: '700',
                  }}
                >
                  CLIP DURATION: {clipDuration}s
                </span>
                <span style={{ color: '#f85149', fontWeight: '700' }}>
                  END ] {formatSec(trimEnd)}
                </span>
              </div>

              {/* Scrubber Range */}
              <div
                style={{
                  position: 'relative',
                  height: '24px',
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
              >
                {/* Trimmed Window Highlight */}
                {duration > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${(trimStart / duration) * 100}%`,
                      width: `${Math.max(1, ((trimEnd - trimStart) / duration) * 100)}%`,
                      top: 0,
                      bottom: 0,
                      background: 'rgba(168, 85, 247, 0.35)',
                      borderLeft: '3px solid #38bdf8',
                      borderRight: '3px solid #f85149',
                    }}
                  />
                )}

                {/* Current Playhead Cursor */}
                {duration > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${(currentTime / duration) * 100}%`,
                      top: 0,
                      bottom: 0,
                      width: '2px',
                      background: '#ffffff',
                      boxShadow: '0 0 6px rgba(255, 255, 255, 0.8)',
                    }}
                  />
                )}
              </div>
            </div>

            {/* Easy-Cropping Quick Control Toolbar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              {/* START CUT CONTROLS */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  className="action-pill-btn"
                  style={{
                    color: '#38bdf8',
                    borderColor: 'rgba(56, 189, 248, 0.4)',
                    padding: '6px 10px',
                    fontWeight: '700',
                  }}
                  onClick={handleSetStartToCurrent}
                  title="Set In-Point to current video time (Shortcut: [ or I)"
                >
                  <span>Set Start [</span>
                </button>

                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '28px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeStart(-1)}
                  title="-1.0 second"
                >
                  -1s
                </button>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '32px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeStart(-0.2)}
                  title="-0.2 seconds"
                >
                  -0.2
                </button>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '32px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeStart(0.2)}
                  title="+0.2 seconds"
                >
                  +0.2
                </button>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '28px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeStart(1)}
                  title="+1.0 second"
                >
                  +1s
                </button>
              </div>

              {/* CENTER PLAYBACK & PREVIEW CONTROLS */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  className="action-pill-btn"
                  style={{
                    color: '#00e5ff',
                    borderColor: 'rgba(0, 229, 255, 0.4)',
                    padding: '6px 12px',
                    fontWeight: '700',
                  }}
                  onClick={handlePreviewClip}
                  title="Play only the selected clip range (Shortcut: P)"
                >
                  <Play size={13} />
                  <span>Preview Clip</span>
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
                  onClick={handleSnapToSubtitle}
                  title="Reset In/Out points to the exact subtitle dialogue timing"
                >
                  <Zap size={13} />
                  <span>Snap Dialogue</span>
                </button>
              </div>

              {/* END CUT CONTROLS */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '28px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeEnd(-1)}
                  title="-1.0 second"
                >
                  -1s
                </button>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '32px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeEnd(-0.2)}
                  title="-0.2 seconds"
                >
                  -0.2
                </button>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '32px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeEnd(0.2)}
                  title="+0.2 seconds"
                >
                  +0.2
                </button>
                <button
                  type="button"
                  className="step-btn"
                  style={{ width: '28px', height: '28px', fontSize: '11px' }}
                  onClick={() => handleNudgeEnd(1)}
                  title="+1.0 second"
                >
                  +1s
                </button>

                <button
                  type="button"
                  className="action-pill-btn"
                  style={{
                    color: '#f85149',
                    borderColor: 'rgba(248, 81, 73, 0.4)',
                    padding: '6px 10px',
                    fontWeight: '700',
                  }}
                  onClick={handleSetEndToCurrent}
                  title="Set Out-Point to current video time (Shortcut: ] or O)"
                >
                  <span>Set End ]</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 3. PRIMARY ACTION: LOCK VIDEO CLIP TO LINE */}
        <div className="bind-action-row" style={{ marginTop: '14px' }}>
          <button
            type="button"
            className={`bind-main-btn ${
              isCurrentLineLocked ? 'bind-btn-locked' : 'bind-btn-primary'
            }`}
            onClick={handleToggleLockClip}
            style={{
              background: isCurrentLineLocked
                ? '#10B981'
                : 'linear-gradient(135deg, #a855f7, #6366f1)',
            }}
          >
            {isCurrentLineLocked ? (
              <>
                <CheckCircle2 size={18} />
                <span>
                  ✓ Video Clip Locked ({currentLine.boundClip?.durationSec || clipDuration}s) — Click to Unlock
                </span>
              </>
            ) : (
              <>
                <Lock size={18} />
                <span>Lock Video Clip ({clipDuration}s) to Line {activeLineIndex + 1}</span>
              </>
            )}
          </button>
        </div>

        {/* 4. BOTTOM: Line Navigation */}
        <div className="line-nav-row" style={{ marginTop: '12px' }}>
          <button
            type="button"
            className="line-nav-btn btn-secondary"
            disabled={isFirstLine}
            onClick={() => onSelectLine(activeLineIndex - 1)}
          >
            <ArrowLeft size={16} />
            <span>Previous Line</span>
          </button>

          <button
            type="button"
            className="line-nav-btn btn-primary"
            disabled={isLastLine}
            onClick={() => onSelectLine(activeLineIndex + 1)}
          >
            <span>Next Line</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
