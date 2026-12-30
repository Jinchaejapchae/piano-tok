import type { AudioBackend } from '../audio/types';
import type { NoteEvent, Song } from '../types/music';
import type { HandMode, PracticeMode } from '../types/progress';

export interface PracticeStep {
  beat: number;
  notes: NoteEvent[];
}

export interface PracticeOptions {
  mode: PracticeMode;
  handMode: HandMode;
  tempoScale: number;
}

export interface JudgmentResult {
  outcome: 'hit' | 'partial' | 'perfect' | 'good' | 'wrong' | 'ignored';
  matchedNoteIds: string[];
  advancedStep: boolean;
}

export interface AutoPressedNote {
  midi: number;
  hand: 'R' | 'L';
  noteId: string;
}

export interface EngineSnapshot {
  song: Song | null;
  mode: PracticeMode;
  handMode: HandMode;
  tempoScale: number;
  running: boolean;
  completed: boolean;
  currentBeat: number;
  totalBeats: number;
  currentStepIndex: number;
  totalSteps: number;
  countInRemaining: number;
  targetNotes: NoteEvent[];
  activeAutoNotes: AutoPressedNote[];
  matchedInStepIds: string[];
  completedNoteIds: Set<string>;
  combo: number;
  maxCombo: number;
  lastRating: '' | '완벽해요! ✨' | '좋아요! 🎵' | '한 번 더! 💛';
  accuracy: number;
  stars: 0 | 1 | 2 | 3;
}

const CHORD_WINDOW_MS = 350;
const RHYTHM_PERFECT_MS = 220;
const RHYTHM_GOOD_MS = 400;

