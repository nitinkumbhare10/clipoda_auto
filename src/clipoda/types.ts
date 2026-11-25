export interface ClipodaFrame {
  id: string;
  index: number; // 0, 1, 2... global index in video
  timeMs: number; // in milliseconds
  formattedTime: string; // e.g. "00:04.50"
  uri: string; // File URI of screenshot image
}

export interface SubtitleLine {
  id: string;
  index: number; // 0, 1, 2...
  text: string;
  startTimeMs?: number;
  endTimeMs?: number;
  formattedStart?: string;
  formattedEnd?: string;
  boundFrame?: ClipodaFrame | null; // The screenshot locked/bound to this line
  boundClip?: {
    startSec: number;
    endSec: number;
    formattedStart: string;
    formattedEnd: string;
    durationSec: number;
  } | null;
}

export interface ClipodaProject {
  id: string;
  type?: 'screenshots' | 'video_clips';
  videoUri: string;
  videoName: string;
  videoDurationMs: number;
  subtitleFileName?: string;
  fps: number; // Screenshots per second (default 2)
  totalLines: number;
  totalFrames: number;
  lines: SubtitleLine[];
  allFrames: ClipodaFrame[];
  createdAt: string;
}
