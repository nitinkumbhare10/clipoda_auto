import { ClipodaFrame, SubtitleLine } from '../types';

export interface SemanticMatchSuggestion {
  lineIndex: number;
  lineId: string;
  lineText: string;
  formattedStart?: string;
  formattedEnd?: string;
  startTimeMs?: number;
  suggestedFrame: ClipodaFrame;
  confidence: number;
  confidenceLevel: 'high' | 'medium' | 'low';
  reason: string;
  alternatives: { frame: ClipodaFrame; percent: number }[];
  accepted: boolean;
  engine?: string;
}

export class SemanticFrameMatcher {
  /**
   * Calculate relevance score between a line and candidate frame
   */
  static calculateRelevance(line: SubtitleLine, frame: ClipodaFrame): number {
    const start = line.startTimeMs || 0;
    const end = Math.max(start + 500, line.endTimeMs || start + 2000);
    const dur = end - start;
    const t = frame.timeMs;

    let temporalScore = 0;

    if (t >= start && t <= end) {
      // Inside spoken window: peak around sweet spot (20% to 60% of speech)
      const relativePos = (t - start) / dur;
      const distToSweetSpot = Math.abs(relativePos - 0.4);
      temporalScore = 0.95 - distToSweetSpot * 0.15;
    } else if (t < start) {
      // Prior reaction shot (within 1.8s)
      const diffMs = start - t;
      if (diffMs <= 1800) {
        temporalScore = 0.85 * Math.exp(-Math.pow(diffMs / 800, 2));
      } else {
        temporalScore = 0.4 * Math.exp(-Math.pow(diffMs / 2500, 2));
      }
    } else {
      // Lingering reaction (within 2s)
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

    if (text.includes('?') || text.includes('!')) {
      textBonus += 0.03;
    }

    const actionWords = /\b(look|see|watch|run|stop|come|go|wait|who|what|why|where|how|no|yes)\b/i;
    if (actionWords.test(text)) {
      textBonus += 0.02;
    }

    const composite = temporalScore * 0.95 + textBonus;
    return Math.min(0.99, Math.max(0.1, composite));
  }

  /**
   * Run semantic auto-matching across all lines and frames
   */
  static matchLinesToFrames(
    lines: SubtitleLine[],
    allFrames: ClipodaFrame[],
    onProgress?: (progress: { current: number; total: number; percent: number }) => void
  ): SemanticMatchSuggestion[] {
    if (!lines || lines.length === 0 || !allFrames || allFrames.length === 0) {
      return [];
    }

    const suggestions: SemanticMatchSuggestion[] = [];
    const totalLines = lines.length;

    for (let i = 0; i < totalLines; i++) {
      const line = lines[i];
      const start = line.startTimeMs || 0;
      const end = line.endTimeMs || start + 2000;

      const searchStart = Math.max(0, start - 3000);
      const searchEnd = end + 3000;

      let candidateFrames = allFrames.filter(
        (f) => f.timeMs >= searchStart && f.timeMs <= searchEnd
      );

      if (candidateFrames.length === 0) {
        candidateFrames = [...allFrames]
          .sort((a, b) => Math.abs(a.timeMs - start) - Math.abs(b.timeMs - start))
          .slice(0, 10);
      }

      const scoredCandidates = candidateFrames.map((f) => {
        const score = SemanticFrameMatcher.calculateRelevance(line, f);
        return {
          frame: f,
          score,
          percent: Math.round(score * 100),
        };
      });

      scoredCandidates.sort((a, b) => b.score - a.score);

      const bestCandidate = scoredCandidates[0] || {
        frame: allFrames[0],
        score: 0.5,
        percent: 50,
      };

      const topPercent = bestCandidate.percent;
      let level: 'high' | 'medium' | 'low' = 'high';
      if (topPercent < 65) level = 'low';
      else if (topPercent < 85) level = 'medium';

      let reason = 'Spoken Timing Match';
      if (level === 'high') {
        reason = `Direct Timing Match (${bestCandidate.frame.formattedTime})`;
      } else if (level === 'medium') {
        reason = `Estimated Scene Context (${bestCandidate.frame.formattedTime})`;
      } else {
        reason = 'Low Confidence Context • Review Recommended';
      }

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
        accepted: level === 'high',
        engine: 'Offline Heuristic Engine',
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
