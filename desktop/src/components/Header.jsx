import React from 'react';
import { Film, Sparkles, Key } from 'lucide-react';

export function Header({ onOpenTwelveLabsSettings }) {
  return (
    <header className="app-header">
      <div className="header-left">
        <div className="logo-badge">
          <Film size={22} className="logo-icon" />
        </div>
        <div>
          <div className="title-row">
            <h1 className="app-title">Clipoda</h1>
            <span className="version-badge">v1.0 Pro</span>
          </div>
          <p className="app-subtitle">Video + Subtitle Frame Capture & Semantic Matching</p>
        </div>
      </div>

      {onOpenTwelveLabsSettings && (
        <div className="header-right">
          <button
            type="button"
            onClick={onOpenTwelveLabsSettings}
            style={{
              background: 'rgba(168, 85, 247, 0.1)',
              border: '1px solid rgba(168, 85, 247, 0.3)',
              borderRadius: '8px',
              padding: '6px 12px',
              color: '#c084fc',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
            title="Twelve Labs AI API Key & Model Settings"
          >
            <Sparkles size={14} color="#00e5ff" />
            <span>Twelve Labs AI</span>
          </button>
        </div>
      )}
    </header>
  );
}
