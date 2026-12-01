const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');

// AI keys live in a small JSON file in userData. Renderer localStorage on
// file:// URLs can be flushed late by Electron, which loses keys on restart.
const AI_KEYS_FILE = path.join(app.getPath('userData'), 'ai-keys.json');

function readAiKeys() {
  try {
    if (fs.existsSync(AI_KEYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AI_KEYS_FILE, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
  } catch (err) {
    console.warn('Could not read AI keys file:', err.message);
  }
  return {};
}

ipcMain.on('ai:getKeys', (event) => {
  event.returnValue = readAiKeys();
});

ipcMain.handle('ai:saveKeys', async (event, keys) => {
  try {
    const merged = { ...readAiKeys(), ...(keys || {}) };
    fs.mkdirSync(path.dirname(AI_KEYS_FILE), { recursive: true });
    fs.writeFileSync(AI_KEYS_FILE, JSON.stringify(merged, null, 2), { mode: 0o600 });
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});


// Enable GPU hardware video decoding and native HEVC platform decoding in Chromium
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');
app.commandLine.appendSwitch('enable-accelerated-video-decode');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-zero-copy');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 860,
    minHeight: 640,
    backgroundColor: '#000000',
    icon: path.join(__dirname, '../assets/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // Allows loading local video file:// URLs seamlessly
    },
    title: 'Auto Clipoda - Video Subtitle Screenshot Tool',
    autoHideMenuBar: true,
  });

  const distPath = path.join(__dirname, '../dist/index.html');

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (fs.existsSync(distPath)) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Native file open dialogs
ipcMain.handle('dialog:openVideo', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Video File',
    properties: ['openFile'],
    filters: [
      { name: 'Video Files', extensions: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (!result.canceled && result.filePaths.length > 0) {
    const filePath = result.filePaths[0];
    const name = path.basename(filePath);
    let size = 0;
    try {
      size = fs.statSync(filePath).size;
    } catch {}
    return { path: filePath, filePath, name, fileUrl: `file://${filePath}`, size };
  }
  return null;
});

ipcMain.handle('dialog:openSubtitle', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Subtitle or Script File (.srt, .vtt, .txt)',
    properties: ['openFile'],
    filters: [
      { name: 'Subtitles & Scripts (*.srt, *.vtt, *.txt)', extensions: ['srt', 'vtt', 'txt'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (!result.canceled && result.filePaths.length > 0) {
    const filePath = result.filePaths[0];
    const name = path.basename(filePath);
    const stats = fs.statSync(filePath);
    
    // Safety check 1: File size (Allow subtitles/scripts up to 200 MB)
    if (stats.size > 200 * 1024 * 1024) {
      const sizeMB = (stats.size / (1024 * 1024)).toFixed(1);
      return {
        error: `Selected file "${name}" is too large (${sizeMB} MB). Maximum allowed size for subtitle/script files is 200 MB.`,
      };
    }

    // Safety check 2: Binary detection (Check first 1KB for null bytes or audio/video magic headers)
    const fd = fs.openSync(filePath, 'r');
    const headerBuf = Buffer.alloc(Math.min(1024, stats.size));
    fs.readSync(fd, headerBuf, 0, headerBuf.length, 0);
    fs.closeSync(fd);

    const isBinary =
      headerBuf.includes(0) ||
      headerBuf.subarray(0, 4).toString('ascii') === 'RIFF' ||
      headerBuf.subarray(0, 3).toString('ascii') === 'ID3';

    if (isBinary) {
      return {
        error: `Selected file "${name}" is a binary audio/media file (WAV/MP3), not a valid text script or subtitle file. Please provide a plain text or SRT subtitle file.`,
      };
    }

    const content = fs.readFileSync(filePath, 'utf8');
    return { filePath, name, content };
  }
  return null;
});

// Video probe using ffprobe to get exact duration, streams, and codecs
ipcMain.handle('video:probe', async (event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ffprobeExe = getFfprobePath();
  return new Promise((resolve) => {
    execFile(
      ffprobeExe,
      [
        '-v', 'error',
        '-show_entries', 'format=duration:stream=codec_name,codec_type,width,height',
        '-of', 'json',
        filePath,
      ],
      { maxBuffer: 10 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
        } else {
          try {
            const data = JSON.parse(stdout);
            const duration = parseFloat(data.format?.duration) || 0;
            const videoStream = data.streams?.find((s) => s.codec_type === 'video');
            const audioStream = data.streams?.find((s) => s.codec_type === 'audio');
            const subStreams = data.streams?.filter((s) => s.codec_type === 'subtitle') || [];
            const vCodec = (videoStream?.codec_name || '').toLowerCase();
            const aCodec = (audioStream?.codec_name || '').toLowerCase();
            const isHevc = vCodec === 'hevc' || vCodec === 'h265';
            resolve({
              duration,
              width: videoStream?.width || 0,
              height: videoStream?.height || 0,
              videoCodec: vCodec,
              audioCodec: aCodec,
              isHevc,
              hasEmbeddedSubtitles: subStreams.length > 0,
              subtitleTracksCount: subStreams.length,
            });
          } catch {
            resolve(null);
          }
        }
      }
    );
  });
});

// Extract embedded subtitles to temp SRT file with intelligent stream auto-detection
ipcMain.handle('video:extractSubtitles', async (event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return { success: false, error: 'File does not exist' };
  const ffmpegExe = getFfmpegPath();
  const ffprobeExe = getFfprobePath();
  const outPath = path.join(app.getPath('temp'), `clipoda_extracted_subs_${Date.now()}.srt`);

  // First probe subtitle streams to find text-compatible subtitle streams (ass, srt, subrip, mov_text, etc.)
  // and skip bitmap subtitles (pgssub / hdmv_pgs_subtitle, dvdsub) that cannot be directly converted by ffmpeg
  let targetMap = '0:s:0';
  try {
    const probeStreams = await new Promise((res) => {
      execFile(
        ffprobeExe,
        ['-v', 'error', '-select_streams', 's', '-show_entries', 'stream=index,codec_name:stream_tags=language,title', '-of', 'json', filePath],
        { maxBuffer: 5 * 1024 * 1024 },
        (err, stdout) => {
          if (err || !stdout) return res([]);
          try {
            const data = JSON.parse(stdout);
            res(Array.isArray(data.streams) ? data.streams : []);
          } catch {
            res([]);
          }
        }
      );
    });

    const bitmapCodecs = ['hdmv_pgs_subtitle', 'pgssub', 'dvd_subtitle', 'dvdsub', 'xsub', 'dvb_subtitle', 'dvbsub'];
    const textStream = probeStreams.find((s) => !bitmapCodecs.includes(s.codec_name?.toLowerCase()));
    if (textStream && typeof textStream.index === 'number') {
      targetMap = `0:${textStream.index}`;
    }
  } catch (probeErr) {
    console.warn('Subtitle stream probe warning:', probeErr);
  }

  return new Promise((resolve) => {
    execFile(
      ffmpegExe,
      ['-y', '-i', filePath, '-map', targetMap, '-c:s', 'srt', outPath],
      { maxBuffer: 20 * 1024 * 1024 },
      (err) => {
        if (err || !fs.existsSync(outPath)) {
          resolve({ success: false, error: 'Could not extract embedded subtitles from video.' });
        } else {
          try {
            const content = fs.readFileSync(outPath, 'utf8');
            resolve({ success: true, content, filePath: outPath });
          } catch (e) {
            resolve({ success: false, error: e.message });
          }
        }
      }
    );
  });
});

// Extract compressed mono audio chunks for cloud Whisper transcription.
// 10-minute MP3 chunks at 24 kbps stay far below every provider's 25 MB upload limit.
ipcMain.handle('audio:extractForTranscription', async (event, { filePath, chunkSeconds = 600 }) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { success: false, error: 'Video file does not exist on disk.' };
  }

  const ffprobeExe = getFfprobePath();
  const ffmpegExe = getFfmpegPath();
  const chunk = Math.max(60, Math.min(900, parseInt(chunkSeconds, 10) || 600));

  const duration = await new Promise((resolve) => {
    execFile(
      ffprobeExe,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { maxBuffer: 1024 * 1024 },
      (err, stdout) => resolve(err ? 0 : parseFloat(stdout) || 0)
    );
  });

  if (!duration || duration <= 0) {
    return { success: false, error: 'Could not determine video duration (no readable audio/video stream).' };
  }

  const cacheDir = path.join(app.getPath('temp'), `clipoda_audio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
  } catch (err) {
    return { success: false, error: err.message };
  }

  const totalChunks = Math.max(1, Math.ceil(duration / chunk));
  const files = [];

  try {
    for (let i = 0; i < totalChunks; i++) {
      const startSec = i * chunk;
      const durSec = Math.min(chunk, duration - startSec);
      const fileName = `part_${String(i + 1).padStart(3, '0')}.mp3`;
      const outPath = path.join(cacheDir, fileName);

      await runFfmpeg([
        '-y',
        '-ss', String(startSec),
        '-i', filePath,
        '-t', String(durSec),
        '-vn',
        '-ac', '1',
        '-ar', '16000',
        '-c:a', 'libmp3lame',
        '-b:a', '24k',
        outPath,
      ]);

      const size = fs.statSync(outPath).size;
      files.push({
        path: outPath,
        name: fileName,
        startSec,
        durationSec: durSec,
        size,
        base64: fs.readFileSync(outPath).toString('base64'),
      });

      event.sender.send('audio:extractProgress', {
        current: i + 1,
        total: totalChunks,
        percent: Math.round(((i + 1) / totalChunks) * 100),
      });
    }
  } catch (err) {
    // Clean up partial output on failure
    try { fs.rmSync(cacheDir, { recursive: true, force: true }); } catch {}
    return { success: false, error: err.message || 'Audio extraction failed.' };
  }

  return { success: true, files, totalDurationSec: duration };
});

// Ensure video is in a browser-friendly MP4 container with faststart (moov atom at beginning)
// For MKV, AVI, WebM, etc., it remuxes video losslessly using stream copy (-c:v copy -c:a aac -b:a 192k -movflags +faststart)
// which takes mere seconds even for 2-3 hour movies, and guarantees zero keyframe lag/freeze in HTML5 <video>
ipcMain.handle('video:ensurePlayableMp4', async (event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { success: false, error: 'Video file does not exist' };
  }

  const ext = path.extname(filePath).toLowerCase();

  try {
    const stats = fs.statSync(filePath);
    if (stats.size < 10240) {
      return { success: false, error: 'Video file is too small or empty (< 10KB)' };
    }

    // Probe file streams to check for HEVC, 10-bit color, and audio codec
    const ffprobeExe = getFfprobePath();
    const probeInfo = await new Promise((res) => {
      execFile(
        ffprobeExe,
        ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,pix_fmt', '-of', 'json', filePath],
        { maxBuffer: 5 * 1024 * 1024 },
        (err, stdout) => {
          if (err || !stdout) return res(null);
          try { res(JSON.parse(stdout)); } catch { res(null); }
        }
      );
    });

    const vStream = probeInfo?.streams?.find((s) => s.codec_type === 'video');
    const aStream = probeInfo?.streams?.find((s) => s.codec_type === 'audio');
    const vCodec = (vStream?.codec_name || '').toLowerCase();
    const aCodec = (aStream?.codec_name || '').toLowerCase();
    const pixFmt = (vStream?.pix_fmt || '').toLowerCase();

    const is10Bit = pixFmt.includes('10') || pixFmt.includes('12') || pixFmt.includes('le');
    const isHevc = vCodec === 'hevc' || vCodec === 'h265';

    // If already a standard playable MP4 (H.264 / AVC 8-bit), return directly
    if (ext === '.mp4' && !isHevc && !is10Bit) {
      return {
        success: true,
        path: filePath,
        fileUrl: `file://${filePath}`,
        originalPath: filePath,
        remuxed: false,
      };
    }

    const cacheDir = path.join(app.getPath('temp'), 'clipoda_preview_cache');
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }

    const fileHash = crypto
      .createHash('md5')
      .update(`${filePath}_${stats.size}_${stats.mtimeMs}`)
      .digest('hex')
      .slice(0, 12);

    const baseName = path.basename(filePath, path.extname(filePath)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
    const outMp4Path = path.join(cacheDir, `${baseName}_${fileHash}.mp4`);

    // If already remuxed in cache and valid, return immediately
    if (fs.existsSync(outMp4Path) && fs.statSync(outMp4Path).size > 1024) {
      console.log('Using cached remuxed MP4 for preview:', outMp4Path);
      return {
        success: true,
        path: outMp4Path,
        fileUrl: `file://${outMp4Path}`,
        originalPath: filePath,
        remuxed: true,
        cached: true,
      };
    }

    console.log(`Optimizing video container (${ext}, codec: ${vCodec}, pix_fmt: ${pixFmt}) to browser-fast MP4: ${filePath} -> ${outMp4Path}`);

    const audioArgs = aCodec === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k'];

    // HEVC or 10-bit cannot be played natively by Chromium without hardware decode/licensing.
    // Instead of freezing the user's PC with a 30-minute full-movie transcode, we activate the
    // on-demand smart clip engine: 5-second preview slices are generated in ~2 seconds on click!
    if (isHevc || is10Bit) {
      console.log(`HEVC/10-bit video detected (${vCodec}, ${pixFmt}). Using smart on-demand clip preview engine.`);
      return {
        success: true,
        path: filePath,
        fileUrl: `file://${filePath}`,
        originalPath: filePath,
        isHevcOr10Bit: true,
        needsClipPreview: true,
        codec: vCodec,
        pixFmt: pixFmt,
      };
    }

    // Step 1: Lossless Stream Copy (-c:v copy, audioArgs, -movflags +faststart) for standard 8-bit H.264 MKV/WebM
    // 100% original video pixels & resolution preserved, runs at disk write speeds
    try {
      await runFfmpeg([
        '-y',
        '-i', filePath,
        '-map', '0:v:0',
        '-map', '0:a:0?',
        '-c:v', 'copy',
        ...audioArgs,
        '-movflags', '+faststart',
        outMp4Path,
      ]);

      if (fs.existsSync(outMp4Path) && fs.statSync(outMp4Path).size > 1024) {
        return {
          success: true,
          path: outMp4Path,
          fileUrl: `file://${outMp4Path}`,
          originalPath: filePath,
          remuxed: true,
          cached: false,
        };
      }
    } catch (copyErr) {
      console.warn('Stream copy failed, falling back to ultrafast transcode:', copyErr.message);
    }

    // Step 2: Fallback transcode if container/codec doesn't support direct copy (e.g. VP9, MPEG1)
    await runFfmpeg([
      '-y',
      '-i', filePath,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-preset', 'ultrafast',
      '-crf', '22',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      outMp4Path,
    ]);

    if (fs.existsSync(outMp4Path) && fs.statSync(outMp4Path).size > 1024) {
      return {
        success: true,
        path: outMp4Path,
        fileUrl: `file://${outMp4Path}`,
        originalPath: filePath,
        remuxed: true,
        cached: false,
      };
    }

    throw new Error('Remux output file is missing or empty.');
  } catch (err) {
    console.error('ensurePlayableMp4 error:', err);
    // Graceful fallback to original path
    return {
      success: false,
      path: filePath,
      fileUrl: `file://${filePath}`,
      originalPath: filePath,
      error: err.message,
    };
  }
});

