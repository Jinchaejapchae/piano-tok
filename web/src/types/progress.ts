export type PracticeMode = 'wait' | 'rhythm' | 'listen';
export type HandMode = 'both' | 'R' | 'L';
export type VoicePreset = 'piano' | 'musicbox' | 'epiano';
export type KeyboardLayoutOverride = 'auto' | 'single' | 'dual';

export interface AppSettings {
  showSolfege: boolean;
  showFingers: boolean;
  showRainbowColors: boolean;
  voicePreset: VoicePreset;
  metronomeEnabled: boolean;
  tempoScale: number;
  keyboardLayout: KeyboardLayoutOverride;
}

export interface SongProgress {
  songId: string;
  bestStars: 0 | 1 | 2 | 3;
  bestAccuracy: number;
  playCount: number;
  lastPlayedAt: string;
}

export interface StampRecord {
  date: string; // YYYY-MM-DD
  songsCompleted: number;
  stickerId: string;
}
