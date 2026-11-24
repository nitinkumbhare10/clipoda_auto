const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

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

