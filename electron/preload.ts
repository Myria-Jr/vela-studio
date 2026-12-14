import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('velaDesktop', {
  isDesktop: true,
  platform: process.platform,
  minimize: () => ipcRenderer.invoke('vela:window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('vela:window:maximize'),
  close: () => ipcRenderer.invoke('vela:window:close'),
  isMaximized: () => ipcRenderer.invoke('vela:window:isMaximized'),
  onMaximizedChange: (cb: (maximized: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
    ipcRenderer.on('vela:window:maximized-change', listener);
    return () => ipcRenderer.removeListener('vela:window:maximized-change', listener);
  },
  openMediaDialog: () => ipcRenderer.invoke('vela:dialog:openMedia'),
  saveFileDialog: (defaultName: string, bytes: Uint8Array) =>
    ipcRenderer.invoke('vela:dialog:saveFile', defaultName, bytes),
  storage: {
    readJson: (key: string) => ipcRenderer.invoke('vela:storage:readJson', key),
    writeJson: (key: string, data: unknown) => ipcRenderer.invoke('vela:storage:writeJson', key, data),
  },
  ffmpeg: {
    run: (payload: {
      jobId: string;
      args: string[];
      files: Array<{ path: string; bytes: Uint8Array }>;
      outputName: string;
      totalDuration: number;
    }) => ipcRenderer.invoke('vela:ffmpeg:run', payload),
    cancel: (jobId: string) => ipcRenderer.invoke('vela:ffmpeg:cancel', jobId),
    onProgress: (cb: (evt: { jobId: string; progress: number }) => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        evt: { jobId: string; progress: number }
      ) => cb(evt);
      ipcRenderer.on('vela:ffmpeg:progress', listener);
      return () => ipcRenderer.removeListener('vela:ffmpeg:progress', listener);
    },
  },
});