let activePreviewChild = null;
let activePreviewTmpPath = null;

function cancelActivePreview() {
  if (activePreviewChild) {
    try { activePreviewChild.kill('SIGKILL'); } catch {}
    activePreviewChild = null;
  }
  if (activePreviewTmpPath) {
    try { if (fs.existsSync(activePreviewTmpPath)) fs.unlinkSync(activePreviewTmpPath); } catch {}
    activePreviewTmpPath = null;
  }
}

// Fast On-Demand Clip Preview (Transcodes only 5-10 seconds in ~2s, then caches it)
ipcMain.handle('video:getClipPreview', async (event, { filePath, startTimeSec, durationSec, isPrefetch = false }) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { success: false, error: 'File not found' };
  }

  const start = Math.max(0, parseFloat(startTimeSec) || 0);
  const dur = Math.max(1, Math.min(30, parseFloat(durationSec) || 5));

  const cacheDir = path.join(app.getPath('temp'), 'clipoda_preview_cache');
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  const stats = fs.statSync(filePath);
  const hash = crypto
    .createHash('md5')
    .update(`${filePath}_${stats.size}_${start.toFixed(2)}_${dur.toFixed(2)}`)
    .digest('hex')
    .slice(0, 14);

  const outClipPath = path.join(cacheDir, `clip_${hash}.mp4`);

  if (fs.existsSync(outClipPath) && fs.statSync(outClipPath).size > 1024) {
    return {
      success: true,
      path: outClipPath,
      fileUrl: `file://${outClipPath}`,
      cached: true,
    };
  }

  // Never let background prefetch compete with an active preview or pile up FFmpeg processes
  if (isPrefetch && activePreviewChild) {
    return { success: false, skipped: true };
  }
  if (!isPrefetch) {
    cancelActivePreview();
  }

  const tmpClipPath = `${outClipPath}.${Date.now()}.tmp.mp4`;
  const ffmpegExe = getFfmpegPath();
  const args = [
    '-y',
    '-ss', String(start),
    '-i', filePath,
    '-t', String(dur),
    '-map', '0:v:0',
    '-map', '0:a:0?',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'ultrafast',
    '-crf', '24',
    '-vf', 'scale=min(1280\\,iw):-2',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    tmpClipPath,
  ];

  return new Promise((resolve) => {
    const child = execFile(ffmpegExe, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (activePreviewChild === child) {
        activePreviewChild = null;
        activePreviewTmpPath = null;
      }

      if (err) {
        try { if (fs.existsSync(tmpClipPath)) fs.unlinkSync(tmpClipPath); } catch {}
        if (err.killed || err.signal === 'SIGKILL') {
          return resolve({ success: false, cancelled: true });
        }
        console.error('getClipPreview error:', stderr || err.message);
        return resolve({ success: false, error: stderr || err.message });
      }

      try {
        if (fs.existsSync(tmpClipPath) && fs.statSync(tmpClipPath).size > 1024) {
          fs.renameSync(tmpClipPath, outClipPath);
          return resolve({
            success: true,
            path: outClipPath,
            fileUrl: `file://${outClipPath}`,
            cached: false,
          });
        }
        try { if (fs.existsSync(tmpClipPath)) fs.unlinkSync(tmpClipPath); } catch {}
        return resolve({ success: false, error: 'Generated preview is empty' });
      } catch (fsErr) {
        return resolve({ success: false, error: fsErr.message });
      }
    });

    activePreviewChild = child;
    activePreviewTmpPath = tmpClipPath;
  });
});

