import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  Check,
  PlayCircle,
  Film,
  Loader2,
} from 'lucide-react';

function levelFor(confidence) {
  if (confidence >= 85) return 'high';
  if (confidence >= 65) return 'medium';
  return 'low';
}

/** Small on-demand preview for a suggested video clip (Electron only). */
function ClipPreview({ clip, videoFilePath }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!clip) return null;

  const handlePreview = async () => {
    if (url || !videoFilePath || !window.electronAPI?.getClipPreview) return;
    setLoading(true);
    setError('');
    try {
      const res = await window.electronAPI.getClipPreview(
        videoFilePath,
        clip.startSec,
        Math.min(8, Math.max(1, clip.durationSec || 3))
      );
      if (res?.success && res.fileUrl) setUrl(res.fileUrl);
      else setError(res?.error || 'Preview unavailable.');
    } catch (err) {
      setError(err.message || 'Preview unavailable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ marginTop: 8 }}>
      <button
        type="button"
        className="batch-btn batch-btn-secondary"
        onClick={handlePreview}
        disabled={loading || !videoFilePath}
        style={{ fontSize: 11 }}
      >
        {loading ? <Loader2 size={13} className="spin" /> : <PlayCircle size={13} />}
        <span>{loading ? 'Preparing preview...' : 'Preview Clip'}</span>
      </button>
      {url && (
        <video
          src={url}
          controls
          autoPlay
          muted
          style={{ width: '100%', maxHeight: 220, borderRadius: 8, marginTop: 8, background: '#000' }}
        />
      )}
      {error && <span style={{ fontSize: 11, color: '#f85149', marginLeft: 8 }}>{error}</span>}
    </div>
  );
}

export function SemanticReviewModal({
  isOpen,
  onClose,
  suggestions = [],
  onApplyMatches,
  videoFilePath = '',
}) {
  const [items, setItems] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');

  useEffect(() => {
    if (isOpen) {
      setItems(Array.isArray(suggestions) ? suggestions.map((item) => ({ ...item })) : []);
      setActiveFilter('all');
    }
  }, [isOpen, suggestions]);

  const stats = useMemo(() => {
    const result = { total: items.length, high: 0, medium: 0, low: 0, accepted: 0 };
    items.forEach((item) => {
      if (item.confidenceLevel === 'high') result.high++;
      else if (item.confidenceLevel === 'medium') result.medium++;
      else result.low++;
      if (item.accepted) result.accepted++;
    });
    return result;
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeFilter === 'all') return items;
    return items.filter((item) => item.confidenceLevel === activeFilter);
  }, [items, activeFilter]);

  const handleToggleItem = (lineIndex) => {
    setItems((prev) =>
      prev.map((item) =>
        item.lineIndex === lineIndex ? { ...item, accepted: !item.accepted } : item
      )
    );
  };

  const handleSwapAlternative = (lineIndex, alternative) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.lineIndex !== lineIndex) return item;

        const isFrameMode = Boolean(item.suggestedFrame);
        const currentPrimary = isFrameMode ? item.suggestedFrame : item.suggestedClip;
        const newPrimary = alternative.frame || alternative.clip;
        if (!newPrimary) return item;

        const primaryKey = isFrameMode ? 'frame' : 'clip';
        const otherAlternatives = (item.alternatives || []).filter((alt) => {
          const altValue = alt.frame || alt.clip;
          return altValue && altValue !== newPrimary;
        });

        return {
          ...item,
          [isFrameMode ? 'suggestedFrame' : 'suggestedClip']: newPrimary,
          confidence: alternative.percent,
          confidenceLevel: levelFor(alternative.percent),
          thumbnailUrl: alternative.thumbnailUrl || item.thumbnailUrl || '',
          alternatives: [
            { [primaryKey]: currentPrimary, percent: item.confidence, note: 'Previous choice' },
            ...otherAlternatives,
          ].slice(0, 4),
          accepted: true,
          reason: `${item.reason || 'Match'} • alternative selected`,
        };
      })
    );
  };

  const handleAcceptAllHigh = () => {
    setItems((prev) =>
      prev.map((item) => ({ ...item, accepted: item.confidenceLevel === 'high' }))
    );
  };

  const handleAcceptAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, accepted: true })));
  };

  const handleDeselectAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, accepted: false })));
  };

  const handleApply = () => {
    onApplyMatches(items.filter((item) => item.accepted));
    onClose();
  };

  if (!isOpen || items.length === 0) return null;

  const engine = items[0]?.engine || '';
  const isClipMode = Boolean(items[0]?.suggestedClip);

  return (
    <div className="semantic-modal-backdrop" onClick={onClose}>
      <div className="semantic-modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="semantic-modal-header">
          <div className="semantic-header-title-row">
            <div className="semantic-header-icon-box">
              <Sparkles size={20} className="cyan-text" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="semantic-title">AI Auto-Match Review</h2>
                {engine && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: '600',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      background: engine.includes('TwelveLabs')
                        ? 'rgba(168, 85, 247, 0.2)'
                        : 'rgba(56, 189, 248, 0.15)',
                      color: engine.includes('TwelveLabs') ? '#c084fc' : '#38bdf8',
                      border: `1px solid ${
                        engine.includes('TwelveLabs')
                          ? 'rgba(168, 85, 247, 0.4)'
                          : 'rgba(56, 189, 248, 0.3)'
                      }`,
                    }}
                  >
                    {engine}
                  </span>
                )}
              </div>
              <p className="semantic-subtitle">
                {isClipMode
                  ? 'Approve suggested clip ranges, preview them, or pick an alternative scene.'
                  : 'Approve suggested screenshots or click an alternative frame to swap instantly.'}
                {' '}Lines ≥85% are locked automatically; 65–84% need your approval.
              </p>
            </div>
          </div>

          <button type="button" className="semantic-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="semantic-stats-bar">
          <div className="semantic-filter-pills">
            <button
              type="button"
              className={`filter-pill ${activeFilter === 'all' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('all')}
            >
              All ({stats.total})
            </button>
            <button
              type="button"
              className={`filter-pill pill-med ${activeFilter === 'medium' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('medium')}
            >
              🟡 For Review ({stats.medium})
            </button>
            <button
              type="button"
              className={`filter-pill pill-high ${activeFilter === 'high' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('high')}
            >
              🟢 High ({stats.high})
            </button>
            <button
              type="button"
              className={`filter-pill pill-low ${activeFilter === 'low' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('low')}
            >
              🔴 Low ({stats.low})
            </button>
          </div>

          <div className="semantic-batch-buttons">
            <button type="button" className="batch-btn batch-btn-primary" onClick={handleAcceptAllHigh}>
              <CheckCircle2 size={14} />
              <span>Select High ({stats.high})</span>
            </button>
            <button type="button" className="batch-btn batch-btn-secondary" onClick={handleAcceptAll}>
              Select All
            </button>
            <button type="button" className="batch-btn batch-btn-secondary" onClick={handleDeselectAll}>
              Clear
            </button>
          </div>
        </div>

        <div className="semantic-items-list">
          {filteredItems.map((item) => {
            const isHigh = item.confidenceLevel === 'high';
            const isMed = item.confidenceLevel === 'medium';

            return (
              <div
                key={item.lineIndex}
                className={`semantic-item-card ${item.accepted ? 'item-accepted' : 'item-unaccepted'}`}
              >
                <div className="item-checkbox-col" onClick={() => handleToggleItem(item.lineIndex)}>
                  <div className={`custom-checkbox ${item.accepted ? 'checkbox-checked' : ''}`}>
                    {item.accepted && <Check size={14} color="#000" />}
                  </div>
                </div>

                <div className="item-body">
                  <div className="item-meta-row">
                    <span className="line-num-pill">Line {item.lineIndex + 1}</span>
                    <span className="timestamp-pill">{item.formattedStart}</span>
                    <span
                      className={`confidence-pill ${
                        isHigh ? 'conf-high' : isMed ? 'conf-med' : 'conf-low'
                      }`}
                    >
                      {item.confidence}% Match
                    </span>
                    <span className="item-reason-text">{item.reason}</span>
                  </div>

                  <p className="item-dialogue-text">"{item.lineText}"</p>

                  <div className="item-visual-match-row">
                    <div className="primary-match-preview">
                      {item.suggestedFrame ? (
                        <div className="primary-match-thumb-box">
                          <img
                            src={item.suggestedFrame.uri}
                            alt={`Shot #${item.suggestedFrame.index + 1}`}
                            className="primary-match-img"
                          />
                          <span className="thumb-timestamp-overlay">
                            Shot #{item.suggestedFrame.index + 1} • {item.suggestedFrame.formattedTime}
                          </span>
                        </div>
                      ) : item.suggestedClip ? (
                        <div
                          style={{
                            minWidth: 190,
                            padding: '10px 12px',
                            borderRadius: 10,
                            border: '1px solid rgba(56, 189, 248, 0.35)',
                            background: 'rgba(56, 189, 248, 0.06)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#38bdf8' }}>
                            <Film size={16} />
                            <span style={{ fontSize: 12, fontWeight: 800 }}>
                              {item.suggestedClip.formattedStart} → {item.suggestedClip.formattedEnd}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                            {item.suggestedClip.durationSec}s clip
                            {item.suggestedClip.segments?.length > 1
                              ? ` • ${item.suggestedClip.segments.length} parts`
                              : ''}
                          </div>
                          {item.thumbnailUrl && (
                            <img
                              src={item.thumbnailUrl}
                              alt="Suggested scene"
                              style={{
                                width: '100%',
                                marginTop: 8,
                                borderRadius: 6,
                                maxHeight: 110,
                                objectFit: 'cover',
                              }}
                            />
                          )}
                          <ClipPreview clip={item.suggestedClip} videoFilePath={videoFilePath} />
                        </div>
                      ) : null}
                      <span className="primary-tag">
                        {item.accepted ? '✓ Selected to Lock' : 'Suggested Match'}
                      </span>
                    </div>

                    {item.alternatives && item.alternatives.length > 0 && (
                      <div className="alternatives-section">
                        <span className="alt-title">
                          {isClipMode ? 'Alternative Scenes (Click to Select):' : 'Alternative Frames (Click to Swap):'}
                        </span>
                        <div className="alt-strip">
                          {item.alternatives.map((alt, altIdx) => {
                            const altFrame = alt.frame;
                            const altClip = alt.clip;
                            if (altFrame) {
                              return (
                                <div
                                  key={`${altFrame.id || altIdx}`}
                                  className="alt-thumb-box"
                                  onClick={() => handleSwapAlternative(item.lineIndex, alt)}
                                  title={`Select this screenshot (${alt.percent}% match)`}
                                >
                                  <img src={altFrame.uri} alt="Alternative frame" className="alt-img" />
                                  <div className="alt-overlay-info">
                                    <span>{altFrame.formattedTime}</span>
                                    <span>{alt.percent}%</span>
                                  </div>
                                </div>
                              );
                            }
                            if (altClip) {
                              return (
                                <button
                                  type="button"
                                  key={`clip-${altIdx}`}
                                  className="batch-btn batch-btn-secondary"
                                  style={{ fontSize: 11, flexDirection: 'column', gap: 2 }}
                                  onClick={() => handleSwapAlternative(item.lineIndex, alt)}
                                  title={alt.note || 'Select this alternative scene'}
                                >
                                  {alt.thumbnailUrl && (
                                    <img
                                      src={alt.thumbnailUrl}
                                      alt="Alternative scene"
                                      style={{ width: 92, height: 52, objectFit: 'cover', borderRadius: 4 }}
                                    />
                                  )}
                                  <span style={{ fontWeight: 700 }}>
                                    {altClip.formattedStart} → {altClip.formattedEnd}
                                  </span>
                                  <span style={{ color: '#38bdf8' }}>{alt.percent}%</span>
                                </button>
                              );
                            }
                            return null;
                          })}
                        </div>
                        {item.alternatives.some((alt) => alt.note) && (
                          <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
                            {item.alternatives.find((alt) => alt.note)?.note}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="semantic-modal-footer">
          <div className="footer-left-info">
            <span className="footer-stat-highlight">{stats.accepted}</span> of{' '}
            <span>{stats.total} lines</span> selected to lock
          </div>
          <div className="footer-right-buttons">
            <button type="button" className="footer-btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="footer-btn btn-primary"
              disabled={stats.accepted === 0}
              onClick={handleApply}
            >
              <Sparkles size={16} />
              <span>Apply & Lock Selected ({stats.accepted})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
