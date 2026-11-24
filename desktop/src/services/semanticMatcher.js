/**
 * Semantic & Intelligent Frame Matcher for Subtitle Lines
 * Combines temporal Gaussian distribution, visual variance scoring,
 * speech rhythm heuristics, and alternative ranking for Human-in-the-Loop review.
 */

export class SemanticFrameMatcher {
  /**
   * Fast image brightness and variance calculation from Base64/DataURL
   * Helps filter out black frames, washed out frames, or flat transitions.
   */
  static analyzeImageLuma(imgElement) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 48; // small sample for ultra-fast calculation
      canvas.height = 27;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(imgElement, 0, 0, 48, 27);
      const data = ctx.getImageData(0, 0, 48, 27).data;

      let sum = 0;
      let sumSq = 0;
      const totalPixels = 48 * 27;

      for (let i = 0; i < data.length; i += 4) {
        // Standard Rec. 601 luma formula
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        sum += luma;
        sumSq += luma * luma;
      }

      const meanLuma = sum / totalPixels;
      const variance = Math.sqrt(Math.max(0, sumSq / totalPixels - meanLuma * meanLuma));

      // Quality factor: penalty for too dark (< 20) or too washed out (> 245) or flat variance (< 10)
      let qualityScore = 1.0;
      if (meanLuma < 25) qualityScore *= 0.4;
      else if (meanLuma > 240) qualityScore *= 0.5;
      if (variance < 15) qualityScore *= 0.6;

