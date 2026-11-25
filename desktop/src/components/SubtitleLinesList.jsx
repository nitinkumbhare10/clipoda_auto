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
                      background: 'rgba(168, 85, 247, 0.15)',
                      color: '#c084fc',
                      borderColor: 'rgba(168, 85, 247, 0.3)',
                    }}
                  >
                    <Film size={20} />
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
                    style={{ background: '#a855f7' }}
                  >
                    <span>{item.boundClip.durationSec}s</span>
                  </div>
                )}
              </div>

              {/* Line info */}
              <div className="line-card-body">
                <div className="line-card-top">
                  <span className={`line-num-badge ${isSelected ? 'badge-selected' : ''}`}>
                    Line {lineNum}
                  </span>

                  {hasClip ? (
                    <span
                      className="line-bound-pill"
                      style={{
                        background: 'rgba(168, 85, 247, 0.2)',
                        color: '#c084fc',
                        borderColor: 'rgba(168, 85, 247, 0.4)',
                      }}
                    >
                      <CheckCircle2 size={12} />
                      Clip {item.boundClip.durationSec}s [{item.boundClip.formattedStart}]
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

                <p className="line-card-text">"{item.text}"</p>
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
