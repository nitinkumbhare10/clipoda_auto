import React from 'react';
import {
  X,
  Sparkles,
  Zap,
  CheckCircle2,
  Key,
  ShieldCheck,
  ChevronRight,
  Cpu,
} from 'lucide-react';
import { TwelveLabsService } from '../services/twelveLabsService';
import { WhisperService } from '../services/whisperService';

export function AutoMatchChoiceModal({
  isOpen,
  onClose,
  onSelectTwelveLabs,
  onSelectOffline,
  onOpenSettings,
}) {
  if (!isOpen) return null;

  const hasApiKey = TwelveLabsService.hasApiKey();
  const hasWhisperKey = WhisperService.hasApiKey();
  const keysReady = hasApiKey && hasWhisperKey;

  return (
    <div className="fullscreen-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="paste-modal-content"
        style={{
          maxWidth: '520px',
          width: '92%',
          background: '#0d1117',
          border: '1px solid #30363d',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background:
                  'linear-gradient(135deg, rgba(0, 229, 255, 0.2), rgba(168, 85, 247, 0.2))',
                border: '1px solid rgba(0, 229, 255, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#00e5ff',
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#f0f6fc', margin: 0 }}>
                Choose Auto-Match Engine
              </h2>
              <span style={{ fontSize: '12px', color: '#8b949e' }}>
                Whisper timing + semantic matching for screenshots and video clips
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#8b949e',
              cursor: 'pointer',
              padding: '6px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Option 1: Twelve Labs Multimodal AI */}
        <div
          onClick={() => {
            if (hasApiKey) {
              onSelectTwelveLabs();
            } else {
              onOpenSettings();
            }
          }}
          style={{
            border: '1px solid rgba(168, 85, 247, 0.4)',
            background:
              'linear-gradient(145deg, rgba(168, 85, 247, 0.08) 0%, rgba(13, 17, 23, 0.95) 100%)',
            borderRadius: '12px',
            padding: '16px',
            marginBottom: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = '#a855f7';
            e.currentTarget.style.transform = 'translateY(-1px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'rgba(168, 85, 247, 0.4)';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: 'rgba(168, 85, 247, 0.2)',
                  color: '#c084fc',
                  border: '1px solid rgba(168, 85, 247, 0.3)',
                }}
              >
                Recommended • Highest Accuracy
              </span>
            </div>

            {keysReady ? (
              <span
                style={{
                  fontSize: '11px',
                  color: '#3fb950',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontWeight: '600',
                }}
              >
                <CheckCircle2 size={12} /> Both Keys Ready
              </span>
            ) : (
              <span
                style={{
                  fontSize: '11px',
                  color: '#e3b341',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontWeight: '600',
                }}
              >
                <Key size={12} /> {hasApiKey ? 'Add Whisper Key' : 'Setup Keys'}
              </span>
            )}
          </div>

          <h3
            style={{
              fontSize: '15px',
              fontWeight: '700',
              color: '#f0f6fc',
              margin: '4px 0 6px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Cpu size={16} color="#a855f7" />
            Whisper + TwelveLabs AI Auto-Match
          </h3>

          <p style={{ fontSize: '12px', color: '#8b949e', margin: '0 0 10px 0', lineHeight: 1.45 }}>
            Whisper aligns your script to dialogue timestamps; TwelveLabs finds the matching scenes.
            Confidence ≥85% locks automatically, 65–84% goes to review.
          </p>

          <div style={{ fontSize: '11px', color: hasWhisperKey ? '#3fb950' : '#e3b341', marginBottom: '8px' }}>
            {hasWhisperKey ? '✓ Whisper key ready' : '⚠ Whisper key missing (timing fallback will be used)'}
            {'  •  '}
            {hasApiKey ? '✓ TwelveLabs key ready' : '⚠ TwelveLabs key missing'}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11.5px',
              color: '#c084fc',
              fontWeight: '600',
            }}
          >
            <span>{hasApiKey ? 'Start AI Auto-Match' : 'Configure API Keys & Start'}</span>
            <ChevronRight size={14} />
          </div>
        </div>

        {/* Option 2: Offline Fast Match */}
        <div
          onClick={onSelectOffline}
          style={{
            border: '1px solid #30363d',
            background: '#161b22',
            borderRadius: '12px',
            padding: '16px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = '#58a6ff';
            e.currentTarget.style.transform = 'translateY(-1px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = '#30363d';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '6px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: '700',
                textTransform: 'uppercase',
                padding: '2px 8px',
                borderRadius: '12px',
                background: 'rgba(56, 189, 248, 0.1)',
                color: '#38bdf8',
                border: '1px solid rgba(56, 189, 248, 0.2)',
              }}
            >
              Instant • 100% Offline
            </span>

            <span
              style={{
                fontSize: '11px',
                color: '#3fb950',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: '600',
              }}
            >
              <CheckCircle2 size={12} /> Ready
            </span>
          </div>

          <h3
            style={{
              fontSize: '15px',
              fontWeight: '700',
              color: '#f0f6fc',
              margin: '4px 0 6px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Zap size={16} color="#38bdf8" />
            Offline Smart Matcher
          </h3>

          <p style={{ fontSize: '12px', color: '#8b949e', margin: '0 0 10px 0', lineHeight: 1.45 }}>
            Uses speech timing sweet-spots, Rec.601 luma variance filtering, and dialogue cues
            completely on your machine without cloud uploads.
          </p>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11.5px',
              color: '#38bdf8',
              fontWeight: '600',
            }}
          >
            <span>Start Offline Match</span>
            <ChevronRight size={14} />
          </div>
        </div>
      </div>
    </div>
  );
}
