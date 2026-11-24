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
  Trash2,
  Save,
} from 'lucide-react';
import { TwelveLabsService } from '../services/twelveLabsService';

export function TwelveLabsSettingsModal({ isOpen, onClose, onSaveSuccess }) {
  const [apiKey, setApiKey] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { success: boolean, message: string }
  const [saveStatus, setSaveStatus] = useState('');

  useEffect(() => {
    if (isOpen) {
      setApiKey(TwelveLabsService.getApiKey() || '');
      setTestResult(null);
      setSaveStatus('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTestKey = async () => {
    if (!apiKey.trim()) {
      setTestResult({ success: false, message: 'Please enter an API Key first.' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    const res = await TwelveLabsService.validateApiKey(apiKey.trim());
    setIsTesting(false);

    if (res.success) {
      setTestResult({
        success: true,
        message: 'Connection successful! Twelve Labs API is valid and ready.',
      });
    } else {
      setTestResult({
        success: false,
        message: res.error || 'Failed to authenticate with Twelve Labs.',
      });
    }
  };

  const handleSave = () => {
    TwelveLabsService.setApiKey(apiKey.trim());
    setSaveStatus('Saved successfully!');
    if (onSaveSuccess) onSaveSuccess(apiKey.trim());
    setTimeout(() => {
      onClose();
    }, 600);
  };

  const handleClear = () => {
    TwelveLabsService.setApiKey('');
    setApiKey('');
    setTestResult(null);
    setSaveStatus('API Key removed.');
  };

  return (
    <div className="fullscreen-modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="paste-modal-content"
        style={{
          maxWidth: '560px',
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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(0, 229, 255, 0.2), rgba(168, 85, 247, 0.2))',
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
                Twelve Labs AI Settings
              </h2>
              <span style={{ fontSize: '12px', color: '#8b949e' }}>
                Video Foundation Model (Marengo 2.6) for Semantic Screenshot Matching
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

        {/* Info card */}
        <div
          style={{
            background: 'rgba(56, 189, 248, 0.05)',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            borderRadius: '10px',
            padding: '12px 14px',
            marginBottom: '18px',
            fontSize: '12.5px',
            color: '#c9d1d9',
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600', color: '#38bdf8', marginBottom: '4px' }}>
            <Cpu size={15} />
            <span>Deep Multimodal Video Search</span>
          </div>
          Twelve Labs understands dialogue meaning, actions, character emotions, and visual continuity across your video to automatically pick the most accurate screenshot for every line.
          <div style={{ marginTop: '6px' }}>
            <a
              href="https://playground.twelvelabs.io/dashboard/api-key"
              target="_blank"
              rel="noreferrer"
              style={{
                color: '#58a6ff',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: '500',
              }}
            >
              <span>Get your free API Key (10 hrs/month free)</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>

        {/* Input Field */}
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#8b949e', marginBottom: '6px' }}>
            TWELVE LABS API KEY
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type="password"
              placeholder="tlk_live_xxxxxxxxxxxxxxxxxxxxxxxx"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                setTestResult(null);
                setSaveStatus('');
              }}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#161b22',
                border: '1px solid #30363d',
                borderRadius: '8px',
                padding: '10px 12px 10px 38px',
                color: '#f0f6fc',
                fontSize: '13px',
                fontFamily: 'monospace',
                outline: 'none',
              }}
            />
            <Key
              size={16}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#8b949e',
              }}
            />
          </div>
        </div>

        {/* Test Result Message */}
        {testResult && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              marginBottom: '16px',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: testResult.success ? 'rgba(35, 134, 54, 0.15)' : 'rgba(218, 54, 51, 0.15)',
              border: `1px solid ${testResult.success ? 'rgba(46, 160, 67, 0.4)' : 'rgba(248, 81, 73, 0.4)'}`,
              color: testResult.success ? '#3fb950' : '#f85149',
            }}
          >
            {testResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{testResult.message}</span>
          </div>
        )}

        {saveStatus && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              marginBottom: '14px',
              fontSize: '12px',
              background: 'rgba(56, 189, 248, 0.15)',
              color: '#38bdf8',
            }}
          >
            {saveStatus}
          </div>
        )}

        {/* Footer Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '20px' }}>
          <div>
            {apiKey && (
              <button
                type="button"
                onClick={handleClear}
                style={{
                  background: 'transparent',
                  border: '1px solid #30363d',
                  borderRadius: '6px',
                  padding: '7px 12px',
                  color: '#f85149',
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Trash2 size={13} />
                <span>Remove Key</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={handleTestKey}
              disabled={isTesting || !apiKey.trim()}
              style={{
                background: '#21262d',
                border: '1px solid #30363d',
                borderRadius: '8px',
                padding: '8px 14px',
                color: '#c9d1d9',
                fontSize: '12px',
                fontWeight: '600',
                cursor: isTesting || !apiKey.trim() ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                opacity: !apiKey.trim() ? 0.6 : 1,
              }}
            >
              <ShieldCheck size={14} />
              <span>{isTesting ? 'Testing...' : 'Test Key'}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              style={{
                background: '#238636',
                border: '1px solid rgba(240, 246, 252, 0.1)',
                borderRadius: '8px',
                padding: '8px 16px',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Save size={14} />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