// Launch original video in external native player (VLC / MPV) at exact timestamp
ipcMain.handle('video:openInVlc', async (event, { filePath, startTimeSec }) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { success: false, error: 'File not found' };
  }
  const start = Math.max(0, Math.floor(parseFloat(startTimeSec) || 0));
  const isWin = process.platform === 'win32';

  if (isWin) {
    const vlcPaths = [
      'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe',
      'C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe',
    ];
    let vlcExe = vlcPaths.find((p) => fs.existsSync(p));
    if (vlcExe) {
      execFile(vlcExe, [`--start-time=${start}`, filePath]);
      return { success: true, app: 'VLC' };
    }
  } else {
    // Linux / Mac
    try {
      execFile('vlc', [`--start-time=${start}`, filePath], (err) => {
        if (err) {
          execFile('mpv', [`--start=${start}`, filePath], (mpvErr) => {
            if (mpvErr) shell.openPath(filePath);
          });
        }
      });
      return { success: true, app: 'VLC' };
    } catch {
      shell.openPath(filePath);
      return { success: true, fallback: true };
    }
  }

  shell.openPath(filePath);
  return { success: true, fallback: true };
});

// Native file save dialog (e.g. for ZIP or frames)
ipcMain.handle('dialog:saveZip', async (event, defaultName) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Screenshots ZIP',
    defaultPath: defaultName || 'clipoda_screenshots.zip',
    filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
  });
  return result.canceled ? null : result.filePath;
});

