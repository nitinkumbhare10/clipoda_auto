import React from 'react';
import logo from '../assets/auto-clipoda-logo.png';

export function Header() {
  return (
    <header className="app-header">
      <div className="header-left">
        <div className="logo-badge">
          <img src={logo} alt="Auto Clipoda logo" className="logo-icon" />
        </div>
        <div>
          <div className="title-row">
            <h1 className="app-title">Auto Clipoda</h1>
            <span className="version-badge">v1.0 Pro</span>
          </div>
          <p className="app-subtitle">Video + Subtitle Frame Capture & Smart Movie Clipper</p>
        </div>
      </div>
    </header>
  );
}
