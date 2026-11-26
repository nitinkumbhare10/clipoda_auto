import React from 'react';
import { Search, Lock, CheckCircle2, Image as ImageIcon, Film, Scissors, X } from 'lucide-react';

export function SubtitleLinesList({
  lines,
  activeLineIndex,
  onSelectLine,
  searchQuery,
  onChangeSearch,
  projectType = 'screenshots',
}) {
  const filteredLines = React.useMemo(() => {
    if (!searchQuery.trim()) return lines;
    const q = searchQuery.toLowerCase().trim();
    return lines.filter(
      (l) => l.text.toLowerCase().includes(q) || (l.formattedStart && l.formattedStart.includes(q))
    );
  }, [lines, searchQuery]);

  const boundCount = lines.filter((l) => !!l.boundFrame?.uri || !!l.boundClip).length;

  return (
    <div className="list-section">
      <div className="list-section-header">
        <div className="list-title-box">
          <h3 className="list-title">Lines to Match ({filteredLines.length})</h3>
          <span className="list-subtitle-counter">
            {boundCount} of {lines.length} lines locked
          </span>
        </div>

        <div className="search-bar">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search lines..."
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => onChangeSearch('')}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="lines-scroll-list">
        {filteredLines.map((item, idx) => {
          const lineIdx = typeof item.index === 'number' && !isNaN(item.index) ? item.index : idx;
          const lineNum = lineIdx + 1;
          const isSelected = activeLineIndex === lineIdx;
          const hasFrame = !!item.boundFrame?.uri;
          const hasClip = !!item.boundClip;
          const isBound = hasFrame || hasClip;

            return (
            <div
              key={item.id || `line_${lineIdx}`}
              className={`line-card-item ${isSelected ? 'line-card-selected' : ''}`}
              style={{
                border: hasClip
                  ? isSelected
                    ? '1.5px solid #10b981'
                    : '1px solid rgba(16, 185, 129, 0.5)'
                  : undefined,
                background: hasClip
                  ? isSelected
                    ? 'rgba(16, 185, 129, 0.18)'
                    : 'rgba(16, 185, 129, 0.08)'
                  : undefined,
                transition: 'all 0.2s ease',
              }}
              onClick={() => onSelectLine(lineIdx)}
            >
              {/* Thumbnail of bound frame or Clip Icon */}
              <div className="line-card-thumb-wrap">
                {hasFrame ? (
                  <img
                    src={item.boundFrame.uri}
                    alt={`Line ${lineNum}`}
                    className="line-card-thumb-img"
                  />
                ) : hasClip ? (
                  <div
                    className="line-card-thumb-empty"
                    style={{
                      background: 'rgba(16, 185, 129, 0.2)',
                      color: '#10b981',
                      borderColor: 'rgba(16, 185, 129, 0.5)',
                    }}
                  >
                    <CheckCircle2 size={20} />
                  </div>
                ) : (
                  <div className="line-card-thumb-empty">
                    <ImageIcon size={18} />
                  </div>
                )}

                {hasFrame && (
                  <div className="line-card-thumb-badge">
                    <span>{lineNum}</span>
                  </div>
                )}

                {hasClip && (
                  <div
                    className="line-card-thumb-badge"
                    style={{ background: '#10b981' }}
                  >
                    <span>{item.boundClip.durationSec}s</span>
                  </div>
                )}
              </div>

              {/* Line info */}
              <div className="line-card-body">
                <div className="line-card-top">
                  <span
                    className={`line-num-badge ${isSelected ? 'badge-selected' : ''}`}
                    style={hasClip ? { background: '#10b981', color: '#ffffff' } : undefined}
                  >
                    Line {lineNum}
                  </span>

                  {hasClip ? (
                    <span
                      className="line-bound-pill"
                      style={{
                        background: 'rgba(16, 185, 129, 0.22)',
                        color: '#10b981',
                        borderColor: 'rgba(16, 185, 129, 0.5)',
                        fontWeight: '700',
                      }}
                    >
                      <CheckCircle2 size={13} />
                      Clip {item.boundClip.durationSec}s Locked
                    </span>
                  ) : hasFrame ? (
                    <span className="line-bound-pill">
                      <CheckCircle2 size={12} />
                      Shot #{item.boundFrame.index + 1}
                    </span>
                  ) : (
                    <span className="line-unbound-pill">
                      Unassigned
                    </span>
                  )}
                </div>

                <p
                  className="line-card-text"
                  style={{
                    fontSize: '15px',
                    lineHeight: '1.5',
                    color: hasClip ? '#ecfdf5' : '#f0f6fc',
                    fontWeight: '500',
                  }}
                >
                  "{item.text}"
                </p>
              </div>
            </div>
          );
        })}

        {filteredLines.length === 0 && (
          <div className="empty-search-state">
            <p>No subtitle lines match your search.</p>
          </div>
        )}
      </div>
    </div>
  );
}
