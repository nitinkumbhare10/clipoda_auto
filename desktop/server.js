const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

const PORT = process.env.PORT || 4000;
const DIST_DIR = path.join(__dirname, 'dist');
const CACHE_DIR = path.join(os.tmpdir(), 'clipoda_preview_cache');

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

// Active SSE clients for trim progress
const progressClients = new Set();

function broadcastProgress(data) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  for (const res of progressClients) {
    try {
      res.write(payload);
    } catch {
      progressClients.delete(res);
    }
  }
}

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
        if (err) resolve(true);
        else resolve(stdout ? stdout.trim().length > 0 : true);
      }
    );
  });
}

function runNativeDialog(type, options = {}) {
  return new Promise((resolve) => {
    const platform = process.platform;

    if (platform === 'linux') {
      let cmd = 'zenity';
      let args = [];

      if (type === 'open-video') {
        args = [
          '--file-selection',
          '--title=Select Movie File',
          '--file-filter=Video Files | *.mp4 *.mkv *.avi *.mov *.webm *.flv *.ts *.m4v *.wmv *.MP4 *.MKV',
          '--file-filter=All Files | *',
        ];
      } else if (type === 'open-subtitle') {
        args = [
          '--file-selection',
          '--title=Select Subtitle / Script File',
          '--file-filter=Subtitle Files | *.srt *.vtt *.ass *.txt *.SRT *.VTT',
          '--file-filter=All Files | *',
        ];
      } else if (type === 'select-folder') {
        args = [
          '--file-selection',
          '--directory',
          '--title=Select Output Folder for Video Clips',
        ];
      } else if (type === 'save-zip') {
        args = [
          '--file-selection',
          '--save',
          '--confirm-overwrite',
          `--filename=${options.defaultName || 'clipoda_screenshots.zip'}`,
          '--title=Save Screenshots ZIP',
        ];
      }

      execFile(cmd, args, (err, stdout) => {
        if (err || !stdout) return resolve(null);
        resolve(stdout.trim());
      });
    } else if (platform === 'win32') {
      let psCommand = '';
      if (type === 'open-video') {
        psCommand = `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Filter = 'Video Files|*.mp4;*.mkv;*.avi;*.mov;*.webm;*.flv;*.ts;*.wmv|All Files|*.*'; if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){ Write-Output $d.FileName }`;
      } else if (type === 'open-subtitle') {
        psCommand = `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Filter = 'Subtitles|*.srt;*.vtt;*.ass;*.txt|All Files|*.*'; if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){ Write-Output $d.FileName }`;
      } else if (type === 'select-folder') {
        psCommand = `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){ Write-Output $d.SelectedPath }`;
      } else if (type === 'save-zip') {
        psCommand = `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.SaveFileDialog; $d.Filter = 'ZIP Archive|*.zip'; $d.FileName = '${options.defaultName || 'clipoda_screenshots.zip'}'; if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){ Write-Output $d.FileName }`;
      }

      execFile('powershell', ['-NoProfile', '-Command', psCommand], (err, stdout) => {
        if (err || !stdout) return resolve(null);
        resolve(stdout.trim());
      });
    } else {
      resolve(null);
    }
  });
}

function sendJson(res, statusCode, obj) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Private-Network': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Range',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(obj));
}

function parseJsonBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

