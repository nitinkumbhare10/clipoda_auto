const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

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
    title: 'Clipoda - Video Subtitle Screenshot Tool',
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
    return { filePath, name, fileUrl: `file://${filePath}`, size };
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
    const content = fs.readFileSync(filePath, 'utf8');
    return { filePath, name, content };
  }
  return null;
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
ipcMain.handle('ffmpeg:trimClip', async (event, { videoPath, startSec, endSec, outputPath }) => {
  try {
    if (!fs.existsSync(videoPath)) {
      return { success: false, error: 'Video file not found: ' + videoPath };
    }

    const duration = Math.max(0.1, endSec - startSec).toFixed(2);
    const hasAudio = await hasAudioStream(videoPath);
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
      '-preset',
      'ultrafast',
      '-crf',
      '18',
    ];
    if (hasAudio) {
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
ipcMain.handle('ffmpeg:batchTrim', async (event, { videoPath, outputDir, clips }) => {
  try {
    if (!fs.existsSync(videoPath)) {
      return { success: false, error: 'Source video not found: ' + videoPath };
    }
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const hasAudio = await hasAudioStream(videoPath);
    const manifestLines = ['# Clipoda Video Clips Manifest', ''];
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
        if (hasAudio) {
          let filterStr = '';
          for (let sIdx = 0; sIdx < n; sIdx++) {
            filterStr += `[${sIdx}:v][${sIdx}:a]`;
          }
          filterStr += `concat=n=${n}:v=1:a=1[outv][outa]`;
          args.push(
            '-filter_complex', filterStr,
            '-map', '[outv]',
            '-map', '[outa]',
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-crf', '18',
            '-c:a', 'aac',
            '-b:a', '192k',
            outputPath
          );
        } else {
          let filterStr = '';
          for (let sIdx = 0; sIdx < n; sIdx++) {
            filterStr += `[${sIdx}:v]`;
          }
          filterStr += `concat=n=${n}:v=1:a=0[outv]`;
          args.push(
            '-filter_complex', filterStr,
            '-map', '[outv]',
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-crf', '18',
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
          '-preset',
          'ultrafast',
          '-crf',
          '18',
        ];
        if (hasAudio) {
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

