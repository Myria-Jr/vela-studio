import { SavedProjectSummary } from '../types/authAndProjects';
import { StyleDNABlueprint } from '../types/edl';
import { MediaAsset } from '../types/editor';
import { extractWaveformPeaks, getAudioContext } from '../engine/audioSynth';

const DB_NAME = 'vela_studio_db_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_STYLES = 'styles';
const STORE_MEDIA = 'media_blobs';

export interface StoredMediaRecord {
  id: string;
  name: string;
  kind: 'video' | 'audio' | 'image';
  mimeType: string;
  blob: Blob;
  duration: number;
  width: number;
  height: number;
  waveformPeaks: number[];
  thumbnails: string[];
  dominantColors: [string, string, string];
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_STYLES)) {
          db.createObjectStore(STORE_STYLES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function txPromise<T>(
  db: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectsPersistent(projects: SavedProjectSummary[]): Promise<void> {
  const sliced = projects.slice(0, 24);
  try {
    if (window.velaDesktop?.isDesktop) {
      await window.velaDesktop.storage.writeJson('projects.json', sliced);
    }
  } catch {
    // Fallback continues to IndexedDB / localStorage
  }

  const db = await openDatabase();
  if (db) {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      store.clear();
      for (const proj of sliced) {
        store.put(proj);
      }
      await new Promise<void>((res) => {
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      });
    } catch {
      // Ignore IDB write error
    }
  }

  try {
    localStorage.setItem('vela_studio_projects_v1', JSON.stringify(sliced));
  } catch {
    // Ignore quota errors on large blobs
  }
}

export async function loadProjectsPersistent(): Promise<SavedProjectSummary[] | null> {
  try {
    if (window.velaDesktop?.isDesktop) {
      const disk = await window.velaDesktop.storage.readJson<SavedProjectSummary[]>('projects.json');
      if (Array.isArray(disk) && disk.length > 0) return disk;
    }
  } catch {
    // Fallback to IndexedDB
  }

  const db = await openDatabase();
  if (db) {
    try {
      const all = await txPromise<SavedProjectSummary[]>(db, STORE_PROJECTS, 'readonly', (s) =>
        s.getAll()
      );
      if (all && all.length > 0) {
        return all.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
      }
    } catch {
      // Fallback to localStorage
    }
  }

  try {
    const raw = localStorage.getItem('vela_studio_projects_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as SavedProjectSummary[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore parse error
  }

  return null;
}

export async function saveStyleVaultPersistent(styles: StyleDNABlueprint[]): Promise<void> {
  try {
    if (window.velaDesktop?.isDesktop) {
      await window.velaDesktop.storage.writeJson('styles.json', styles);
    }
  } catch {
    // Ignore desktop mirror errors
  }

  const db = await openDatabase();
  if (db) {
    try {
      const tx = db.transaction(STORE_STYLES, 'readwrite');
      const store = tx.objectStore(STORE_STYLES);
      store.clear();
      for (const st of styles) {
        store.put(st);
      }
    } catch {
      // Ignore IDB error
    }
  }
  try {
    localStorage.setItem('vela_studio_styles_v1', JSON.stringify(styles));
  } catch {
    // Ignore
  }
}

export async function loadStyleVaultPersistent(): Promise<StyleDNABlueprint[] | null> {
  try {
    if (window.velaDesktop?.isDesktop) {
      const disk = await window.velaDesktop.storage.readJson<StyleDNABlueprint[]>('styles.json');
      if (Array.isArray(disk) && disk.length > 0) return disk;
    }
  } catch {
    // Fallback
  }

  const db = await openDatabase();
  if (db) {
    try {
      const all = await txPromise<StyleDNABlueprint[]>(db, STORE_STYLES, 'readonly', (s) =>
        s.getAll()
      );
      if (all && all.length > 0) return all;
    } catch {
      // Ignore
    }
  }
  try {
    const raw = localStorage.getItem('vela_studio_styles_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as StyleDNABlueprint[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function saveMediaAssetBlob(asset: MediaAsset): Promise<void> {
  if (asset.sourceType !== 'uploaded' || !asset.file) return;
  const db = await openDatabase();
  if (!db) return;
  try {
    const rec: StoredMediaRecord = {
      id: asset.id,
      name: asset.name,
      kind: asset.kind,
      mimeType:
        asset.file.type ||
        (asset.kind === 'audio' ? 'audio/mpeg' : asset.kind === 'image' ? 'image/png' : 'video/mp4'),
      blob: asset.file,
      duration: asset.duration,
      width: asset.width,
      height: asset.height,
      waveformPeaks: asset.waveformPeaks,
      thumbnails: asset.thumbnails,
      dominantColors: asset.dominantColors,
    };
    await txPromise(db, STORE_MEDIA, 'readwrite', (s) => s.put(rec));
  } catch {
    // Ignore IDB blob quota errors
  }
}

export async function loadStoredMediaAssets(): Promise<MediaAsset[]> {
  const db = await openDatabase();
  if (!db) return [];
  try {
    const records = await txPromise<StoredMediaRecord[]>(db, STORE_MEDIA, 'readonly', (s) =>
      s.getAll()
    );
    const out: MediaAsset[] = [];
    for (const rec of records) {
      if (!rec.blob) continue;
      const file = new File([rec.blob], rec.name, { type: rec.mimeType });
      const objectUrl = URL.createObjectURL(file);
      let audioBuffer: AudioBuffer | undefined;
      let peaks = rec.waveformPeaks || [];
      try {
        const arr = await rec.blob.arrayBuffer();
        audioBuffer = await getAudioContext().decodeAudioData(arr.slice(0));
        if (peaks.length === 0) peaks = extractWaveformPeaks(audioBuffer, 120);
      } catch {
        // Video without standalone WebAudio track keeps stored peaks
      }
      out.push({
        id: rec.id,
        name: rec.name,
        kind: rec.kind,
        sourceType: 'uploaded',
        file,
        objectUrl,
        duration: rec.duration,
        width: rec.width,
        height: rec.height,
        audioBuffer,
        waveformPeaks: peaks,
        thumbnails: rec.thumbnails || [],
        dominantColors: rec.dominantColors || ['#161618', '#A8A5A0', '#D6D3CD'],
      });
    }
    return out;
  } catch {
    return [];
  }
}
