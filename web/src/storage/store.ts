import type { Song } from '../types/music';
import type { AppSettings, DriveSyncConfig, SongProgress, StampRecord } from '../types/progress';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_SETTINGS = 'pianotok:v1:settings';
const KEY_PROGRESS = 'pianotok:v1:progress';
const KEY_STAMPS = 'pianotok:v1:stamps';
const KEY_CUSTOM_SONGS = 'pianotok:v1:custom-songs';
const KEY_DRIVE_CONFIG = 'pianotok:v1:drive-config';

const STICKERS = ['star', 'cat', 'ribbon', 'music', 'heart', 'crown', 'flower'];

export const DEFAULT_SETTINGS: AppSettings = {
  showSolfege: true,
  showFingers: true,
  showRainbowColors: true,
  voicePreset: 'piano',
  metronomeEnabled: true,
  tempoScale: 0.85,
  keyboardLayout: 'auto',
  viewMode: 'both',
};

function todayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export class PianoTokStore {
  private storage: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? window.localStorage;
  }

  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = this.storage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJson(key: string, value: unknown): void {
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch {
      // Gracefully ignore storage quota errors
    }
  }

  getSettings(): AppSettings {
    return { ...DEFAULT_SETTINGS, ...this.readJson<Partial<AppSettings>>(KEY_SETTINGS, {}) };
  }

  saveSettings(next: Partial<AppSettings>): AppSettings {
    const merged = { ...this.getSettings(), ...next };
    this.writeJson(KEY_SETTINGS, merged);
    return merged;
  }

  getAllProgress(): Record<string, SongProgress> {
    const data = this.readJson<unknown>(KEY_PROGRESS, {});
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, SongProgress>)
      : {};
  }

  recordSongResult(songId: string, stars: 1 | 2 | 3, accuracy: number, dateKey = todayDateKey()): SongProgress {
    const all = this.getAllProgress();
    const prev = all[songId];
    const updated: SongProgress = {
      songId,
      bestStars: Math.max(prev?.bestStars ?? 0, stars) as 1 | 2 | 3,
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy),
      playCount: (prev?.playCount ?? 0) + 1,
      lastPlayedAt: new Date().toISOString(),
    };
    all[songId] = updated;
    this.writeJson(KEY_PROGRESS, all);

    this.addDailyStamp(dateKey);
    return updated;
  }

  private addDailyStamp(dateKey: string): void {
    const stamps = this.getStamps();
    const existing = stamps.find((s) => s.date === dateKey);
    if (existing) {
      existing.songsCompleted += 1;
    } else {
      stamps.push({
        date: dateKey,
        songsCompleted: 1,
        stickerId: STICKERS[stamps.length % STICKERS.length],
      });
    }
    this.writeJson(KEY_STAMPS, stamps);
  }

  getStamps(): StampRecord[] {
    const raw = this.readJson<unknown>(KEY_STAMPS, []);
    return Array.isArray(raw) ? (raw as StampRecord[]) : [];
  }

  getStreak(todayKey = todayDateKey()): number {
    const dates = new Set(this.getStamps().map((s) => s.date));
    let streak = 0;
    const cursor = new Date(`${todayKey}T12:00:00Z`);
    while (true) {
      const k = cursor.toISOString().slice(0, 10);
      if (!dates.has(k)) break;
      streak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    return streak;
  }

  getCustomSongs(): Song[] {
    const raw = this.readJson<unknown>(KEY_CUSTOM_SONGS, []);
    return Array.isArray(raw) ? (raw as Song[]) : [];
  }

  saveCustomSong(song: Song): Song[] {
    const list = this.getCustomSongs().filter((s) => s.id !== song.id);
    list.unshift(song);
    this.writeJson(KEY_CUSTOM_SONGS, list);
    return list;
  }

  deleteCustomSong(songId: string): Song[] {
    const list = this.getCustomSongs().filter((s) => s.id !== songId);
    this.writeJson(KEY_CUSTOM_SONGS, list);
    return list;
  }

  replaceCustomSongs(songs: Song[]): Song[] {
    this.writeJson(KEY_CUSTOM_SONGS, songs);
    return songs;
  }

  getDriveConfig(): DriveSyncConfig {
    return {
      endpointUrl: '',
      secret: '',
      autoSyncOnStart: true,
      ...this.readJson<Partial<DriveSyncConfig>>(KEY_DRIVE_CONFIG, {}),
    };
  }

  saveDriveConfig(next: Partial<DriveSyncConfig>): DriveSyncConfig {
    const merged = { ...this.getDriveConfig(), ...next };
    this.writeJson(KEY_DRIVE_CONFIG, merged);
    return merged;
  }
}
