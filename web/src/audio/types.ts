import type { VoicePreset } from '../types/progress';

export interface AudioBackend {
  unlock(): Promise<void>;
  noteOn(midi: number, velocity?: number, voiceId?: string): void;
  noteOff(midi: number, voiceId?: string): void;
  playTimedNote(midi: number, durationSec: number, velocity?: number): void;
  stopAll(): void;
  setPreset(preset: VoicePreset): void;
  getPreset(): VoicePreset;
  playMetronome(accent: boolean): void;
  playFeedback(kind: 'sparkle' | 'complete'): void;
}