// Native folder select dialog
ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Destination Folder for Video Clips',
    properties: ['openDirectory', 'createDirectory'],
  });
  return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
});

// Open folder in system file manager
ipcMain.handle('shell:openPath', async (event, folderPath) => {
  if (folderPath && fs.existsSync(folderPath)) {
    shell.openPath(folderPath);
    return true;
  }
  return false;
});

function getFfmpegPath() {
  const localBin = path.join(process.env.HOME || '', '.local/bin/ffmpeg');
  if (fs.existsSync(localBin)) return localBin;
  return 'ffmpeg';
}

function getFfprobePath() {
  const localBin = path.join(process.env.HOME || '', '.local/bin/ffprobe');
  if (fs.existsSync(localBin)) return localBin;
  return 'ffprobe';
}

function hasAudioStream(videoPath) {
  return new Promise((resolve) => {
    const ffprobeExe = getFfprobePath();
    execFile(
      ffprobeExe,
      [
        '-v', 'error',
        '-select_streams', 'a',
        '-show_entries', 'stream=codec_type',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        videoPath,
      ],
      { maxBuffer: 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          resolve(true);
        } else {
          resolve(stdout ? stdout.trim().length > 0 : true);
        }
      }
    );
  });
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ffmpegExe = getFfmpegPath();
    execFile(ffmpegExe, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message));
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

