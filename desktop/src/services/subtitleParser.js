export class SubtitleParser {
  /**
   * Convert timestamp string (SRT or VTT) to milliseconds
   * Supports:
   *  - 00:01:23,456 or 00:01:23.456
   *  - 01:23.456 or 01:23,456
   *  - 01:23
   */
  static parseTimeToMs(timeStr) {
    if (!timeStr) return 0;
    const clean = timeStr.trim().replace(',', '.');
    const parts = clean.split(':');

    if (parts.length === 3) {
      const h = parseFloat(parts[0]) || 0;
      const m = parseFloat(parts[1]) || 0;
      const s = parseFloat(parts[2]) || 0;
      return Math.round((h * 3600 + m * 60 + s) * 1000);
    }

    if (parts.length === 2) {
      const m = parseFloat(parts[0]) || 0;
      const s = parseFloat(parts[1]) || 0;
      return Math.round((m * 60 + s) * 1000);
    }

    const s = parseFloat(clean) || 0;
    return Math.round(s * 1000);
  }

  /**
   * Format milliseconds to MM:SS or HH:MM:SS (optional subseconds)
   */
  static formatMs(ms, includeSubSec = false) {
    if (isNaN(ms) || ms < 0) return includeSubSec ? '00:00.00' : '00:00';
    const totalSecs = Math.floor(ms / 1000);
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    const sub = Math.floor((ms % 1000) / 10);

    const pad = (n) => n.toString().padStart(2, '0');
    let base = `${pad(m)}:${pad(s)}`;
    if (h > 0) base = `${pad(h)}:${base}`;
    if (includeSubSec) base = `${base}.${pad(sub)}`;
    return base;
  }

  /**
   * Parse full SRT / VTT / TXT content into raw subtitle entries
   * Automatically detects:
   * 1. Standard SRT with numeric counter and "-->" arrow timestamps
   * 2. WebVTT format
   * 3. Inline bracket timestamps "[00:15] Dialog text"
   * 4. Plain TXT files where dialogue lines / paragraphs are separated by newline gaps
   */
  static parse(content, videoDurationMs = 0) {
    if (!content || typeof content !== 'string') return [];

    // Safety Guard: Reject oversized strings (> 5MB) or binary files (e.g. accidental WAV/media file)
    if (content.length > 5 * 1024 * 1024) {
      console.warn('SubtitleParser: Content exceeds 5MB, possible binary file.');
      return [];
    }

    const sample = content.slice(0, 512);
    if (sample.includes('\0') || sample.startsWith('RIFF') || sample.startsWith('ID3')) {
      console.warn('SubtitleParser: Detected binary file signature, cannot parse as text.');
      return [];
    }

    // Attempt 1: Parse standard SRT or WebVTT with timestamps
    const srtResults = this.parseSrtOrVtt(content);
    if (srtResults.length > 0) {
      return srtResults;
    }

    // Attempt 2: Parse as TXT / Script file where each dialogue block is separated by newlines
    return this.parseTxt(content, videoDurationMs);
  }

  static parseSrtOrVtt(content) {
    const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const results = [];

    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();

      // Skip empty lines, WEBVTT headers, or single numeric counter lines
      if (!line || line.startsWith('WEBVTT') || line.startsWith('NOTE') || line.startsWith('X-TIMESTAMP')) {
        i++;
        continue;
      }

      // Check for SRT / VTT time range: "00:00:01.000 --> 00:00:04.500"
      const arrowMatch = line.match(/([\d:,.]+)\s*-->\s*([\d:,.]+)/);
      if (arrowMatch) {
        const startMs = this.parseTimeToMs(arrowMatch[1]);
        const endMs = Math.max(startMs + 500, this.parseTimeToMs(arrowMatch[2]));
        i++;

        // Collect all text lines following the timestamp
        const textParts = [];
        while (i < lines.length) {
          const textLine = lines[i].trim();
          if (!textLine) break; // End of subtitle block
          if (textLine.includes('-->')) break; // Next timestamp
          // Strip HTML tags like <b>, <i>, <font>
          const cleanText = textLine.replace(/<[^>]+>/g, '').trim();
          if (cleanText) textParts.push(cleanText);
          i++;
        }

        const text = textParts.join(' ');
        if (text) {
          results.push({ startMs, endMs, text, isAutoTimed: false });
        }
        continue;
      }

      // Fallback: Inline format like "[00:15] Dialog text" or "01:23 Dialog text"
      const inlineMatch = line.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\]?\s*[-:]?\s*(.+)$/);
      if (inlineMatch) {
        const startMs = this.parseTimeToMs(inlineMatch[1]);
        const text = inlineMatch[2].replace(/<[^>]+>/g, '').trim();
        if (text) {
          results.push({ startMs, endMs: startMs + 3000, text, isAutoTimed: false });
        }
      }

      i++;
    }

    return results;
  }

  /**
   * Parse TXT files where dialogue lines / paragraphs are separated by newline gaps
   */
  static parseTxt(content, videoDurationMs = 0) {
    if (!content) return [];
    const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!normalized) return [];

    // Split by empty lines / newline gap if available, otherwise by single newlines
    let rawBlocks = [];
    if (/\n\s*\n/.test(normalized)) {
      rawBlocks = normalized.split(/\n\s*\n/);
    } else {
      rawBlocks = normalized.split('\n');
    }

    const blocks = rawBlocks
      .map((b) => b.trim())
      .filter((b) => b.length > 0 && !b.startsWith('#') && !b.startsWith('//'));

    if (blocks.length === 0) return [];

    const totalLines = blocks.length;
    const defaultDuration = videoDurationMs > 0
      ? Math.max(1000, Math.floor(videoDurationMs / totalLines))
      : 3000;

    return blocks.map((block, index) => {
      // Merge internal newlines of a single paragraph block cleanly
      const cleanText = block.replace(/\n+/g, ' ').trim();
      const startMs = index * defaultDuration;
      const endMs = (videoDurationMs > 0 && index === totalLines - 1)
        ? videoDurationMs
        : startMs + defaultDuration;

      return {
        startMs,
        endMs,
        text: cleanText,
        isAutoTimed: true,
      };
    });
  }
}
