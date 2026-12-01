import React, { useState } from 'react';
import { Scissors, Lock, KeyRound, Eye, EyeOff, AlertCircle, ShieldCheck, Loader2 } from 'lucide-react';
import { AuthService } from '../services/authService';

export function LockScreenModal({ onAuthenticated, initialError }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(initialError || '');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim()) {
      setErrorMessage('Please enter the access password.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const result = await AuthService.validatePassword(password);
      if (result.success) {
        setSuccessMessage(result.message || 'Access Granted!');
        setTimeout(() => {
          onAuthenticated();
        }, 500);
      } else {
        setErrorMessage(result.error || 'Invalid password. Access denied.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Verification error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'radial-gradient(ellipse at top, #0f172a 0%, #030712 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          background: 'rgba(17, 24, 39, 0.95)',
          border: '1px solid rgba(56, 189, 248, 0.25)',
          borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 35px rgba(56, 189, 248, 0.15)',
          padding: '36px 32px',
          textAlign: 'center',
          color: '#f8fafc',
          backdropFilter: 'blur(20px)',
        }}
      >
        {/* Glowing Scissors Icon Badge */}
        <div
          style={{
            width: '72px',
            height: '72px',
            margin: '0 auto 20px auto',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2) 0%, rgba(129, 140, 248, 0.2) 100%)',
            border: '2px solid rgba(56, 189, 248, 0.5)',
            borderRadius: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 25px rgba(56, 189, 248, 0.3)',
          }}
        >
          <Scissors size={36} color="#38bdf8" style={{ transform: 'rotate(-45deg)' }} />
        </div>

        {/* Header */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.3)', borderRadius: '20px', padding: '4px 12px', marginBottom: '12px' }}>
          <Lock size={12} color="#38bdf8" />
          <span style={{ fontSize: '11px', fontWeight: '700', color: '#38bdf8', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            Protected Software
          </span>
        </div>

        <h2 style={{ fontSize: '24px', fontWeight: '800', margin: '0 0 8px 0', letterSpacing: '-0.5px' }}>
          Auto Clipoda Pro
        </h2>
        <p style={{ fontSize: '13px', color: '#94a3b8', margin: '0 0 28px 0', lineHeight: '1.5' }}>
          Please enter your master password to unlock and access the software.
        </p>

        {/* Error Alert */}
        {errorMessage && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '12px',
              padding: '10px 14px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              textAlign: 'left',
            }}
          >
            <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '12.5px', color: '#fca5a5', lineHeight: '1.4' }}>
              {errorMessage}
            </span>
          </div>
        )}

        {/* Success Alert */}
        {successMessage && (
          <div
            style={{
              background: 'rgba(34, 197, 94, 0.15)',
              border: '1px solid rgba(34, 197, 94, 0.4)',
              borderRadius: '12px',
              padding: '10px 14px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              textAlign: 'left',
            }}
          >
            <ShieldCheck size={18} color="#22c55e" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '12.5px', color: '#86efac', fontWeight: '600' }}>
              {successMessage}
            </span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div style={{ position: 'relative', marginBottom: '20px', textAlign: 'left' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#cbd5e1', marginBottom: '8px' }}>
              Access Password
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <div style={{ position: 'absolute', left: '14px', color: '#64748b', display: 'flex', alignItems: 'center' }}>
                <KeyRound size={18} />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password..."
                disabled={isLoading}
                autoFocus
                style={{
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.8)',
                  border: '1px solid rgba(71, 85, 105, 0.6)',
                  borderRadius: '12px',
                  padding: '13px 44px 13px 42px',
                  color: '#ffffff',
                  fontSize: '14px',
                  outline: 'none',
                  transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#38bdf8';
                  e.target.style.boxShadow = '0 0 0 3px rgba(56, 189, 248, 0.2)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = 'rgba(71, 85, 105, 0.6)';
                  e.target.style.boxShadow = 'none';
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            style={{
              width: '100%',
              background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
              border: 'none',
              borderRadius: '12px',
              padding: '13px',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: '700',
              cursor: isLoading ? 'default' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)',
              transition: 'transform 0.15s ease, filter 0.15s ease',
            }}
            onMouseOver={(e) => {
              if (!isLoading) e.currentTarget.style.filter = 'brightness(1.1)';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.filter = 'none';
            }}
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Verifying Access...</span>
              </>
            ) : (
              <>
                <Lock size={16} />
                <span>Unlock Auto Clipoda</span>
              </>
            )}
          </button>
        </form>

        {/* Footer */}
        <div style={{ marginTop: '24px', paddingTop: '18px', borderTop: '1px solid rgba(51, 65, 85, 0.5)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#64748b' }}>
          <span>Auto Clipoda Pro v1.0</span>
          <span>Remote License Active</span>
        </div>
      </div>
    </div>
  );
}
