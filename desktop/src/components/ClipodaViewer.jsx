import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  RefreshCw,
  PlayCircle,
  ArrowLeft,
  ArrowRight,
  Maximize2,
  X,
  Lock,
  Unlock,
  CheckCircle2,
  Archive,
  Image as ImageIcon,
  Bookmark,
  Sparkles,
  Key,
} from 'lucide-react';
import { VideoFrameExtractor } from '../services/frameExtractor';

export function ClipodaViewer({
  lines,
  allFrames = [],
  activeLineIndex,
  onSelectLine,
  onBindFrameToLine,
  videoName,
  onResetProject,
  onSaveProject,
  onStartAutoMatch,
  isMatching = false,
  matchProgress = null,
  onUndo,
  canUndo = false,
  aspectRatio = 16 / 9,
}) {
  const currentLine = lines[activeLineIndex] || lines[0];

  // Currently previewed frame index in allFrames
  const [previewFrameIndex, setPreviewFrameIndex] = useState(0);
  const [fullscreenImage, setFullscreenImage] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');

  const filmstripRef = useRef(null);

  // Sync preview frame when active line changes
  useEffect(() => {
    if (currentLine?.boundFrame) {
      const idx = allFrames.findIndex((f) => f.id === currentLine.boundFrame?.id);
      if (idx !== -1) {
        setPreviewFrameIndex(idx);
        scrollToThumbnail(idx);
      }
    } else if (currentLine?.startTimeMs !== undefined && allFrames.length > 0) {
      const targetTime = currentLine.startTimeMs;
      let closestIdx = 0;
      let minDiff = Math.abs(allFrames[0].timeMs - targetTime);
      for (let i = 1; i < allFrames.length; i++) {
        const diff = Math.abs(allFrames[i].timeMs - targetTime);
        if (diff < minDiff) {
          minDiff = diff;
          closestIdx = i;
        }
      }
      setPreviewFrameIndex(closestIdx);
      scrollToThumbnail(closestIdx);
    }
  }, [activeLineIndex]);

  const scrollToThumbnail = (idx) => {
    if (filmstripRef.current) {
      const el = filmstripRef.current.children[idx];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  };

  const currentPreviewFrame = allFrames[previewFrameIndex] || allFrames[0];
  const isCurrentFrameBound =
    currentLine?.boundFrame && currentLine.boundFrame.id === currentPreviewFrame?.id;

  const boundToOtherLine = lines.find(
    (l) => l.index !== activeLineIndex && l.boundFrame?.id === currentPreviewFrame?.id
  );

  const handleToggleBind = () => {
    if (!currentPreviewFrame) return;

    if (isCurrentFrameBound) {
      onBindFrameToLine(activeLineIndex, null);
    } else {
      onBindFrameToLine(activeLineIndex, currentPreviewFrame);
      if (activeLineIndex < lines.length - 1) {
        setTimeout(() => {
          onSelectLine(activeLineIndex + 1);
        }, 150);
      }
    }
  };

  const handlePrevFrame = () => {
    if (previewFrameIndex > 0) {
      const newIdx = previewFrameIndex - 1;
      setPreviewFrameIndex(newIdx);
      scrollToThumbnail(newIdx);
    }
  };

  const handleNextFrame = () => {
    if (previewFrameIndex < allFrames.length - 1) {
      const newIdx = previewFrameIndex + 1;
      setPreviewFrameIndex(newIdx);
      scrollToThumbnail(newIdx);
    }
  };

  const handleExportBoundZip = async () => {
    const boundCount = lines.filter((l) => !!l.boundFrame?.uri).length;
    if (boundCount === 0) {
      alert('Please lock at least one screenshot to a line first.');
      return;
    }

    setIsExporting(true);
    setExportProgress('Compressing bound screenshots into ZIP...');

    try {
      const result = await VideoFrameExtractor.exportBoundScreenshotsZip(lines, videoName);
      if (result && !result.canceled) {
        alert(`Success! ${boundCount} screenshots exported in sequence (1.jpg, 2.jpg...).`);
      }
    } catch (err) {
      alert(`Export Error: ${err.message}`);
    } finally {
      setIsExporting(false);
      setExportProgress('');
    }
  };

  if (!currentLine || allFrames.length === 0) return null;

  const isFirstLine = activeLineIndex === 0;
  const isLastLine = activeLineIndex === lines.length - 1;

  const boundCount = lines.filter((l) => !!l.boundFrame?.uri).length;
  const isAllLocked = lines.length > 0 && boundCount === lines.length;

  return (
    <div className="viewer-container">
      {/* 1. TOP: Active Line Dialogue Card */}
      <div className="dialogue-box">
        <div className="dialogue-header">
          <div className="dialogue-header-left">
            <MessageSquare size={16} className="cyan-text" />
            <span className="dialogue-meta-text">
              Line {activeLineIndex + 1} of {lines.length}
            </span>

            {currentLine.boundFrame ? (
              <span className="bound-tag bound-tag-locked">
                <CheckCircle2 size={12} />
                Shot #{currentLine.boundFrame.index + 1}
              </span>
            ) : (
              <span className="bound-tag bound-tag-unassigned">
                Unassigned
              </span>
            )}
          </div>

          <div className="dialogue-header-actions">
            {onStartAutoMatch && (
              <button
                type="button"
                className="action-pill-btn"
                style={{
                  color: '#d8b4fe',
                  borderColor: 'rgba(168, 85, 247, 0.5)',
                  background: 'rgba(168, 85, 247, 0.12)',
                  fontWeight: '700',
                }}
                disabled={isMatching}
                onClick={onStartAutoMatch}
                title="Whisper + TwelveLabs auto-match: lock ≥85%, review 65–84%"
              >
                <Sparkles size={13} />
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
                <RefreshCw size={13} />
                <span>Undo</span>
              </button>
            )}

            <button
              type="button"
              className={`action-save-btn ${isAllLocked ? 'btn-save-green' : 'btn-save-red'}`}
              disabled={isExporting || boundCount === 0}
              onClick={handleExportBoundZip}
              title="Save all locked screenshots as a sequential ZIP (1.jpg, 2.jpg...)"
            >
              <Archive size={14} />
              <span>Save Locked Screenshots ({boundCount}/{lines.length})</span>
            </button>



            {onSaveProject && (
              <button
                type="button"
                className="action-pill-btn"
                style={{ color: '#10B981', borderColor: 'rgba(16, 185, 129, 0.4)' }}
                onClick={onSaveProject}
                title="Save project locally"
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
                title="Load another video and script"
              >
                <RefreshCw size={13} />
                <span>New</span>
              </button>
            )}
          </div>
        </div>

        {isMatching && matchProgress && (
          <div
            style={{
              background: 'rgba(13, 17, 23, 0.95)',
              border: '1px solid rgba(0, 229, 255, 0.4)',
              borderRadius: '8px',
              padding: '10px 14px',
              marginTop: '10px',
              marginBottom: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={16} color="#00e5ff" />
              <span style={{ fontSize: '13px', color: '#f0f6fc', fontWeight: '500' }}>
                {matchProgress.message || 'AI Semantic Matching in progress...'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '150px' }}>
              <div
                style={{
                  flex: 1,
                  height: '6px',
                  background: '#21262d',
                  borderRadius: '3px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${matchProgress.percent || 10}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #00e5ff, #a855f7)',
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
              <span style={{ fontSize: '12px', color: '#8b949e', fontWeight: '600' }}>
                {matchProgress.percent || 0}%
              </span>
            </div>
          </div>
        )}

        <p className="dialogue-text">"{currentLine.text}"</p>
      </div>

      {/* 2. MIDDLE: Dynamic Canvas with Frame Preview */}
      <div className="canvas-card">
        <div
          className="image-wrapper"
          style={{
            aspectRatio: aspectRatio || '16 / 9',
            maxHeight: '440px',
          }}
          onDoubleClick={() => currentPreviewFrame?.uri && setFullscreenImage(currentPreviewFrame.uri)}
        >
          {currentPreviewFrame?.uri ? (
            <>
              <img
                src={currentPreviewFrame.uri}
                alt={`Shot ${previewFrameIndex + 1}`}
                className="frame-image"
              />

              {/* Overlay: Current Shot count and timestamp */}
              <div className="shot-index-overlay">
                Shot {previewFrameIndex + 1} of {allFrames.length}
              </div>

              <div className="timestamp-overlay">
                <PlayCircle size={13} style={{ marginRight: '4px' }} />
                <span>{currentPreviewFrame.formattedTime}</span>
              </div>

              {/* Bound Indicator Overlay */}
              {isCurrentFrameBound && (
                <div className="bound-canvas-overlay">
                  <CheckCircle2 size={13} style={{ marginRight: '4px' }} />
                  <span>Bound to Line {activeLineIndex + 1}</span>
                </div>
              )}

              {boundToOtherLine && !isCurrentFrameBound && (
                <div className="bound-canvas-overlay other-line">
                  <span>Also on Line {boundToOtherLine.index + 1}</span>
                </div>
              )}

              {/* Hover Fullscreen button */}
              <button
                type="button"
                className="fullscreen-peek-btn"
                onClick={() => setFullscreenImage(currentPreviewFrame.uri)}
                title="Fullscreen (or double click)"
              >
                <Maximize2 size={16} />
              </button>

              {/* Step arrows on canvas */}
              {previewFrameIndex > 0 && (
                <button
                  type="button"
                  className="canvas-arrow-btn canvas-arrow-left"
                  onClick={handlePrevFrame}
                >
                  <ArrowLeft size={18} />
                </button>
              )}

              {previewFrameIndex < allFrames.length - 1 && (
                <button
                  type="button"
                  className="canvas-arrow-btn canvas-arrow-right"
                  onClick={handleNextFrame}
                >
                  <ArrowRight size={18} />
                </button>
              )}
            </>
          ) : (
            <div className="placeholder-box">
              <ImageIcon size={40} className="text-muted" />
              <p className="placeholder-text">Loading screenshot...</p>
            </div>
          )}
        </div>

        {/* 3. Horizontal Filmstrip Carousel of ALL Extracted Frames */}
        <div className="filmstrip-section">
          <div className="filmstrip-header">
            <span className="filmstrip-title">All Video Frames ({allFrames.length})</span>
            <span className="filmstrip-hint">Click any frame to preview, then lock</span>
          </div>

          <div className="filmstrip-scroll" ref={filmstripRef}>
            {allFrames.map((frame, idx) => {
              const isSelected = idx === previewFrameIndex;
              const boundLine = lines.find((l) => l.boundFrame?.id === frame.id);
              const isBoundToCurrent = currentLine?.boundFrame?.id === frame.id;

              return (
                <div
                  key={frame.id}
                  className={`filmstrip-thumb ${isSelected ? 'thumb-selected' : ''} ${
                    isBoundToCurrent ? 'thumb-bound-current' : boundLine ? 'thumb-bound-other' : ''
                  }`}
                  onClick={() => {
                    setPreviewFrameIndex(idx);
                    scrollToThumbnail(idx);
                  }}
                >
                  <img src={frame.uri} alt={`Shot ${idx + 1}`} />
                  {boundLine && (
                    <div
                      className={`thumb-badge-number ${
                        boundLine.index === activeLineIndex ? 'badge-current' : 'badge-other'
                      }`}
                    >
                      {boundLine.index + 1}
                    </div>
                  )}
                  <span className="thumb-time">{frame.formattedTime}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Action: BIND / LOCK TO ACTIVE LINE */}
        <div className="bind-action-row">
          <button
            type="button"
            className={`bind-main-btn ${isCurrentFrameBound ? 'bind-btn-locked' : 'bind-btn-primary'}`}
            onClick={handleToggleBind}
          >
            {isCurrentFrameBound ? (
              <>
                <CheckCircle2 size={18} />
                <span>✓ Locked (Click to Unlock)</span>
              </>
            ) : (
              <>
                <Lock size={18} />
                <span>Lock Screenshot</span>
              </>
            )}
          </button>
        </div>

        {/* 5. BOTTOM: Line Navigation */}
        <div className="line-nav-row">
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

      {/* Fullscreen Double-Click Modal */}
      {fullscreenImage && (
        <div className="fullscreen-modal-overlay" onClick={() => setFullscreenImage(null)}>
          <button
            type="button"
            className="fullscreen-close-btn"
            onClick={() => setFullscreenImage(null)}
          >
            <X size={32} />
          </button>
          <img
            src={fullscreenImage}
            alt="Fullscreen capture"
            className="fullscreen-image"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
