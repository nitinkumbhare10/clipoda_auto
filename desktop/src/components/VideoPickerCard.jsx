import React, { useRef } from 'react';
import { Video, FileText, Clipboard, Zap, Plus, Minus, Sparkles, CheckCircle2, Loader2 } from 'lucide-react';

export function VideoPickerCard({
  videoFile,
  videoName,
  onSelectVideo,
  subtitleContent,
  subtitleFileName,
  onSelectSubtitleFile,
  onOpenPasteModal,
  fps,
  onChangeFps,
  isProcessing,
  processProgress,
  onStartExtract,
}) {
  const videoInputRef = useRef(null);
  const subtitleInputRef = useRef(null);

  const handleVideoFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      onSelectVideo(e.target.files[0]);
    }
  };

  const handleSubtitleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        onSelectSubtitleFile(file.name, evt.target.result);
      };
      reader.readAsText(file, 'utf-8');
    }
  };

  const handleNativeVideoPick = async () => {
    if (window.electronAPI?.openVideoDialog) {
      const res = await window.electronAPI.openVideoDialog();
      if (res) {
        onSelectVideo(res);
      }
    } else {
      videoInputRef.current?.click();
    }
  };

  const handleNativeSubtitlePick = async () => {
    if (window.electronAPI?.openSubtitleDialog) {
      const res = await window.electronAPI.openSubtitleDialog();
      if (res) {
        onSelectSubtitleFile(res.name, res.content);
      }
    } else {
      subtitleInputRef.current?.click();
    }
  };

  // Drag and drop support
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      for (const file of e.dataTransfer.files) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv'].includes(ext)) {
          onSelectVideo(file);
        } else if (['srt', 'vtt', 'txt'].includes(ext)) {
          const reader = new FileReader();
          reader.onload = (evt) => {
            onSelectSubtitleFile(file.name, evt.target.result);
          };
          reader.readAsText(file, 'utf-8');
        }
      }
    }
  };

  const isReady = videoFile && subtitleContent && !isProcessing;

  return (
    <div className="input-card" onDragOver={handleDragOver} onDrop={handleDrop}>
      {/* Hidden HTML file inputs for browser fallback */}
      <input
        type="file"
        ref={videoInputRef}
        onChange={handleVideoFileChange}
        accept="video/*"
        style={{ display: 'none' }}
      />
      <input
        type="file"
        ref={subtitleInputRef}
        onChange={handleSubtitleFileChange}
        accept=".srt,.vtt,.txt,text/plain"
        style={{ display: 'none' }}
      />

      {/* 1. Video Selection */}
      <div
        className={`minimal-picker ${videoFile ? 'picker-selected' : ''}`}
        onClick={handleNativeVideoPick}
      >
        <Video size={20} className="picker-icon" />
        <span className="picker-text">
          {videoFile ? videoName : 'Select or Drop Video (MP4, MKV, WebM, MOV)'}
        </span>
        {videoFile && <CheckCircle2 size={18} className="check-icon" />}
      </div>

      {/* 2. Subtitle Selection */}
      <div className="subtitle-row">
        <div
          className={`minimal-picker ${subtitleContent ? 'picker-selected' : ''}`}
          style={{ flex: 1 }}
          onClick={handleNativeSubtitlePick}
        >
          <FileText size={20} className="picker-icon" />
          <span className="picker-text">
            {subtitleFileName || (subtitleContent ? 'Subtitles / Script Loaded' : 'Select or Drop Subtitles (.srt, .vtt, .txt)')}
          </span>
          {subtitleContent && <CheckCircle2 size={18} className="check-icon" />}
        </div>

        <button
          type="button"
          className="minimal-paste-btn"
          onClick={onOpenPasteModal}
        >
          <Clipboard size={16} />
          <span>Paste</span>
        </button>
      </div>

      {/* 3. Rate Stepper (1 to 5 shots/sec) */}
      <div className="stepper-container">
        <div className="stepper-label-row">
          <Zap size={18} className="stepper-icon" />
          <span className="stepper-label">Rate</span>
        </div>

        <div className="stepper-controls">
          <button
            type="button"
            className="step-btn"
            disabled={fps <= 1}
            onClick={() => onChangeFps(Math.max(1, fps - 1))}
          >
            <Minus size={16} />
          </button>

          <div className="step-value-badge">
            <span className="step-value-number">{fps}</span>
            <span className="step-value-unit">/ s</span>
          </div>

          <button
            type="button"
            className="step-btn"
            disabled={fps >= 5}
            onClick={() => onChangeFps(Math.min(5, fps + 1))}
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Live Progress Box during extraction */}
      {isProcessing && processProgress && (
        <div className="progress-box">
          <Loader2 size={20} className="spin progress-spinner" />
          <div className="progress-info">
            <div className="progress-header">
              <span className="progress-text">Extracting screenshots ({processProgress.percent}%)</span>
              <span className="progress-counter">
                {processProgress.currentShot ? `Shot ${processProgress.currentShot} of ${processProgress.totalShots}` : ''}
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${processProgress.percent}%` }}
              />
            </div>
            <span className="progress-subtext">
              Processing line {processProgress.currentLine} of {processProgress.totalLines}
            </span>
          </div>
        </div>
      )}

      {/* Action Button: Extract */}
      <button
        type="button"
        className="start-btn"
        disabled={!isReady}
        onClick={onStartExtract}
      >
        {isProcessing ? (
          <>
            <Loader2 size={18} className="spin" />
            <span>Extracting...</span>
          </>
        ) : (
          <>
            <Sparkles size={18} />
            <span>Extract</span>
          </>
        )}
      </button>
    </div>
  );
}
