import React from 'react';
import { Scissors } from 'lucide-react';

export function Header() {
  return (
    <header className="app-header">
      <div className="header-left">
        <div className="logo-badge">
          <Scissors size={22} className="logo-icon" style={{ transform: 'rotate(-45deg)' }} />
        </div>
        <div>
          <div className="title-row">
            <h1 className="app-title">Clipoda</h1>
            <span className="version-badge">v1.0 Pro</span>
          </div>
          <p className="app-subtitle">Video + Subtitle Frame Capture & Smart Movie Clipper</p>
        </div>
      </div>
    </header>
  );
}
