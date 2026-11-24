import React, { useState, useMemo } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Check,
  RefreshCw,
  Sliders,
  ChevronRight,
  Filter,
} from 'lucide-react';

export function SemanticReviewModal({
  isOpen,
  onClose,
  suggestions = [],
  onApplyMatches,
}) {
  if (!isOpen || suggestions.length === 0) return null;

  // Local state of suggestion items (allowing user to toggle acceptance or swap frames)
  const [items, setItems] = useState(() => [...suggestions]);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'high' | 'medium' | 'low'

  // Stats
  const stats = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    let accepted = 0;

    items.forEach((item) => {
      if (item.confidenceLevel === 'high') high++;
      else if (item.confidenceLevel === 'medium') medium++;
      else low++;

      if (item.accepted) accepted++;
    });

    return {
      total: items.length,
      high,
      medium,
      low,
      accepted,
    };
  }, [items]);

  // Filtered view
  const filteredItems = useMemo(() => {
    if (activeFilter === 'high') return items.filter((i) => i.confidenceLevel === 'high');
    if (activeFilter === 'medium') return items.filter((i) => i.confidenceLevel === 'medium');
    if (activeFilter === 'low') return items.filter((i) => i.confidenceLevel === 'low');
    return items;
  }, [items, activeFilter]);

  // Toggle single item acceptance
  const handleToggleItem = (lineIndex) => {
    setItems((prev) =>
      prev.map((item) =>
        item.lineIndex === lineIndex ? { ...item, accepted: !item.accepted } : item
      )
    );
  };

  // Swap suggested frame with one of the alternatives
  const handleSwapAlternative = (lineIndex, altFrame, altConfidence) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.lineIndex !== lineIndex) return item;

        const currentMain = item.suggestedFrame;
        const currentConf = item.confidence;

        // Move current main into alternatives list, put selected alternative as main
        const newAlternatives = item.alternatives
          .filter((a) => a.frame.id !== altFrame.id)
          .concat([{ frame: currentMain, percent: currentConf }]);

        let newLevel = 'high';
        if (altConfidence < 65) newLevel = 'low';
        else if (altConfidence < 85) newLevel = 'medium';

        return {
          ...item,
          suggestedFrame: altFrame,
          confidence: altConfidence,
          confidenceLevel: newLevel,
          alternatives: newAlternatives,
          accepted: true, // auto-accept when user manually swaps
        };
      })
    );
  };

  // Batch actions
  const handleAcceptAllHigh = () => {
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        accepted: item.confidenceLevel === 'high',
      }))
    );
  };

  const handleAcceptAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, accepted: true })));
  };

  const handleDeselectAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, accepted: false })));
  };

  // Final apply
  const handleApply = () => {
    const acceptedList = items.filter((i) => i.accepted);
    onApplyMatches(acceptedList);
    onClose();
  };

  return (
    <div className="semantic-modal-backdrop" onClick={onClose}>
      <div className="semantic-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="semantic-modal-header">
          <div className="semantic-header-title-row">
            <div className="semantic-header-icon-box">
              <Sparkles size={20} className="cyan-text" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 className="semantic-title">AI Semantic Auto-Match Review</h2>
                {suggestions[0]?.engine && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: '600',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      background: suggestions[0].engine.includes('Twelve Labs')
                        ? 'rgba(168, 85, 247, 0.2)'
                        : 'rgba(56, 189, 248, 0.15)',
                      color: suggestions[0].engine.includes('Twelve Labs') ? '#c084fc' : '#38bdf8',
                      border: `1px solid ${
                        suggestions[0].engine.includes('Twelve Labs')
                          ? 'rgba(168, 85, 247, 0.4)'
                          : 'rgba(56, 189, 248, 0.3)'
                      }`,
                    }}
                  >
                    {suggestions[0].engine}
                  </span>
                )}
              </div>
              <p className="semantic-subtitle">
                Review and approve AI suggested screenshots for your dialogue lines. Click any alternative frame to swap instantly.
              </p>
            </div>
          </div>

          <button type="button" className="semantic-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Stats & Filter Bar */}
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
              className={`filter-pill pill-high ${activeFilter === 'high' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('high')}
            >
              🟢 High Match ({stats.high})
            </button>
            <button
              type="button"
              className={`filter-pill pill-med ${activeFilter === 'medium' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('medium')}
            >
              🟡 Good ({stats.medium})
            </button>
            <button
              type="button"
              className={`filter-pill pill-low ${activeFilter === 'low' ? 'pill-active' : ''}`}
              onClick={() => setActiveFilter('low')}
            >
              🔴 Needs Review ({stats.low})
            </button>
          </div>

          <div className="semantic-batch-buttons">
            <button
              type="button"
              className="batch-btn batch-btn-primary"
              onClick={handleAcceptAllHigh}
              title="Select all items with 85%+ match confidence"
            >
              <CheckCircle2 size={14} />
              <span>Select High ({stats.high})</span>
            </button>

            <button
              type="button"
              className="batch-btn batch-btn-secondary"
              onClick={handleAcceptAll}
            >
              Select All
            </button>

            <button
              type="button"
              className="batch-btn batch-btn-secondary"
              onClick={handleDeselectAll}
            >
              Clear
            </button>
          </div>
        </div>

        {/* Suggestion Items List */}
        <div className="semantic-items-list">
          {filteredItems.map((item) => {
            const isHigh = item.confidenceLevel === 'high';
            const isMed = item.confidenceLevel === 'medium';

            return (
              <div
                key={item.lineIndex}
                className={`semantic-item-card ${item.accepted ? 'item-accepted' : 'item-unaccepted'}`}
              >
                {/* Selection Checkbox */}
                <div
                  className="item-checkbox-col"
                  onClick={() => handleToggleItem(item.lineIndex)}
                >
                  <div className={`custom-checkbox ${item.accepted ? 'checkbox-checked' : ''}`}>
                    {item.accepted && <Check size={14} color="#000" />}
                  </div>
                </div>

                {/* Main Content */}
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

                  {/* Primary Suggested Frame */}
                  <div className="item-visual-match-row">
                    <div className="primary-match-preview">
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
                      <span className="primary-tag">
                        {item.accepted ? '✓ Selected to Lock' : 'Suggested Match'}
                      </span>
                    </div>

                    {/* Alternatives / Human-In-The-Loop Swap Section */}
                    {item.alternatives && item.alternatives.length > 0 && (
                      <div className="alternatives-section">
                        <span className="alt-title">Alternative Frames (Click to Swap):</span>
                        <div className="alt-strip">
                          {item.alternatives.map((alt) => (
                            <div
                              key={alt.frame.id}
                              className="alt-thumb-box"
                              onClick={() =>
                                handleSwapAlternative(item.lineIndex, alt.frame, alt.percent)
                              }
                              title={`Click to pick this screenshot (${alt.percent}% match)`}
                            >
                              <img
                                src={alt.frame.uri}
                                alt={`Shot #${alt.frame.index + 1}`}
                                className="alt-img"
                              />
                              <div className="alt-overlay-info">
                                <span>{alt.frame.formattedTime}</span>
                                <span>{alt.percent}%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions Bar */}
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