function serveStream(filePath, req, res) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('File Not Found');
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize) {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`,
      });
      res.end();
      return;
    }

    const chunksize = end - start + 1;
    const fileStream = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': 'video/mp4',
      'Access-Control-Allow-Origin': '*',
    });
    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  let safePath = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  if (safePath === '/' || safePath === '') safePath = '/index.html';

  let filePath = path.join(DIST_DIR, safePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Allow-Headers': 'Content-Type, Range',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    res.end();
    return;
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  // 0. Engine Health Check
  if (pathname === '/api/health') {
    sendJson(res, 200, { status: 'ok', version: '1.0.0', ffmpeg: true });
    return;
  }

  // 0.5 Local File Stream Upload (For browser Drag & Drop / file inputs on localhost)
  if (pathname === '/api/upload' && req.method === 'POST') {
    const rawHeaderName = req.headers['x-file-name'] || '';
    const safeName = decodeURIComponent(rawHeaderName).replace(/[^a-zA-Z0-9._-]/g, '_') || `file_${Date.now()}.mkv`;
    const outPath = path.join(CACHE_DIR, `${Date.now()}_${safeName}`);
    const writeStream = fs.createWriteStream(outPath);

    req.pipe(writeStream);

    writeStream.on('finish', () => {
      const stats = fs.statSync(outPath);
      sendJson(res, 200, {
        success: true,
        path: outPath,
        name: safeName,
        size: stats.size,
      });
    });

    writeStream.on('error', (err) => {
      sendJson(res, 500, { success: false, error: err.message });
    });
    return;
  }

  // 1. Native Dialogs
  if (pathname === '/api/dialog/open-video' && req.method === 'POST') {
    const selected = await runNativeDialog('open-video');
    if (selected && fs.existsSync(selected)) {
      const stats = fs.statSync(selected);
      sendJson(res, 200, {
        path: selected,
        name: path.basename(selected),
        size: stats.size,
      });
    } else {
      sendJson(res, 200, { path: null });
    }
    return;
  }

  if (pathname === '/api/dialog/open-subtitle' && req.method === 'POST') {
    const selected = await runNativeDialog('open-subtitle');
    if (selected && fs.existsSync(selected)) {
      try {
        const content = fs.readFileSync(selected, 'utf8');
        sendJson(res, 200, {
          path: selected,
          name: path.basename(selected),
          content,
        });
      } catch (e) {
        sendJson(res, 200, { error: e.message });
      }
    } else {
      sendJson(res, 200, { path: null });
    }
    return;
  }

  if (pathname === '/api/dialog/select-folder' && req.method === 'POST') {
    const selected = await runNativeDialog('select-folder');
    sendJson(res, 200, { path: selected || null });
    return;
  }

  if (pathname === '/api/dialog/save-zip' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const selected = await runNativeDialog('save-zip', { defaultName: body.defaultName });
    sendJson(res, 200, { path: selected || null });
    return;
  }

  // 2. Video Streaming (HTTP 206 Byte Range)
  if (pathname === '/api/video/stream') {
    const filePath = reqUrl.searchParams.get('path');
    if (!filePath || !fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Video file does not exist');
      return;
    }
    serveStream(filePath, req, res);
    return;
  }

  // 3. Video Stream Probe
  if (pathname === '/api/video/probe' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const filePath = body.filePath;
    if (!filePath || !fs.existsSync(filePath)) {
      sendJson(res, 400, { error: 'File not found' });
      return;
    }

    const ffprobeExe = getFfprobePath();
    execFile(
      ffprobeExe,
      [
        '-v', 'error',
        '-show_entries', 'format=duration:stream=index,codec_name,codec_type,width,height:stream_tags=language,title',
        '-of', 'json',
        filePath,
      ],
      { maxBuffer: 5 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout) {
          sendJson(res, 200, { duration: 0 });
          return;
        }
        try {
          const data = JSON.parse(stdout);
          const dur = parseFloat(data.format?.duration) || 0;
          const vStream = data.streams?.find((s) => s.codec_type === 'video');
          const aStream = data.streams?.find((s) => s.codec_type === 'audio');
          const subStreams = data.streams?.filter((s) => s.codec_type === 'subtitle') || [];

          sendJson(res, 200, {
            duration: dur,
            width: vStream?.width || 0,
            height: vStream?.height || 0,
            videoCodec: (vStream?.codec_name || '').toLowerCase(),
            audioCodec: (aStream?.codec_name || '').toLowerCase(),
            isHevc: ['hevc', 'h265'].includes((vStream?.codec_name || '').toLowerCase()),
            hasEmbeddedSubtitles: subStreams.length > 0,
            subtitleTracksCount: subStreams.length,
          });
        } catch {
          sendJson(res, 200, { duration: 0 });
        }
      }
    );
    return;
  }

  // 4. Container Optimization & Remux (Lossless copy with faststart)
  if (pathname === '/api/video/ensure-playable' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const filePath = body.filePath;

    if (!filePath || !fs.existsSync(filePath)) {
      sendJson(res, 400, { success: false, error: 'File not found' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();

    try {
      const stats = fs.statSync(filePath);
      const ffprobeExe = getFfprobePath();
      const probeInfo = await new Promise((resolve) => {
        execFile(
          ffprobeExe,
          ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,pix_fmt', '-of', 'json', filePath],
          { maxBuffer: 5 * 1024 * 1024 },
          (err, stdout) => {
            if (err || !stdout) return resolve(null);
            try { resolve(JSON.parse(stdout)); } catch { resolve(null); }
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
        sendJson(res, 200, {
          success: true,
          path: filePath,
          originalPath: filePath,
          remuxed: false,
        });
        return;
      }

      const fileHash = crypto
        .createHash('md5')
        .update(`${filePath}_${stats.size}_${stats.mtimeMs}`)
        .digest('hex')
        .slice(0, 12);

      const baseName = path.basename(filePath, path.extname(filePath)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
      const outMp4Path = path.join(CACHE_DIR, `${baseName}_${fileHash}.mp4`);

      if (fs.existsSync(outMp4Path) && fs.statSync(outMp4Path).size > 1024) {
        sendJson(res, 200, {
          success: true,
          path: outMp4Path,
          originalPath: filePath,
          remuxed: true,
          cached: true,
        });
        return;
      }

      console.log(`Optimizing video container (${ext}, codec: ${vCodec}, pix_fmt: ${pixFmt}) to browser-fast MP4: ${filePath} -> ${outMp4Path}`);

      const audioArgs = aCodec === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k'];

      // HEVC or 10-bit cannot be played natively by Chromium without hardware decode/licensing.
      // Return immediately so the on-demand smart clip engine can preview clips in 2 seconds!
      if (isHevc || is10Bit) {
        console.log(`HEVC/10-bit video detected (${vCodec}, ${pixFmt}). Using smart on-demand clip preview engine.`);
        sendJson(res, 200, {
          success: true,
          path: filePath,
          originalPath: filePath,
          isHevcOr10Bit: true,
          needsClipPreview: true,
          codec: vCodec,
          pixFmt: pixFmt,
        });
        return;
      }

      // Step 1: Lossless Stream Copy for standard H.264 / AVC 8-bit MKV/WebM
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
          sendJson(res, 200, {
            success: true,
            path: outMp4Path,
            originalPath: filePath,
            remuxed: true,
            cached: false,
          });
          return;
        }
      } catch (copyErr) {
        console.warn('Stream copy notice, running ultrafast transcode:', copyErr.message);
      }

      // Step 2: Fallback Transcode with standard 8-bit YUV420P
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
        sendJson(res, 200, {
          success: true,
          path: outMp4Path,
          originalPath: filePath,
          remuxed: true,
          cached: false,
        });
        return;
      }

      throw new Error('Remux output is empty');
    } catch (err) {
      sendJson(res, 200, {
        success: false,
        path: filePath,
        originalPath: filePath,
        error: err.message,
      });
    }
    return;
  }

  // Fast On-Demand Clip Preview API
  if (pathname === '/api/video/clip-preview' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const { filePath, startTimeSec, durationSec, isPrefetch = false } = body;
    if (!filePath || !fs.existsSync(filePath)) {
      sendJson(res, 400, { success: false, error: 'File not found' });
      return;
    }

    const start = Math.max(0, parseFloat(startTimeSec) || 0);
    const dur = Math.max(1, Math.min(30, parseFloat(durationSec) || 5));

    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }

    const stats = fs.statSync(filePath);
    const hash = crypto
      .createHash('md5')
      .update(`${filePath}_${stats.size}_${start.toFixed(2)}_${dur.toFixed(2)}`)
      .digest('hex')
      .slice(0, 14);

    const outClipPath = path.join(CACHE_DIR, `clip_${hash}.mp4`);

    if (fs.existsSync(outClipPath) && fs.statSync(outClipPath).size > 1024) {
      sendJson(res, 200, {
        success: true,
        path: outClipPath,
        streamUrl: `/stream?path=${encodeURIComponent(outClipPath)}`,
        cached: true,
      });
      return;
    }

    if (isPrefetch && global.__activeServerPreviewChild) {
      sendJson(res, 200, { success: false, skipped: true });
      return;
    }
    if (!isPrefetch && global.__activeServerPreviewChild) {
      try { global.__activeServerPreviewChild.kill('SIGKILL'); } catch {}
      global.__activeServerPreviewChild = null;
      if (global.__activeServerPreviewTmp) {
        try { if (fs.existsSync(global.__activeServerPreviewTmp)) fs.unlinkSync(global.__activeServerPreviewTmp); } catch {}
        global.__activeServerPreviewTmp = null;
      }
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

    const child = execFile(ffmpegExe, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (global.__activeServerPreviewChild === child) {
        global.__activeServerPreviewChild = null;
        global.__activeServerPreviewTmp = null;
      }
      if (err) {
        try { if (fs.existsSync(tmpClipPath)) fs.unlinkSync(tmpClipPath); } catch {}
        if (err.killed || err.signal === 'SIGKILL') {
          sendJson(res, 200, { success: false, cancelled: true });
          return;
        }
        sendJson(res, 500, { success: false, error: stderr || err.message });
        return;
      }
      try {
        if (fs.existsSync(tmpClipPath) && fs.statSync(tmpClipPath).size > 1024) {
          fs.renameSync(tmpClipPath, outClipPath);
          sendJson(res, 200, {
            success: true,
            path: outClipPath,
            streamUrl: `/stream?path=${encodeURIComponent(outClipPath)}`,
            cached: false,
          });
          return;
        }
        try { if (fs.existsSync(tmpClipPath)) fs.unlinkSync(tmpClipPath); } catch {}
        sendJson(res, 500, { success: false, error: 'Empty preview clip' });
      } catch (fsErr) {
        sendJson(res, 500, { success: false, error: fsErr.message });
      }
    });
    global.__activeServerPreviewChild = child;
    global.__activeServerPreviewTmp = tmpClipPath;
    return;
  }

  // 5. Embedded Subtitles Extraction
  if (pathname === '/api/video/extract-subtitles' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const filePath = body.filePath;
    if (!filePath || !fs.existsSync(filePath)) {
      sendJson(res, 400, { success: false, error: 'File not found' });
      return;
    }

    const ffmpegExe = getFfmpegPath();
    const ffprobeExe = getFfprobePath();
    const outPath = path.join(os.tmpdir(), `clipoda_subs_${Date.now()}.srt`);

    let targetMap = '0:s:0';
    try {
      const probeStreams = await new Promise((resolve) => {
        execFile(
          ffprobeExe,
          ['-v', 'error', '-select_streams', 's', '-show_entries', 'stream=index,codec_name:stream_tags=language,title', '-of', 'json', filePath],
          { maxBuffer: 5 * 1024 * 1024 },
          (err, stdout) => {
            if (err || !stdout) return resolve([]);
            try {
              const data = JSON.parse(stdout);
              resolve(Array.isArray(data.streams) ? data.streams : []);
            } catch {
              resolve([]);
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
      console.warn('Subtitle probe warning:', probeErr);
    }

    execFile(
      ffmpegExe,
      ['-y', '-i', filePath, '-map', targetMap, '-c:s', 'srt', outPath],
      { maxBuffer: 20 * 1024 * 1024 },
      (err) => {
        if (err || !fs.existsSync(outPath)) {
          sendJson(res, 200, { success: false, error: 'Could not extract embedded subtitles.' });
        } else {
          try {
            const content = fs.readFileSync(outPath, 'utf8');
            sendJson(res, 200, { success: true, content, filePath: outPath });
          } catch (e) {
            sendJson(res, 200, { success: false, error: e.message });
          }
        }
      }
    );
    return;
  }

  // 6. SSE Progress Updates
  if (pathname === '/api/ffmpeg/progress') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    res.write(':\n\n');
    progressClients.add(res);

    req.on('close', () => {
      progressClients.delete(res);
    });
    return;
  }

  // 7. Single Clip Trimming
  if (pathname === '/api/ffmpeg/trim-clip' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const { videoPath, startSec, endSec, outputPath, muteAudio = false, flipHorizontal = false } = body;

    try {
      if (!fs.existsSync(videoPath)) {
        sendJson(res, 400, { success: false, error: 'Source video not found' });
        return;
      }

      const duration = Math.max(0.1, endSec - startSec).toFixed(2);
      const hasAudio = await hasAudioStream(videoPath);
      const willIncludeAudio = !muteAudio && hasAudio;

      const args = [
        '-y',
        '-ss', startSec.toString(),
        '-i', videoPath,
        '-t', duration.toString(),
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'ultrafast',
        '-crf', '18',
        '-avoid_negative_ts', 'make_zero',
        '-fflags', '+genpts',
        '-g', '30',
        '-keyint_min', '1',
      ];

      if (flipHorizontal) args.push('-vf', 'hflip');
      if (willIncludeAudio) args.push('-c:a', 'aac', '-b:a', '192k');
      else args.push('-an');
      args.push(outputPath);

      await runFfmpeg(args);
      sendJson(res, 200, { success: true, outputPath });
    } catch (err) {
      sendJson(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // 8. Batch Trimming
  if (pathname === '/api/ffmpeg/batch-trim' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const { videoPath, outputDir, clips = [], muteAudio = false, flipHorizontal = false } = body;

    try {
      if (!fs.existsSync(videoPath)) {
        sendJson(res, 400, { success: false, error: 'Source video not found' });
        return;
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

      const totalClips = clips.length;

      for (let i = 0; i < totalClips; i++) {
        const clip = clips[i];
        const clipNumber = clip.lineNumber != null ? clip.lineNumber : (clip.index + 1);
        const fileName = `${clipNumber}.mp4`;
        const outputPath = path.join(outputDir, fileName);
        const startSec = Math.max(0, clip.startSec);
        const endSec = Math.max(startSec + 0.1, clip.endSec);
        const durSec = (endSec - startSec).toFixed(2);

        broadcastProgress({
          current: i + 1,
          total: totalClips,
          percent: Math.round((i / totalClips) * 100),
          fileName,
          clipNumber,
          status: `Cutting clip ${clipNumber}.mp4...`,
        });

        const hasMultipleSegments = Array.isArray(clip.segments) && clip.segments.length > 1;

        if (hasMultipleSegments) {
          const args = ['-y'];
          const n = clip.segments.length;

          for (let sIdx = 0; sIdx < n; sIdx++) {
            const seg = clip.segments[sIdx];
            const segStart = Math.max(0, seg.startSec);
            const segEnd = Math.max(segStart + 0.1, seg.endSec);
            const segDur = (segEnd - segStart).toFixed(2);
            args.push('-ss', segStart.toString(), '-t', segDur.toString(), '-i', videoPath);
          }

          if (willIncludeAudio) {
            let filterStr = '';
            for (let sIdx = 0; sIdx < n; sIdx++) filterStr += `[${sIdx}:v][${sIdx}:a]`;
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
            for (let sIdx = 0; sIdx < n; sIdx++) filterStr += `[${sIdx}:v]`;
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
          manifestLines.push(`Clip ${clipNumber} (${fileName}): MERGED ${clip.segments.length} parts (total ${totalMergedDur}s)`);
          clip.segments.forEach((s, idx) => {
            manifestLines.push(`   Part ${idx + 1}: [${s.formattedStart || s.startSec} -> ${s.formattedEnd || s.endSec}]`);
          });
          manifestLines.push(`Line: "${clip.lineText || ''}"\n`);
        } else {
          const args = [
            '-y',
            '-ss', startSec.toString(),
            '-i', videoPath,
            '-t', durSec.toString(),
            '-c:v', 'libx264',
            '-pix_fmt', 'yuv420p',
            '-preset', 'ultrafast',
            '-crf', '18',
            '-avoid_negative_ts', 'make_zero',
            '-fflags', '+genpts',
            '-g', '30',
            '-keyint_min', '1',
          ];

          if (flipHorizontal) args.push('-vf', 'hflip');
          if (willIncludeAudio) args.push('-c:a', 'aac', '-b:a', '192k');
          else args.push('-an');
          args.push(outputPath);

          await runFfmpeg(args);

          manifestLines.push(`Clip ${clipNumber} (${fileName}): [${clip.formattedStart || startSec} -> ${clip.formattedEnd || endSec}] (${durSec}s)`);
          manifestLines.push(`Line: "${clip.lineText || ''}"\n`);
        }

        broadcastProgress({
          current: i + 1,
          total: totalClips,
          percent: Math.round(((i + 1) / totalClips) * 100),
          fileName,
          clipNumber,
          status: `Finished ${fileName} (${i + 1}/${totalClips})`,
        });
      }

      fs.writeFileSync(path.join(outputDir, 'manifest.txt'), manifestLines.join('\n'), 'utf8');

      broadcastProgress({
        current: totalClips,
        total: totalClips,
        percent: 100,
        status: 'Completed all clips successfully!',
      });

      sendJson(res, 200, { success: true, count: totalClips, outputDir });
    } catch (err) {
      console.error('batchTrim error:', err);
      sendJson(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // 9. Write File (ZIP base64)
  if (pathname === '/api/fs/write-file' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const { filePath, bufferBase64 } = body;
    if (!filePath || !bufferBase64) {
      sendJson(res, 400, { success: false, error: 'Missing path or data' });
      return;
    }
    try {
      const buffer = Buffer.from(bufferBase64, 'base64');
      fs.writeFileSync(filePath, buffer);
      sendJson(res, 200, { success: true, filePath });
    } catch (e) {
      sendJson(res, 500, { success: false, error: e.message });
    }
    return;
  }

  // 10. Open System Folder
  if (pathname === '/api/shell/open-folder' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    const folderPath = body.folderPath;
    if (folderPath && fs.existsSync(folderPath)) {
      if (process.platform === 'win32') {
        spawn('explorer.exe', [folderPath], { detached: true });
      } else if (process.platform === 'darwin') {
        spawn('open', [folderPath], { detached: true });
      } else {
        spawn('xdg-open', [folderPath], { detached: true });
      }
      sendJson(res, 200, { success: true });
    } else {
      sendJson(res, 400, { success: false, error: 'Folder not found' });
    }
    return;
  }

  // 11. Serve Static Frontend
  serveStatic(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n======================================================`);
  console.log(`🚀 Clipoda Local Offline Web Server running!`);
  console.log(`🌐 Open in any browser: ${url}`);
  console.log(`🔒 100% Offline | Zero Cloud Uploads | Local Hardware`);
  console.log(`======================================================\n`);

  // Auto-launch default browser if not in production/daemon mode
  if (!process.env.NO_AUTO_OPEN) {
    if (process.platform === 'win32') {
      spawn('start', [url], { shell: true, detached: true });
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true });
    } else {
      spawn('xdg-open', [url], { detached: true });
    }
  }
});
