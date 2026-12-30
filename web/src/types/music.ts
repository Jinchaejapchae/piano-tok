export type KeySignature = 'C' | 'G' | 'F';

export type NoteSpelling =
  | 'C'
  | 'C#'
  | 'Db'
  | 'D'
  | 'D#'
  | 'Eb'
  | 'E'
  | 'F'
  | 'F#'
  | 'Gb'
  | 'G'
  | 'G#'
  | 'Ab'
  | 'A'
  | 'A#'
  | 'Bb'
  | 'B';

export type Hand = 'R' | 'L';
export type Finger = 1 | 2 | 3 | 4 | 5;
export type ClefMode = 'treble' | 'grand';
export type SongLicense = 'public-domain' | 'original' | 'user-private';
export type TimeSignature = '4/4' | '3/4' | '2/4';
export type StageNumber = 1 | 2 | 3 | 4 | 5;

export interface NoteEvent {
  id: string;
  beat: number;
  duration: number;
  midi: number;
  spelling?: NoteSpelling;
  hand: Hand;
  finger?: Finger;
  lyric?: string;
}

export interface KeyboardRange {
  startMidi: number;
  endMidi: number;
}

export interface Song {
  id: string;
  title: string;
  subtitle: string;
  stage: StageNumber;
  category: 'lesson' | 'nursery' | 'folk' | 'classic' | 'pop-practice' | 'custom';
  license: SongLicense;
  composer?: string;
  bpm: number;
  timeSignature: TimeSignature;
  keySignature: KeySignature;
  clefMode: ClefMode;
  keyboardRange: KeyboardRange;
  notes: NoteEvent[];
  driveFileId?: string;
  driveUpdatedAt?: string;
}

export interface LessonStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  kind: 'info' | 'key-drill';
  highlightMidis?: number[];
  targetMidis?: number[];
  requiredHits?: number;
  clefPreview?: 'treble' | 'bass' | 'grand';
}

export interface InteractiveLesson {
  id: string;
  stage: StageNumber;
  title: string;
  subtitle: string;
  keyboardRange: KeyboardRange;
  steps: LessonStep[];
  followUpSongId: string;
}
