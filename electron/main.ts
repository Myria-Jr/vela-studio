import { app, BrowserWindow, dialog, ipcMain, session } from 'electron';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

let mainWindow: BrowserWindow | null = null;

function getStorageDir(): string {
  return path.join(app.getPath('userData'), 'vela-library');
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mkv') return 'video/x-matroska';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a' || ext === '.aac') return 'audio/aac';
  if (ext === '.ogg') return 'audio/ogg';
  return 'application/octet-stream';
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 380,
    minHeight: 640,
    frame: false,
    backgroundColor: '#070708',
    backgroundMaterial: 'acrylic',
    title: 'Vela Studio',
    icon: path.join(__dirname, '../build/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('vela:window:maximized-change', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('vela:window:maximized-change', false);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Cross-Origin-Opener-Policy': ['same-origin'],
        'Cross-Origin-Embedder-Policy': ['credentialless'],
      },
    });
  });

  ipcMain.handle('vela:window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('vela:window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle('vela:window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('vela:window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });

  ipcMain.handle('vela:dialog:openMedia', async () => {
    if (!mainWindow) return [];
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Media to Vela Studio',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Video & Audio',
          extensions: ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'mp3', 'wav', 'm4a', 'aac', 'ogg'],
        },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return [];
    const out = [];
    for (const filePath of res.filePaths) {
      const buf = await fs.readFile(filePath);
      out.push({
        name: path.basename(filePath),
        mimeType: getMimeType(filePath),
        bytes: new Uint8Array(buf),
      });
    }
    return out;
  });

  ipcMain.handle('vela:dialog:saveFile', async (_event, defaultName: string, bytes: Uint8Array) => {
    if (!mainWindow) return null;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Master File',
      defaultPath: defaultName,
    });
    if (res.canceled || !res.filePath) return null;
    await fs.writeFile(res.filePath, Buffer.from(bytes));
    return res.filePath;
  });

  ipcMain.handle('vela:storage:readJson', async (_event, key: string) => {
    const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = path.join(getStorageDir(), safeKey);
    try {
      const text = await fs.readFile(filePath, 'utf8');
      return JSON.parse(text);
    } catch {
      return null;
    }
  });

  ipcMain.handle('vela:storage:writeJson', async (_event, key: string, data: unknown) => {
    const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
    const dir = getStorageDir();
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, safeKey), JSON.stringify(data), 'utf8');
    return true;
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
