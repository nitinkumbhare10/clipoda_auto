import React from 'react';
import { Search, Lock, CheckCircle2, Image as ImageIcon, X } from 'lucide-react';

export function SubtitleLinesList({
  lines,
  activeLineIndex,
  onSelectLine,
  searchQuery,
  onChangeSearch,
}) {
  const filteredLines = React.useMemo(() => {
    if (!searchQuery.trim()) return lines;
    const q = searchQuery.toLowerCase().trim();
    return lines.filter(
      (l) => l.text.toLowerCase().includes(q) || (l.formattedStart && l.formattedStart.includes(q))
    );
  }, [lines, searchQuery]);

  const boundCount = lines.filter((l) => !!l.boundFrame?.uri).length;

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
        {filteredLines.map((item) => {
          const isSelected = activeLineIndex === item.index;
          const isBound = !!item.boundFrame?.uri;

          return (
            <div
              key={item.id}
              className={`line-card-item ${isSelected ? 'line-card-selected' : ''}`}
              onClick={() => onSelectLine(item.index)}
            >
              {/* Thumbnail of bound frame */}
              <div className="line-card-thumb-wrap">
                {isBound ? (
                  <img
                    src={item.boundFrame.uri}
                    alt={`Line ${item.index + 1}`}
                    className="line-card-thumb-img"
                  />
                ) : (
                  <div className="line-card-thumb-empty">
                    <ImageIcon size={18} />
                  </div>
                )}
                {isBound && (
                  <div className="line-card-thumb-badge">
                    <span>{item.index + 1}</span>
                  </div>
                )}
              </div>

              {/* Line info */}
              <div className="line-card-body">
                <div className="line-card-top">
                  <span className={`line-num-badge ${isSelected ? 'badge-selected' : ''}`}>
                    Line {item.index + 1}
                  </span>

                  {isBound ? (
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
