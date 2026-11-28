import React, { useRef, useState } from 'react';
import {
  Video,
  FileText,
  Clipboard,
  Zap,
  Plus,
  Minus,
  Sparkles,
  CheckCircle2,
  Loader2,
  Scissors,
  Image as ImageIcon,
  Film,
  Play,
} from 'lucide-react';

export function VideoPickerCard({
  appMode = 'video_clips',
  onChangeAppMode,
  videoFile,
  videoName,
  onSelectVideo,
  subtitleContent,
  subtitleFileName,
  onSelectSubtitleFile,
  onOpenPasteModal,
  fps,
  onChangeFps,
  segmentDuration = 5,
  onChangeSegmentDuration,
  isProcessing,
  processProgress,
  onStartExtract,
  onStartVideoClipper,
}) {
  const videoInputRef = useRef(null);
  const subtitleInputRef = useRef(null);
  const [isExtractingSubs, setIsExtractingSubs] = useState(false);

  const validateAndSetSubtitle = (name, text, size = 0) => {
    if (!text) return;
    if (size > 200 * 1024 * 1024 || text.length > 200 * 1024 * 1024) {
      alert(`The selected file "${name}" is too large (${(Math.max(size, text.length) / (1024 * 1024)).toFixed(1)} MB).\n\nMaximum allowed size for subtitle/script files is 200 MB.`);
      return;
    }
    const sample = text.slice(0, 512);
    if (sample.includes('\0') || sample.startsWith('RIFF') || sample.startsWith('ID3')) {
      alert(`The selected file "${name}" is a binary audio/media file (WAV/MP3), not a valid text script or subtitle.\n\nPlease select a text or SRT file.`);
      return;
    }
    onSelectSubtitleFile(name, text);
  };

  const handleVideoFileChange = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (window.electronAPI?.uploadFile && window.electronAPI?.isEngineOnline && !file.path) {
        try {
          const uploaded = await window.electronAPI.uploadFile(file);
          if (uploaded) {
            onSelectVideo(uploaded);
            return;
          }
        } catch (upErr) {
          console.warn('Local engine upload notice:', upErr);
        }
      }
      onSelectVideo(file);
    }
  };

  const handleSubtitleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.size > 200 * 1024 * 1024) {
        alert(`The selected file "${file.name}" is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Subtitle/script files must be text up to 200 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = (evt) => {
        validateAndSetSubtitle(file.name, evt.target.result, file.size);
      };
      reader.readAsText(file, 'utf-8');
    }
  };

  const handleNativeVideoPick = async () => {
    if (window.electronAPI?.isDesktop) {
      const res = await window.electronAPI.openVideoDialog();
      if (res) {
        onSelectVideo(res);
      }
      return;
    }

    if (window.electronAPI?.isEngineOnline && window.electronAPI?.openVideoDialog) {
      try {
        const res = await window.electronAPI.openVideoDialog();
        if (res) {
          onSelectVideo(res);
          return;
        }
      } catch (err) {
        console.warn('Native dialog failed, opening browser file picker:', err);
      }
    }

    // Always open system file manager in browser / Netlify mode
    videoInputRef.current?.click();
  };

  const handleNativeSubtitlePick = async () => {
    if (window.electronAPI?.isDesktop) {
      const res = await window.electronAPI.openSubtitleDialog();
      if (res?.error) {
        alert(res.error);
        return;
      }
      if (res) {
        validateAndSetSubtitle(res.name, res.content);
      }
      return;
    }

    if (window.electronAPI?.isEngineOnline && window.electronAPI?.openSubtitleDialog) {
      try {
        const res = await window.electronAPI.openSubtitleDialog();
        if (res?.error) {
          alert(res.error);
          return;
        }
        if (res) {
          validateAndSetSubtitle(res.name, res.content);
          return;
        }
      } catch (err) {
        console.warn('Native subtitle dialog failed, opening browser file picker:', err);
      }
    }

    // Always open system file manager in browser / Netlify mode
    subtitleInputRef.current?.click();
  };

  // Drag and drop support
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      for (const file of e.dataTransfer.files) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'ts', 'wmv'].includes(ext)) {
          if (window.electronAPI?.uploadFile && window.electronAPI?.isEngineOnline && !file.path) {
            try {
              const uploaded = await window.electronAPI.uploadFile(file);
              if (uploaded) {
                onSelectVideo(uploaded);
                return;
              }
            } catch (err) {
              console.warn('Drop upload notice:', err);
            }
          }
          onSelectVideo(file);
          return;
        } else if (['srt', 'vtt', 'txt', 'ass'].includes(ext)) {
          if (file.size > 200 * 1024 * 1024) {
            alert(`The dropped file "${file.name}" is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Subtitle/script files must be up to 200 MB.`);
            continue;
          }
          const reader = new FileReader();
          reader.onload = (evt) => {
            validateAndSetSubtitle(file.name, evt.target.result, file.size);
          };
          reader.readAsText(file, 'utf-8');
        }
      }
    }
  };

  // For movie video clipper, having the video is enough to start (script is optional)
  const isReady =
    appMode === 'video_clips'
      ? Boolean(videoFile) && !isProcessing
      : Boolean(videoFile && subtitleContent) && !isProcessing;

  return (
    <div className="input-card" onDragOver={handleDragOver} onDrop={handleDrop}>
      {/* Hidden HTML file inputs for browser fallback */}
      <input
        type="file"
        ref={videoInputRef}
        onChange={handleVideoFileChange}
        accept="video/*,.mp4,.mkv,.avi,.mov,.webm,.flv,.ts,.wmv,.m4v"
        style={{ display: 'none' }}
      />
      <input
        type="file"
        ref={subtitleInputRef}
        onChange={handleSubtitleFileChange}
        accept=".srt,.vtt,.txt,.ass,text/plain"
        style={{ display: 'none' }}
      />

      {/* Mode Switcher Tabs */}
      <div className="mode-switcher-container">
        <button
          type="button"
          className={`mode-switcher-tab ${appMode === 'screenshots' ? 'tab-active' : ''}`}
          onClick={() => onChangeAppMode && onChangeAppMode('screenshots')}
        >
          <div className="tab-icon-box">
            <ImageIcon size={18} />
          </div>
          <div className="tab-text-box">
            <span className="tab-title">1. Screenshots Mode</span>
            <span className="tab-desc">Extract frames & lock photos</span>
          </div>
        </button>

        <button
          type="button"
          className={`mode-switcher-tab ${appMode === 'video_clips' ? 'tab-active' : ''}`}
          onClick={() => onChangeAppMode && onChangeAppMode('video_clips')}
        >
          <div className="tab-icon-box tab-icon-purple">
            <Scissors size={18} />
          </div>
          <div className="tab-text-box">
            <span className="tab-title">2. Movie Video Clipper</span>
            <span className="tab-desc">Cut & trim video clips directly</span>
          </div>
        </button>
      </div>

      {/* 1. Video Selection */}
      <div
        className={`minimal-picker ${videoFile ? 'picker-selected' : ''}`}
        onClick={handleNativeVideoPick}
      >
        <Video size={20} className="picker-icon" />
        <span className="picker-text">
          {videoFile
            ? videoName
            : appMode === 'video_clips'
            ? 'Select or Drop Movie / Video (MP4, MKV, WebM, MOV)'
            : 'Select or Drop Video (MP4, MKV, WebM, MOV)'}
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
            {subtitleFileName ||
              (subtitleContent
                ? 'Subtitles / Script Loaded'
                : 'Select or Drop Subtitles (.srt, .vtt, .txt)')}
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

      {/* Auto-Extract Embedded Subtitles Helper Button */}
      {window.electronAPI?.extractSubtitles && videoFile && !subtitleContent && (
        <div style={{ marginTop: '6px', textAlign: 'left' }}>
          <button
            type="button"
            className="action-pill-btn"
            style={{
              padding: '6px 14px',
              fontSize: '12px',
              color: '#38bdf8',
              borderColor: 'rgba(56, 189, 248, 0.4)',
              background: 'rgba(56, 189, 248, 0.1)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: isExtractingSubs ? 'default' : 'pointer',
            }}
            disabled={isExtractingSubs}
            onClick={async () => {
              const filePath = videoFile.path || videoFile.filePath;
              if (!filePath) {
                alert('File path not available for native extraction. Please select via native picker.');
                return;
              }
              setIsExtractingSubs(true);
              try {
                const res = await window.electronAPI.extractSubtitles(filePath);
                if (res?.success && res.content) {
                  validateAndSetSubtitle('Embedded Subtitles (Extracted)', res.content, res.content.length);
                } else {
                  alert(res?.error || 'No embedded subtitles found in this video file. You can still use Movie Clipper or paste your script.');
                }
              } catch (err) {
                alert(`Error extracting subtitles: ${err.message}`);
              } finally {
                setIsExtractingSubs(false);
              }
            }}
          >
            {isExtractingSubs ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
            <span>{isExtractingSubs ? 'Extracting Subtitles from Movie...' : '✨ Auto-Extract Embedded Subtitles from Movie'}</span>
          </button>
        </div>
      )}

      {/* Mode-Specific Options */}
      {appMode === 'screenshots' ? (
        <>
          {/* Rate Stepper (1 to 5 shots/sec) */}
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

          {/* Action Button: Extract Screenshots */}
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
                <span>Extract Screenshots</span>
              </>
            )}
          </button>
        </>
      ) : (
        <>
          {/* Equal Chunk Slices Stepper & Presets */}
          <div className="stepper-container" style={{ borderColor: 'rgba(168, 85, 247, 0.3)' }}>
            <div className="stepper-label-row">
              <Scissors size={18} color="#c084fc" />
              <span className="stepper-label" style={{ color: '#c084fc' }}>Equal Clip Duration</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div className="chunk-presets-group">
                {[5, 10, 15, 20, 30].map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    className={`chunk-preset-btn ${segmentDuration === dur ? 'preset-active' : ''}`}
                    onClick={() => onChangeSegmentDuration && onChangeSegmentDuration(dur)}
                  >
                    {dur}s
                  </button>
                ))}
              </div>

              <div className="stepper-controls">
                <button
                  type="button"
                  className="step-btn"
                  disabled={segmentDuration <= 2}
                  onClick={() => onChangeSegmentDuration && onChangeSegmentDuration(Math.max(2, segmentDuration - 1))}
                  title="-1 second"
                >
                  <Minus size={16} />
                </button>

                <div className="step-value-badge" style={{ borderColor: '#a855f7', minWidth: '46px' }}>
                  <span className="step-value-number" style={{ color: '#c084fc' }}>{segmentDuration}</span>
                  <span className="step-value-unit">s</span>
                </div>

                <button
                  type="button"
                  className="step-btn"
                  disabled={segmentDuration >= 120}
                  onClick={() => onChangeSegmentDuration && onChangeSegmentDuration(Math.min(120, segmentDuration + 1))}
                  title="+1 second"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Video Clipper Info */}
          <div className="clipper-info-box">
            <div className="clipper-info-header">
              <Film size={16} color="#c084fc" />
              <span>Auto-Segmented Movie Video Clipper ({segmentDuration}s clips)</span>
            </div>
            <p className="clipper-info-text">
              Puri movie ko automatically <b>{segmentDuration} seconds</b> ke equal clips me divide kiya jayega. Aap kisi bhi clip ko line ke liye select kar sakte hain, usme se exact seconds sub-trim kar sakte hain, aur 2 ya zyada clips ko merge bhi kar sakte hain!
            </p>
          </div>

          {/* Action Button: Open Video Clipper */}
          <button
            type="button"
            className="start-btn start-btn-purple"
            disabled={!isReady}
            onClick={() => onStartVideoClipper(segmentDuration)}
          >
            <Scissors size={18} />
            <span>Open Movie Video Clipper ({segmentDuration}s Slices)</span>
          </button>
        </>
      )}
    </div>
  );
}