export function groupNotesIntoSteps(notes: NoteEvent[]): PracticeStep[] {
  const sorted = [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  const steps: PracticeStep[] = [];
  for (const note of sorted) {
    const last = steps[steps.length - 1];
    if (last && Math.abs(last.beat - note.beat) < 0.001) {
      last.notes.push(note);
    } else {
      steps.push({ beat: note.beat, notes: [note] });
    }
  }
  return steps;
}

export class PracticeEngine {
  private audio: AudioBackend;
  private song: Song | null = null;
  private mode: PracticeMode = 'wait';
  private handMode: HandMode = 'both';
  private tempoScale = 1;
  private steps: PracticeStep[] = [];
  private playableStepIndices: number[] = [];
  private playableCursor = 0;

  private running = false;
  private completed = false;
  private startMs = 0;
  private currentBeat = 0;
  private totalBeats = 0;
  private countInRemaining = 0;
  private lastMetronomeBeat = -999;

  private pendingChordHits = new Map<string, number>(); // noteId -> timestamp
  private completedNoteIds = new Set<string>();
  private playedBackingSteps = new Set<number>();
  private totalPlayableNotes = 0;
  private hitCount = 0;
  private wrongCount = 0;
  private combo = 0;
  private maxCombo = 0;
  private lastRating: '' | '완벽해요! ✨' | '좋아요! 🎵' | '한 번 더! 💛' = '';

  constructor(audio: AudioBackend) {
    this.audio = audio;
  }

  loadSong(song: Song, opts: PracticeOptions): void {
    this.song = song;
    this.mode = opts.mode;
    this.handMode = opts.handMode;
    this.tempoScale = Math.max(0.5, Math.min(1.3, opts.tempoScale));
    this.steps = groupNotesIntoSteps(song.notes);
    this.totalBeats = song.notes.reduce((max, n) => Math.max(max, n.beat + n.duration), 0);

    this.playableStepIndices = [];
    this.totalPlayableNotes = 0;
    this.steps.forEach((step, idx) => {
      const active = this.getActiveNotesForStep(step);
      if (active.length > 0) {
        this.playableStepIndices.push(idx);
        this.totalPlayableNotes += active.length;
      }
    });

    this.reset();
  }

  private getActiveNotesForStep(step: PracticeStep): NoteEvent[] {
    if (this.handMode === 'both') return step.notes;
    return step.notes.filter((n) => n.hand === this.handMode);
  }

  private getBackingNotesForStep(step: PracticeStep): NoteEvent[] {
    if (this.handMode === 'both') return [];
    return step.notes.filter((n) => n.hand !== this.handMode);
  }

  private msPerBeat(): number {
    if (!this.song) return 600;
    return (60_000 / (this.song.bpm * this.tempoScale));
  }

  start(nowMs = performance.now()): void {
    if (!this.song) return;
    this.running = true;
    this.completed = false;
    this.startMs = nowMs;
    this.lastMetronomeBeat = -999;
    this.countInRemaining = this.mode === 'rhythm' ? 4 : 0;
  }

  pause(): void {
    this.running = false;
    this.audio.stopAll();
  }

  reset(): void {
    this.running = false;
    this.completed = false;
    this.playableCursor = 0;
    this.currentBeat = this.steps[0]?.beat ?? 0;
    this.countInRemaining = this.mode === 'rhythm' ? 4 : 0;
    this.lastMetronomeBeat = -999;
    this.pendingChordHits.clear();
    this.completedNoteIds.clear();
    this.playedBackingSteps.clear();
    this.hitCount = 0;
    this.wrongCount = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastRating = '';
  }

  private computeAccuracyAndStars(): { accuracy: number; stars: 0 | 1 | 2 | 3 } {
    if (!this.completed && this.hitCount === 0) {
      return { accuracy: 0, stars: 0 };
    }
    const denom = Math.max(1, this.totalPlayableNotes + this.wrongCount);
    const accuracy = Math.min(100, Math.round((this.hitCount / denom) * 100));
    if (!this.completed) return { accuracy, stars: 0 };
    if (accuracy >= 85) return { accuracy, stars: 3 };
    if (accuracy >= 65) return { accuracy, stars: 2 };
    return { accuracy, stars: 1 };
  }

  private playBackingForStepIndex(stepIdx: number): void {
    if (this.playedBackingSteps.has(stepIdx)) return;
    this.playedBackingSteps.add(stepIdx);
    const step = this.steps[stepIdx];
    if (!step) return;
    const backing = this.getBackingNotesForStep(step);
    const beatSec = this.msPerBeat() / 1000;
    for (const n of backing) {
      this.audio.playTimedNote(n.midi, n.duration * beatSec, 0.6);
    }
  }

  private playAllNotesForStepIndex(stepIdx: number): void {
    if (this.playedBackingSteps.has(stepIdx)) return;
    this.playedBackingSteps.add(stepIdx);
    const step = this.steps[stepIdx];
    if (!step) return;
    const beatSec = this.msPerBeat() / 1000;
    for (const n of step.notes) {
      this.audio.playTimedNote(n.midi, n.duration * beatSec, n.hand === 'R' ? 0.85 : 0.65);
      this.completedNoteIds.add(n.id);
    }
  }

  handleNoteOn(midi: number, nowMs = performance.now()): JudgmentResult {
    if (!this.song || this.completed || this.mode === 'listen') {
      return { outcome: 'ignored', matchedNoteIds: [], advancedStep: false };
    }

    if (this.mode === 'wait') {
      const stepIdx = this.playableStepIndices[this.playableCursor];
      if (stepIdx === undefined) {
        return { outcome: 'ignored', matchedNoteIds: [], advancedStep: false };
      }
      const step = this.steps[stepIdx];
      const targets = this.getActiveNotesForStep(step);

      // Expire stale partial chord presses outside 350ms window
      for (const [noteId, ts] of this.pendingChordHits) {
        if (nowMs - ts > CHORD_WINDOW_MS) {
          this.pendingChordHits.delete(noteId);
        }
      }

      const matched = targets.find((n) => n.midi === midi && !this.pendingChordHits.has(n.id));
      if (!matched) {
        // Ignore duplicate press of an already-held chord note inside the window
        const alreadyHeld = targets.some((n) => n.midi === midi && this.pendingChordHits.has(n.id));
        if (alreadyHeld) {
          return { outcome: 'partial', matchedNoteIds: [], advancedStep: false };
        }
        this.wrongCount += 1;
        this.combo = 0;
        this.lastRating = '한 번 더! 💛';
        return { outcome: 'wrong', matchedNoteIds: [], advancedStep: false };
      }

      this.pendingChordHits.set(matched.id, nowMs);
      const allMatched = targets.every((n) => this.pendingChordHits.has(n.id));
      if (!allMatched) {
        return { outcome: 'partial', matchedNoteIds: [matched.id], advancedStep: false };
      }

      // Entire step completed!
      const ids = targets.map((n) => n.id);
      for (const id of ids) this.completedNoteIds.add(id);
      this.hitCount += ids.length;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.lastRating = '완벽해요! ✨';
      this.pendingChordHits.clear();
      this.playBackingForStepIndex(stepIdx);

      // Play any intervening backing-only steps up to next playable step
      const prevStepIdx = stepIdx;
      this.playableCursor += 1;
      const nextStepIdx = this.playableStepIndices[this.playableCursor];
      if (nextStepIdx !== undefined) {
        for (let i = prevStepIdx + 1; i < nextStepIdx; i++) {
          this.playBackingForStepIndex(i);
        }
        this.currentBeat = this.steps[nextStepIdx].beat;
      } else {
        this.currentBeat = this.totalBeats;
        this.completed = true;
        this.running = false;
        this.audio.playFeedback('complete');
      }

      return { outcome: 'hit', matchedNoteIds: ids, advancedStep: true };
    }

    // Rhythm mode: note-on timing window around currentBeat
    if (this.countInRemaining > 0) {
      return { outcome: 'ignored', matchedNoteIds: [], advancedStep: false };
    }
    const msBeat = this.msPerBeat();
    let bestNote: NoteEvent | null = null;
    let bestDeltaMs = Infinity;

    for (const stepIdx of this.playableStepIndices) {
      const step = this.steps[stepIdx];
      const deltaMs = Math.abs((step.beat - this.currentBeat) * msBeat);
      if (deltaMs > RHYTHM_GOOD_MS) continue;
      for (const n of this.getActiveNotesForStep(step)) {
        if (n.midi === midi && !this.completedNoteIds.has(n.id) && deltaMs < bestDeltaMs) {
          bestDeltaMs = deltaMs;
          bestNote = n;
        }
      }
    }

    if (!bestNote) {
      this.wrongCount += 1;
      this.combo = 0;
      this.lastRating = '한 번 더! 💛';
      return { outcome: 'wrong', matchedNoteIds: [], advancedStep: false };
    }

    this.completedNoteIds.add(bestNote.id);
    this.hitCount += 1;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const outcome = bestDeltaMs <= RHYTHM_PERFECT_MS ? 'perfect' : 'good';
    this.lastRating = outcome === 'perfect' ? '완벽해요! ✨' : '좋아요! 🎵';
    return { outcome, matchedNoteIds: [bestNote.id], advancedStep: false };
  }

  tick(nowMs: number): EngineSnapshot {
    if (!this.song || !this.running || this.completed) {
      return this.getSnapshot();
    }

    const msBeat = this.msPerBeat();
    const elapsedBeats = (nowMs - this.startMs) / msBeat;

    if (this.mode === 'listen') {
      this.currentBeat = Math.max(0, elapsedBeats);
      this.steps.forEach((step, idx) => {
        if (step.beat <= this.currentBeat + 0.05) {
          this.playAllNotesForStepIndex(idx);
        }
      });
      while (
        this.playableCursor < this.playableStepIndices.length &&
        this.steps[this.playableStepIndices[this.playableCursor]].beat < this.currentBeat - 0.1
      ) {
        this.playableCursor += 1;
      }
      if (this.currentBeat >= this.totalBeats + 0.5) {
        this.completed = true;
        this.running = false;
      }
      return this.getSnapshot();
    }

    if (this.mode === 'rhythm') {
      const countInBeats = 4;
      const beatIndex = Math.floor(elapsedBeats);
      if (beatIndex > this.lastMetronomeBeat) {
        this.lastMetronomeBeat = beatIndex;
        const beatsPerMeasure = Number(this.song.timeSignature.split('/')[0]) || 4;
        this.audio.playMetronome(beatIndex % beatsPerMeasure === 0);
      }

      if (elapsedBeats < countInBeats) {
        this.countInRemaining = Math.max(1, countInBeats - Math.floor(elapsedBeats));
        this.currentBeat = 0;
        return this.getSnapshot();
      }

      this.countInRemaining = 0;
      this.currentBeat = elapsedBeats - countInBeats;

      // Auto-play backing hand on schedule
      this.steps.forEach((step, idx) => {
        if (step.beat <= this.currentBeat + 0.05) {
          this.playBackingForStepIndex(idx);
        }
      });

      while (
        this.playableCursor < this.playableStepIndices.length &&
        this.steps[this.playableStepIndices[this.playableCursor]].beat < this.currentBeat - 0.25
      ) {
        this.playableCursor += 1;
      }

      if (this.currentBeat >= this.totalBeats + 0.6) {
        this.completed = true;
        this.running = false;
        this.audio.playFeedback('complete');
      }
    }

    return this.getSnapshot();
  }

  private computeActiveAutoNotes(): AutoPressedNote[] {
    if (!this.song || !this.running || this.completed) return [];
    if (this.mode === 'listen') {
      const out: AutoPressedNote[] = [];
      for (const n of this.song.notes) {
        const end = n.beat + Math.max(0.2, n.duration * 0.92);
        if (this.currentBeat >= n.beat - 0.02 && this.currentBeat < end) {
          out.push({ midi: n.midi, hand: n.hand, noteId: n.id });
        }
      }
      return out;
    }
    if (this.mode === 'rhythm' && this.countInRemaining === 0 && this.handMode !== 'both') {
      const out: AutoPressedNote[] = [];
      for (const n of this.song.notes) {
        if (n.hand === this.handMode) continue;
        const end = n.beat + Math.max(0.2, n.duration * 0.92);
        if (this.currentBeat >= n.beat - 0.02 && this.currentBeat < end) {
          out.push({ midi: n.midi, hand: n.hand, noteId: n.id });
        }
      }
      return out;
    }
    return [];
  }

  getSnapshot(): EngineSnapshot {
    const stepIdx = this.playableStepIndices[this.playableCursor];
    const targetNotes =
      stepIdx !== undefined && !this.completed ? this.getActiveNotesForStep(this.steps[stepIdx]) : [];
    const { accuracy, stars } = this.computeAccuracyAndStars();

    return {
      song: this.song,
      mode: this.mode,
      handMode: this.handMode,
      tempoScale: this.tempoScale,
      running: this.running,
      completed: this.completed,
      currentBeat: this.currentBeat,
      totalBeats: this.totalBeats,
      currentStepIndex: this.playableCursor,
      totalSteps: this.playableStepIndices.length,
      countInRemaining: this.countInRemaining,
      targetNotes,
      activeAutoNotes: this.computeActiveAutoNotes(),
      matchedInStepIds: Array.from(this.pendingChordHits.keys()),
      completedNoteIds: this.completedNoteIds,
      combo: this.combo,
      maxCombo: this.maxCombo,
      lastRating: this.lastRating,
      accuracy,
      stars,
    };
  }
}
