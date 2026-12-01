import React, { useState, useEffect } from 'react';
import {
  X,
  Key,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Cpu,
  Save,
  Trash2,
  AudioLines,
} from 'lucide-react';
import { TwelveLabsService } from '../services/twelveLabsService';
import { WhisperService } from '../services/whisperService';

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  background: '#161b22',
  border: '1px solid #30363d',
  borderRadius: '8px',
  padding: '10px 12px',
  color: '#f0f6fc',
  fontSize: '13px',
  fontFamily: 'monospace',
  outline: 'none',
};

const labelStyle = {
  display: 'block',
  fontSize: '11.5px',
  fontWeight: '700',
  color: '#8b949e',
  marginBottom: '6px',
  letterSpacing: '0.4px',
};

export function AutoMatchSettingsModal({ isOpen, onClose, onSaveSuccess }) {
  const [whisperKey, setWhisperKey] = useState('');
  const [whisperBaseUrl, setWhisperBaseUrl] = useState('');
  const [whisperModel, setWhisperModel] = useState('');
  const [twelveKey, setTwelveKey] = useState('');
  const [testing, setTesting] = useState('');
  const [results, setResults] = useState({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const whisper = WhisperService.getConfig();
    setWhisperKey(whisper.apiKey);
    setWhisperBaseUrl(whisper.baseUrl);
    setWhisperModel(whisper.model);
    setTwelveKey(TwelveLabsService.getApiKey() || '');
    setTesting('');
    setResults({});
    setSaved(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTestWhisper = async () => {
    setTesting('whisper');
    const res = await WhisperService.validateApiKey(whisperKey.trim(), whisperBaseUrl.trim());
    setTesting('');
    setResults((prev) => ({
      ...prev,
      whisper: res.success
        ? { success: true, message: 'Whisper endpoint is reachable and the key is valid.' }
        : { success: false, message: res.error || 'Whisper key validation failed.' },
    }));
  };

  const handleTestTwelveLabs = async () => {
    setTesting('twelvelabs');
    const res = await TwelveLabsService.validateApiKey(twelveKey.trim());
    setTesting('');
    setResults((prev) => ({
      ...prev,
      twelvelabs: res.success
        ? { success: true, message: 'TwelveLabs key is valid and ready for indexing + search.' }
        : { success: false, message: res.error || 'TwelveLabs key validation failed.' },
    }));
  };

  const handleSave = () => {
    WhisperService.setApiKey(whisperKey.trim());
    WhisperService.setBaseUrl(whisperBaseUrl.trim());
    WhisperService.setModel(whisperModel.trim());
    TwelveLabsService.setApiKey(twelveKey.trim());

    // Persist to a userData JSON file as well; localStorage on file:// URLs
    // is not reliably flushed to disk by Electron on every shutdown.
    if (window.electronAPI?.saveAiKeys) {
      window.electronAPI
        .saveAiKeys({
          whisperApiKey: whisperKey.trim(),
          whisperBaseUrl: whisperBaseUrl.trim(),
          whisperModel: whisperModel.trim(),
          twelveLabsApiKey: twelveKey.trim(),
        })
        .catch((err) => console.warn('Could not persist AI keys file:', err));
    }

    setSaved(true);
    if (onSaveSuccess) onSaveSuccess();
    setTimeout(onClose, 600);
  };

  const messageBox = (result) =>
    result ? (
      <div
        style={{
          marginTop: '10px',
          padding: '9px 11px',
          borderRadius: '8px',
          fontSize: '12px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '8px',
          lineHeight: 1.4,
          background: result.success ? 'rgba(35, 134, 54, 0.15)' : 'rgba(218, 54, 51, 0.15)',
          border: `1px solid ${result.success ? 'rgba(46, 160, 67, 0.4)' : 'rgba(248, 81, 73, 0.4)'}`,
          color: result.success ? '#3fb950' : '#f85149',
        }}
      >
        {result.success ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
        <span>{result.message}</span>
      </div>
    ) : null;

  return (
    <div className="fullscreen-modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="paste-modal-content"
        style={{
          maxWidth: '620px',
          width: '94%',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#0d1117',
          border: '1px solid #30363d',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.75)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'linear-gradient(135deg, rgba(0,229,255,.2), rgba(168,85,247,.2))',
                border: '1px solid rgba(0,229,255,.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#00e5ff',
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#f0f6fc', margin: 0 }}>
                Auto-Match AI Settings
              </h2>
              <span style={{ fontSize: 12, color: '#8b949e' }}>
                Cloud transcription + multimodal semantic scene search
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#8b949e', cursor: 'pointer', padding: 6 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Whisper */}
        <section
          style={{
            border: '1px solid rgba(0, 229, 255, 0.25)',
            background: 'rgba(0, 229, 255, 0.03)',
            borderRadius: 12,
            padding: 16,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <AudioLines size={17} color="#00e5ff" />
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#f0f6fc' }}>
              Step 1 — Whisper Transcription
            </h3>
          </div>
          <p style={{ fontSize: 12, color: '#8b949e', lineHeight: 1.5, margin: '6px 0 14px' }}>
            Audio is extracted locally in 10-minute compressed chunks, then transcribed in the cloud.
            Script lines are aligned to the resulting timestamps before matching.
          </p>

          <div style={{ marginBottom: 12 }}>
            <label style={labelStyle}>API KEY (OPENAI OR GROQ COMPATIBLE)</label>
            <div style={{ position: 'relative' }}>
              <input
                type="password"
                placeholder="sk-... or gsk_..."
                value={whisperKey}
                onChange={(e) => {
                  setWhisperKey(e.target.value);
                  setResults((prev) => ({ ...prev, whisper: null }));
                }}
                style={{ ...inputStyle, paddingLeft: 38 }}
              />
              <Key size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8b949e' }} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <div style={{ flex: 2 }}>
              <label style={labelStyle}>API BASE URL</label>
              <input
                type="text"
                value={whisperBaseUrl}
                placeholder="https://api.openai.com/v1"
                onChange={(e) => setWhisperBaseUrl(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>MODEL</label>
              <input
                type="text"
                value={whisperModel}
                placeholder="whisper-1"
                onChange={(e) => setWhisperModel(e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ fontSize: 11.5, color: '#64748b', lineHeight: 1.5, marginBottom: 8 }}>
            Groq example: base URL <code style={{ color: '#38bdf8' }}>https://api.groq.com/openai/v1</code>,
            model <code style={{ color: '#38bdf8' }}>whisper-large-v3</code>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setWhisperKey('');
                setResults((prev) => ({ ...prev, whisper: null }));
              }}
              style={{
                background: 'transparent',
                border: '1px solid #30363d',
                borderRadius: 6,
                padding: '7px 11px',
                color: '#f85149',
                fontSize: 12,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Trash2 size={13} /> Clear Key
            </button>
            <button
              type="button"
              onClick={handleTestWhisper}
              disabled={testing === 'whisper' || !whisperKey.trim()}
              className="action-pill-btn"
              style={{ color: '#00e5ff', borderColor: 'rgba(0,229,255,.4)' }}
            >
              <ShieldCheck size={13} />
              <span>{testing === 'whisper' ? 'Testing...' : 'Test Whisper Key'}</span>
            </button>
          </div>
          {messageBox(results.whisper)}
        </section>

        {/* TwelveLabs */}
        <section
          style={{
            border: '1px solid rgba(168, 85, 247, 0.25)',
            background: 'rgba(168, 85, 247, 0.03)',
            borderRadius: 12,
            padding: 16,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <Cpu size={17} color="#c084fc" />
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#f0f6fc' }}>
              Step 2 — TwelveLabs Semantic Search
            </h3>
          </div>
          <p style={{ fontSize: 12, color: '#8b949e', lineHeight: 1.5, margin: '6px 0 14px' }}>
            The video is indexed once per file, then each script line is searched for visually and
            contextually matching scenes (Marengo).
          </p>

          <label style={labelStyle}>TWELVE LABS API KEY</label>
          <div style={{ position: 'relative', marginBottom: 8 }}>
            <input
              type="password"
              placeholder="tlk_..."
              value={twelveKey}
              onChange={(e) => {
                setTwelveKey(e.target.value);
                setResults((prev) => ({ ...prev, twelvelabs: null }));
              }}
              style={{ ...inputStyle, paddingLeft: 38 }}
            />
            <Key size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8b949e' }} />
          </div>

          <a
            href="https://playground.twelvelabs.io/dashboard/api-key"
            target="_blank"
            rel="noreferrer"
            style={{ fontSize: 11.5, color: '#58a6ff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            Get a free TwelveLabs key <ExternalLink size={11} />
          </a>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button
              type="button"
              onClick={handleTestTwelveLabs}
              disabled={testing === 'twelvelabs' || !twelveKey.trim()}
              className="action-pill-btn"
              style={{ color: '#c084fc', borderColor: 'rgba(168,85,247,.4)' }}
            >
              <ShieldCheck size={13} />
              <span>{testing === 'twelvelabs' ? 'Testing...' : 'Test TwelveLabs Key'}</span>
            </button>
          </div>
          {messageBox(results.twelvelabs)}
        </section>

        {saved && (
          <div style={{ fontSize: 12, color: '#3fb950', marginBottom: 10 }}>
            ✓ Settings saved. You can now run AI Auto-Match.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" className="action-pill-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              background: '#238636',
              border: '1px solid rgba(240,246,252,.1)',
              borderRadius: 8,
              padding: '9px 16px',
              color: '#fff',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Save size={14} /> Save Keys
          </button>
        </div>
      </div>
    </div>
  );
}
