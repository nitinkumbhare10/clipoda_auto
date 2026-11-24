import React, { useState } from 'react';
import { FileText, Sparkles, X, FileCode } from 'lucide-react';

export function PasteSubtitlesModal({ isOpen, onClose, onSubmit }) {
  const [text, setText] = useState('');

  const sampleSRT = `1
00:00:01,000 --> 00:00:04,500
Welcome to this video tutorial!

2
00:00:05,000 --> 00:00:08,200
Today we are checking out Clipoda screenshots and subtitles.

3
00:00:08,500 --> 00:00:12,000
Every second generates 2 high quality frame captures automatically!`;

  const sampleTXT = `Line 1: Welcome to Clipoda video frame screenshot tool!

Line 2: Each line separated by a newline gap is automatically captured across your video.

Line 3: Set custom rates from 1 to 5 shots per second with millisecond accuracy.`;

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmit(text.trim());
    setText('');
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-header-left">
            <div className="modal-icon-circle">
              <FileText size={18} />
            </div>
            <h2 className="modal-title">Paste Subtitles / Script</h2>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p className="modal-subtitle">
          Paste standard SRT, WebVTT, or plain TXT lines (each dialogue separated by a newline gap).
        </p>

        <div className="sample-btn-group">
          <button
            type="button"
            className="sample-btn"
            onClick={() => setText(sampleSRT)}
          >
            <Sparkles size={14} />
            <span>Fill Sample SRT</span>
          </button>

          <button
            type="button"
            className="sample-btn"
            onClick={() => setText(sampleTXT)}
          >
            <FileCode size={14} />
            <span>Fill Sample TXT</span>
          </button>
        </div>

        <textarea
          className="modal-textarea"
          rows={8}
          placeholder={`Paste SRT/VTT format or plain TXT lines:\n\nLine 1: First dialogue text...\n\nLine 2: Second dialogue text...`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!text.trim()}
            onClick={handleSubmit}
          >
            Use Text
          </button>
        </div>
      </div>
    </div>
  );
}
