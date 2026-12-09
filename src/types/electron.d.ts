export interface VelaDesktopMediaResult {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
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
}

declare global {
  interface Window {
    velaDesktop?: VelaDesktopApi;
  }
}

export {};