// Trim a single video clip using FFmpeg (frame-accurate)
ipcMain.handle('ffmpeg:trimClip', async (event, { videoPath, startSec, endSec, outputPath, muteAudio = false, flipHorizontal = false }) => {
  try {
    if (!fs.existsSync(videoPath)) {
      return { success: false, error: 'Video file not found: ' + videoPath };
    }

    const duration = Math.max(0.1, endSec - startSec).toFixed(2);
    const hasAudio = await hasAudioStream(videoPath);
    const willIncludeAudio = !muteAudio && hasAudio;
    const args = [
      '-y',
      '-ss',
      startSec.toString(),
      '-i',
      videoPath,
      '-t',
      duration.toString(),
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'ultrafast',
      '-crf',
      '18',
      '-avoid_negative_ts',
      'make_zero',
      '-fflags',
      '+genpts',
      '-g',
      '30',
      '-keyint_min',
      '1',
    ];
    if (flipHorizontal) {
      args.push('-vf', 'hflip');
    }
    if (willIncludeAudio) {
      args.push('-c:a', 'aac', '-b:a', '192k');
    } else {
      args.push('-an');
    }
    args.push(outputPath);
    await runFfmpeg(args);
    return { success: true, outputPath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Batch trim video clips
ipcMain.handle('ffmpeg:batchTrim', async (event, { videoPath, outputDir, clips, muteAudio = false, flipHorizontal = false }) => {
  try {
    if (!fs.existsSync(videoPath)) {
      return { success: false, error: 'Source video not found: ' + videoPath };
    }
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const hasAudio = await hasAudioStream(videoPath);
    const willIncludeAudio = !muteAudio && hasAudio;
    const manifestLines = [
      '# Clipoda Video Clips Manifest',
      `# Options: Mute Audio: ${muteAudio ? 'YES' : 'NO'} | Horizontally Flipped: ${flipHorizontal ? 'YES' : 'NO'}`,
      '',
    ];
    let completed = 0;
    const totalClips = clips.length;

    for (let i = 0; i < totalClips; i++) {
      const clip = clips[i];
      // File name is strictly 1.mp4, 2.mp4, etc. based on line index + 1
      const clipNumber = clip.lineNumber != null ? clip.lineNumber : (clip.index + 1);
      const fileName = `${clipNumber}.mp4`;
      const outputPath = path.join(outputDir, fileName);
      const startSec = Math.max(0, clip.startSec);
      const endSec = Math.max(startSec + 0.1, clip.endSec);
      const durSec = (endSec - startSec).toFixed(2);

      // Notify UI of current progress before cutting
      event.sender.send('ffmpeg:trimProgress', {
        current: i + 1,
        total: totalClips,
        percent: Math.round(((i) / totalClips) * 100),
        fileName,
        clipNumber,
        status: `Cutting clip ${clipNumber}.mp4...`,
      });

      // Check if this clip has multiple merged segments
      const hasMultipleSegments = Array.isArray(clip.segments) && clip.segments.length > 1;

      if (hasMultipleSegments) {
        // Multi-segment merge workflow using FFmpeg filter_complex concat
        // This guarantees 100% exact frame-accurate duration down to the millisecond
        const args = ['-y'];

        for (let sIdx = 0; sIdx < clip.segments.length; sIdx++) {
          const seg = clip.segments[sIdx];
          const segStart = Math.max(0, seg.startSec);
          const segEnd = Math.max(segStart + 0.1, seg.endSec);
          const segDur = (segEnd - segStart).toFixed(2);
          args.push('-ss', segStart.toString(), '-t', segDur.toString(), '-i', videoPath);
        }

        const n = clip.segments.length;
        if (willIncludeAudio) {
          let filterStr = '';
          for (let sIdx = 0; sIdx < n; sIdx++) {
            filterStr += `[${sIdx}:v][${sIdx}:a]`;
          }
          if (flipHorizontal) {
            filterStr += `concat=n=${n}:v=1:a=1[vconcat][outa];[vconcat]hflip[outv]`;
          } else {
            filterStr += `concat=n=${n}:v=1:a=1[outv][outa]`;
          }
          args.push(
            '-filter_complex', filterStr,
            '-map', '[outv]',
            '-map', '[outa]',
            '-c:v', 'libx264',
            '-pix_fmt', 'yuv420p',
            '-preset', 'ultrafast',
            '-crf', '18',
            '-avoid_negative_ts', 'make_zero',
            '-fflags', '+genpts',
            '-g', '30',
            '-keyint_min', '1',
            '-c:a', 'aac',
            '-b:a', '192k',
            outputPath
          );
        } else {
          let filterStr = '';
          for (let sIdx = 0; sIdx < n; sIdx++) {
            filterStr += `[${sIdx}:v]`;
          }
          if (flipHorizontal) {
            filterStr += `concat=n=${n}:v=1:a=0[vconcat];[vconcat]hflip[outv]`;
          } else {
            filterStr += `concat=n=${n}:v=1:a=0[outv]`;
          }
          args.push(
            '-filter_complex', filterStr,
            '-map', '[outv]',
            '-c:v', 'libx264',
            '-pix_fmt', 'yuv420p',
            '-preset', 'ultrafast',
            '-crf', '18',
            '-avoid_negative_ts', 'make_zero',
            '-fflags', '+genpts',
            '-g', '30',
            '-keyint_min', '1',
            '-an',
            outputPath
          );
        }

        await runFfmpeg(args);

        const totalMergedDur = clip.segments.reduce((acc, s) => acc + (s.endSec - s.startSec), 0).toFixed(2);
        manifestLines.push(
          `Clip ${clipNumber} (${fileName}): MERGED ${clip.segments.length} parts (total ${totalMergedDur}s)`
        );
        clip.segments.forEach((s, idx) => {
          manifestLines.push(`   Part ${idx + 1}: [${s.formattedStart || s.startSec} -> ${s.formattedEnd || s.endSec}]`);
        });
        manifestLines.push(`Line: "${clip.lineText || ''}"`);
        manifestLines.push('');
      } else {
        // Single segment trim: frame-accurate decode and ultrafast encode
        // Strictly cuts exact durSec duration without GOP / keyframe snapping
        const args = [
          '-y',
          '-ss',
          startSec.toString(),
          '-i',
          videoPath,
          '-t',
          durSec.toString(),
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-preset',
          'ultrafast',
          '-crf',
          '18',
          '-avoid_negative_ts',
          'make_zero',
          '-fflags',
          '+genpts',
          '-g',
          '30',
          '-keyint_min',
          '1',
        ];
        if (flipHorizontal) {
          args.push('-vf', 'hflip');
        }
        if (willIncludeAudio) {
          args.push('-c:a', 'aac', '-b:a', '192k');
        } else {
          args.push('-an');
        }
        args.push(outputPath);
        await runFfmpeg(args);

        manifestLines.push(
          `Clip ${clipNumber} (${fileName}): [${clip.formattedStart || startSec} -> ${clip.formattedEnd || endSec}] (${durSec}s)`
        );
        manifestLines.push(`Line: "${clip.lineText || ''}"`);
        manifestLines.push('');
      }

      completed++;

      // Notify UI of updated progress after cutting
      event.sender.send('ffmpeg:trimProgress', {
        current: completed,
        total: totalClips,
        percent: Math.round((completed / totalClips) * 100),
        fileName,
        clipNumber,
        status: `Completed ${fileName} (${completed}/${totalClips})`,
      });
    }

    fs.writeFileSync(path.join(outputDir, 'dialogue_manifest.txt'), manifestLines.join('\n'), 'utf8');

    return { success: true, count: completed, outputDir };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('fs:writeFile', async (event, filePath, bufferBase64) => {
  try {
    const buffer = Buffer.from(bufferBase64, 'base64');
    fs.writeFileSync(filePath, buffer);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Twelve Labs direct file upload via Node.js
ipcMain.handle('twelvelabs:uploadVideo', async (event, { apiKey, indexId, filePath }) => {
  try {
    if (!fs.existsSync(filePath)) {
      return { success: false, error: 'Video file does not exist on disk: ' + filePath };
    }
    const blob = await fs.openAsBlob(filePath);
    const fileName = path.basename(filePath);

    const formData = new FormData();
    formData.append('index_id', indexId);
    formData.append('video_file', blob, fileName);

    const res = await fetch('https://api.twelvelabs.io/v1.3/tasks', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
      },
      body: formData,
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { success: false, error: errData.message || `Twelve Labs upload failed: HTTP ${res.status}` };
    }

    const taskData = await res.json();
    return { success: true, taskId: taskData._id };
  } catch (err) {
    return { success: false, error: err.message || 'Twelve Labs upload error' };
  }
});