      return { meanLuma, variance, qualityScore };
    } catch {
      return { meanLuma: 128, variance: 50, qualityScore: 1.0 };
    }
  }

  /**
   * Calculate relevance score between a line and candidate frame
   */
  static calculateRelevance(line, frame, qualityScore = 1.0) {
    const start = line.startTimeMs || 0;
    const end = Math.max(start + 500, line.endTimeMs || start + 2000);
    const mid = (start + end) / 2;
    const dur = end - start;

    const t = frame.timeMs;

    let temporalScore = 0;

    if (t >= start && t <= end) {
      // Inside spoken window: peak around early-mid window (characters deliver facial expression as speech starts)
      const relativePos = (t - start) / dur; // 0 to 1
      // Optimal window is 20% to 60% of speech
      const distToSweetSpot = Math.abs(relativePos - 0.4);
      temporalScore = 0.95 - distToSweetSpot * 0.15; // 0.86 to 0.95
    } else if (t < start) {
      // Slightly before dialogue (reaction shot prior) - within 1.5s
      const diffMs = start - t;
      if (diffMs <= 1800) {
        temporalScore = 0.85 * Math.exp(-Math.pow(diffMs / 800, 2));
      } else {
        temporalScore = 0.4 * Math.exp(-Math.pow(diffMs / 2500, 2));
      }
    } else {
      // Slightly after dialogue (consequence/lingering reaction) - within 2s
      const diffMs = t - end;
      if (diffMs <= 2000) {
        temporalScore = 0.8 * Math.exp(-Math.pow(diffMs / 900, 2));
      } else {
        temporalScore = 0.35 * Math.exp(-Math.pow(diffMs / 3000, 2));
      }
    }

    // Text semantic cues
    const text = (line.text || '').trim();
    let textBonus = 0;

    // Questions / exclamation points indicate expressive reaction shots
    if (text.includes('?') || text.includes('!')) {
      textBonus += 0.03;
    }

    // Key semantic action words
    const actionWords = /\b(look|see|watch|run|stop|come|go|wait|who|what|why|where|how|no|yes)\b/i;
    if (actionWords.test(text)) {
      textBonus += 0.02;
    }

    // Combined confidence (0 to 1)
    const composite = (temporalScore * 0.85 + textBonus) * qualityScore;
    const clamped = Math.min(0.99, Math.max(0.1, composite));

    return clamped;
  }

  /**
   * Run semantic auto-matching across all lines and frames
   * @param {Array} lines Subtitle lines
   * @param {Array} allFrames Extracted frames
   * @param {Function} onProgress Progress callback ({ current, total, percent })
   * @returns {Promise<Array>} Array of suggestion objects for Human-in-the-Loop review
   */
  static async matchLinesToFrames(lines, allFrames, onProgress) {
    if (!lines || lines.length === 0 || !allFrames || allFrames.length === 0) {
      return [];
    }

    const suggestions = [];
    const totalLines = lines.length;

    // Cache image quality for unique frames to avoid repeated canvas drawing
    const frameQualityCache = new Map();

    const getFrameQuality = async (frame) => {
      if (frameQualityCache.has(frame.id)) {
        return frameQualityCache.get(frame.id);
      }

      if (!frame.uri || !frame.uri.startsWith('data:image')) {
        frameQualityCache.set(frame.id, 1.0);
        return 1.0;
      }

      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const res = SemanticFrameMatcher.analyzeImageLuma(img);
          frameQualityCache.set(frame.id, res.qualityScore);
          resolve(res.qualityScore);
        };
        img.onerror = () => {
          frameQualityCache.set(frame.id, 1.0);
          resolve(1.0);
        };
        img.src = frame.uri;
      });
    };

    // Pre-calculate candidate frames for each line
    for (let i = 0; i < totalLines; i++) {
      const line = lines[i];
      const start = line.startTimeMs || 0;
      const end = line.endTimeMs || start + 2000;

      // Find all frames within -3s to +3s window of this dialogue
      const searchStart = Math.max(0, start - 3000);
      const searchEnd = end + 3000;

      let candidateFrames = allFrames.filter(
        (f) => f.timeMs >= searchStart && f.timeMs <= searchEnd
      );

      // If no frames in tight window, broaden to nearest 10 frames
      if (candidateFrames.length === 0) {
        candidateFrames = [...allFrames]
          .sort((a, b) => Math.abs(a.timeMs - start) - Math.abs(b.timeMs - start))
          .slice(0, 10);
      }

      // Score all candidates
      const scoredCandidates = [];
      for (const f of candidateFrames) {
        const qScore = await getFrameQuality(f);
        const score = SemanticFrameMatcher.calculateRelevance(line, f, qScore);
        scoredCandidates.push({
          frame: f,
          score,
          percent: Math.round(score * 100),
        });
      }

      // Sort by highest score descending
      scoredCandidates.sort((a, b) => b.score - a.score);

      const bestCandidate = scoredCandidates[0] || {
        frame: allFrames[0],
        score: 0.5,
        percent: 50,
      };

      const topPercent = bestCandidate.percent;
      let level = 'high';
      if (topPercent < 65) level = 'low';
      else if (topPercent < 85) level = 'medium';

      let reason = 'Spoken Timing Match';
      if (level === 'high') {
        reason = `Direct Timing Match (${bestCandidate.frame.formattedTime})`;
      } else if (level === 'medium') {
        reason = `Estimated Scene Context (${bestCandidate.frame.formattedTime})`;
      } else {
        reason = `Low Confidence Context • Review Recommended`;
      }

      // Collect top 4 alternatives (excluding the best match)
      const alternatives = scoredCandidates
        .filter((c) => c.frame.id !== bestCandidate.frame.id)
        .slice(0, 4)
        .map((c) => ({
          frame: c.frame,
          percent: c.percent,
        }));

      suggestions.push({
        lineIndex: line.index,
        lineId: line.id,
        lineText: line.text,
        formattedStart: line.formattedStart,
        formattedEnd: line.formattedEnd,
        startTimeMs: line.startTimeMs,
        suggestedFrame: bestCandidate.frame,
        confidence: topPercent,
        confidenceLevel: level,
        reason,
        alternatives,
        accepted: level === 'high', // Pre-check high confidence matches for 1-click apply
      });

      if (onProgress) {
        onProgress({
          current: i + 1,
          total: totalLines,
          percent: Math.round(((i + 1) / totalLines) * 100),
        });
      }
    }

    return suggestions;
  }
}
