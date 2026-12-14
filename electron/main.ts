import { app, BrowserWindow, dialog, ipcMain, session } from 'electron';
import { ChildProcess, spawn } from 'node:child_process';
import * as fsSync from 'node:fs';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

let mainWindow: BrowserWindow | null = null;
const activeFfmpegProcs = new Map<string, ChildProcess>();

function getStorageDir(): string {
  return path.join(app.getPath('userData'), 'vela-library');
}

function resolveNativeFfmpegBinary(): string {
  const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  if (app.isPackaged) {
    const packaged = path.join(process.resourcesPath, 'ffmpeg-static', exeName);
    if (fsSync.existsSync(packaged)) return packaged;
  }
  const devCandidate = path.join(process.cwd(), 'node_modules', 'ffmpeg-static', exeName);
  if (fsSync.existsSync(devCandidate)) return devCandidate;
  const relCandidate = path.join(__dirname, '..', 'node_modules', 'ffmpeg-static', exeName);
  if (fsSync.existsSync(relCandidate)) return relCandidate;
  return exeName;
}

function sanitizeRelativeVirtualPath(rel: string): string {
  const normalized = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter((p) => p && p !== '.' && p !== '..');
  if (parts.length === 0) throw new Error('Invalid virtual path');
  return parts.join(path.sep);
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
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.bmp') return 'image/bmp';
  return 'application/octet-stream';
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 380,
    minHeight: 640,
    frame: false,
    backgroundColor: '#000000',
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
          name: 'Video, Images & Audio',
          extensions: [
            'mp4',
            'mov',
            'webm',
            'mkv',
            'm4v',
            'png',
            'jpg',
            'jpeg',
            'webp',
            'gif',
            'bmp',
            'svg',
            'mp3',
            'wav',
            'm4a',
            'aac',
            'ogg',
          ],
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

  ipcMain.handle(
    'vela:ffmpeg:run',
    async (
      _event,
      payload: {
        jobId: string;
        args: string[];
        files: Array<{ path: string; bytes: Uint8Array }>;
        outputName: string;
        totalDuration: number;
      }
    ) => {
      if (!Array.isArray(payload.args) || payload.args.some((a) => typeof a !== 'string')) {
        throw new Error('Invalid FFmpeg argument list');
      }
      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vela-ff-'));
      try {
        for (const f of payload.files) {
          const rel = sanitizeRelativeVirtualPath(f.path);
          const full = path.join(tempDir, rel);
          await fs.mkdir(path.dirname(full), { recursive: true });
          await fs.writeFile(full, Buffer.from(f.bytes));
        }

        const ffmpegBin = resolveNativeFfmpegBinary();
        await new Promise<void>((resolve, reject) => {
          const proc = spawn(ffmpegBin, payload.args, {
            cwd: tempDir,
            windowsHide: true,
            shell: false,
          });
          activeFfmpegProcs.set(payload.jobId, proc);

          let stderrTail = '';
          proc.stderr?.on('data', (chunk: Buffer) => {
            const str = chunk.toString('utf8');
            stderrTail = (stderrTail + str).slice(-1600);
            const m = str.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
            if (m && payload.totalDuration > 0) {
              const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
              mainWindow?.webContents.send('vela:ffmpeg:progress', {
                jobId: payload.jobId,
                progress: Math.min(1, sec / payload.totalDuration),
              });
            }
          });

          proc.on('error', (err) => {
            activeFfmpegProcs.delete(payload.jobId);
            reject(err);
          });

          proc.on('close', (code) => {
            activeFfmpegProcs.delete(payload.jobId);
            if (code === 0) resolve();
            else reject(new Error(`Native FFmpeg exited with code ${code}: ${stderrTail.slice(-400)}`));
          });
        });

        const outSafe = sanitizeRelativeVirtualPath(payload.outputName);
        const outBuf = await fs.readFile(path.join(tempDir, outSafe));
        return new Uint8Array(outBuf);
      } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  );

  ipcMain.handle('vela:ffmpeg:cancel', (_event, jobId: string) => {
    const proc = activeFfmpegProcs.get(jobId);
    if (proc) {
      activeFfmpegProcs.delete(jobId);
      try {
        proc.kill('SIGTERM');
      } catch {
        // Ignore kill error
      }
      return true;
    }
    return false;
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
