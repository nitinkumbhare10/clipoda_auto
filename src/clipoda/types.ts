export interface ClipodaFrame {
  id: string;
  timeMs: number; // in milliseconds
  formattedTime: string; // e.g. "00:04.50"
  uri: string; // File URI of screenshot image
  lineIndex: number; // Corresponding subtitle line index
  frameIndexInLine: number; // 0, 1, 2...
}

export interface SubtitleLine {
  id: string;
  index: number; // 0, 1, 2...
  startTimeMs: number;
  endTimeMs: number;
  formattedStart: string; // e.g. "00:02"
  formattedEnd: string; // e.g. "00:05"
  text: string;
  frames: ClipodaFrame[]; // screenshots captured for this line
}

export interface ClipodaProject {
  id: string;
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
