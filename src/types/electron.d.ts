export interface VelaDesktopMediaResult {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface VelaDesktopFfmpegPayload {
  jobId: string;
  args: string[];
  files: Array<{ path: string; bytes: Uint8Array }>;
  outputName: string;
  totalDuration: number;
}

export interface VelaDesktopApi {
  isDesktop: boolean;
  platform: string;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  openMediaDialog: () => Promise<VelaDesktopMediaResult[]>;
  saveFileDialog: (defaultName: string, bytes: Uint8Array) => Promise<string | null>;
  storage: {
    readJson: <T>(key: string) => Promise<T | null>;
    writeJson: (key: string, data: unknown) => Promise<boolean>;
  };
  ffmpeg?: {
    run: (payload: VelaDesktopFfmpegPayload) => Promise<Uint8Array>;
    cancel: (jobId: string) => Promise<boolean>;
    onProgress: (cb: (evt: { jobId: string; progress: number }) => void) => () => void;
  };
}

declare global {
  interface Window {
    velaDesktop?: VelaDesktopApi;
  }
}

export {};
