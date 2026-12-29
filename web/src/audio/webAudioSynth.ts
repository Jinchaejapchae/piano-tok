import { midiToFrequency } from '../theory/pitch';
import type { VoicePreset } from '../types/progress';
import type { AudioBackend } from './types';

interface ActiveVoice {
  key: string;
  startedAt: number;
  stop: (immediate?: boolean) => void;
}

const MAX_VOICES = 16;

interface PresetProfile {
  harmonics: Array<{ ratio: number; type: OscillatorType; gain: number }>;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  filterFreq: number;
}

const PRESETS: Record<VoicePreset, PresetProfile> = {
  piano: {
    harmonics: [
      { ratio: 1, type: 'triangle', gain: 0.72 },
      { ratio: 2, type: 'sine', gain: 0.28 },
      { ratio: 3, type: 'sine', gain: 0.14 },
      { ratio: 4, type: 'sine', gain: 0.06 },
    ],
    attack: 0.006,
    decay: 0.45,
    sustain: 0.22,
    release: 0.28,
    filterFreq: 3400,
  },
  musicbox: {
    harmonics: [
      { ratio: 1, type: 'sine', gain: 0.75 },
      { ratio: 2, type: 'sine', gain: 0.2 },
      { ratio: 4, type: 'sine', gain: 0.12 },
    ],
    attack: 0.003,
    decay: 0.7,
    sustain: 0.05,
    release: 0.45,
    filterFreq: 6200,
  },
  epiano: {
    harmonics: [
      { ratio: 1, type: 'sine', gain: 0.8 },
      { ratio: 2, type: 'triangle', gain: 0.22 },
      { ratio: 3, type: 'sine', gain: 0.08 },
    ],
    attack: 0.01,
    decay: 0.6,
    sustain: 0.35,
    release: 0.35,
    filterFreq: 2400,
  },
};

export class WebAudioPianoSynth implements AudioBackend {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private preset: VoicePreset = 'piano';
  private activeVoices = new Map<string, ActiveVoice>();
  private factory: () => AudioContext;

  constructor(factory?: () => AudioContext) {
    this.factory =
      factory ??
      (() => {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        return new AudioCtx({ latencyHint: 'interactive' });
      });
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      try {
        this.ctx = this.factory();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.003;
        this.compressor.release.value = 0.15;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;

        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        // Ignore browser autoplay rejection until next gesture
      }
    }
  }

  setPreset(preset: VoicePreset): void {
    this.preset = preset;
  }

  getPreset(): VoicePreset {
    return this.preset;
  }

  getActiveVoiceCount(): number {
    return this.activeVoices.size;
  }

  private evictOldestIfNeeded(): void {
    while (this.activeVoices.size >= MAX_VOICES) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, v] of this.activeVoices) {
        if (v.startedAt < oldestTime) {
          oldestTime = v.startedAt;
          oldestKey = k;
        }
      }
      if (!oldestKey) break;
      const v = this.activeVoices.get(oldestKey);
      this.activeVoices.delete(oldestKey);
      v?.stop(true);
    }
  }

  noteOn(midi: number, velocity = 0.85, voiceId?: string): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }

    const key = voiceId ? `${voiceId}:${midi}` : `midi:${midi}`;
    const existing = this.activeVoices.get(key);
    if (existing) {
      this.activeVoices.delete(key);
      existing.stop(true);
    }

    this.evictOldestIfNeeded();

    const profile = PRESETS[this.preset];
    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const vel = Math.max(0.1, Math.min(1, velocity));

    const envGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(8000, profile.filterFreq * (0.65 + vel * 0.6));

    envGain.gain.setValueAtTime(0.0001, now);
    envGain.gain.linearRampToValueAtTime(0.38 * vel, now + profile.attack);
    envGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, 0.38 * vel * profile.sustain),
      now + profile.attack + profile.decay
    );

    filter.connect(envGain);
    envGain.connect(this.masterGain);

    const oscs: OscillatorNode[] = [];
    for (const h of profile.harmonics) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = h.type;
      osc.frequency.value = freq * h.ratio;
      g.gain.value = h.gain;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscs.push(osc);
    }

    let stopped = false;
    const stop = (immediate = false) => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const rel = immediate ? 0.03 : profile.release;
      try {
        envGain.gain.cancelScheduledValues(t);
        envGain.gain.setValueAtTime(Math.max(0.0001, envGain.gain.value), t);
        envGain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        for (const osc of oscs) {
          osc.stop(t + rel + 0.02);
        }
      } catch {
        // Ignore already-stopped nodes
      }
    };

    this.activeVoices.set(key, { key, startedAt: now, stop });
  }

  noteOff(midi: number, voiceId?: string): void {
    const key = voiceId ? `${voiceId}:${midi}` : `midi:${midi}`;
    const v = this.activeVoices.get(key);
    if (v) {
      this.activeVoices.delete(key);
      v.stop(false);
    }
  }

  playTimedNote(midi: number, durationSec: number, velocity = 0.7): void {
    const id = `timed-${Math.random().toString(36).slice(2, 8)}`;
    this.noteOn(midi, velocity, id);
    const ms = Math.max(80, Math.round(durationSec * 1000));
    setTimeout(() => {
      this.noteOff(midi, id);
    }, ms);
  }

  stopAll(): void {
    for (const v of this.activeVoices.values()) {
      v.stop(true);
    }
    this.activeVoices.clear();
  }

  playMetronome(accent: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accent ? 1180 : 840;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(accent ? 0.22 : 0.13, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playFeedback(kind: 'sparkle' | 'complete'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }
    const notes = kind === 'sparkle' ? [76, 81] : [60, 64, 67, 72];
    const now = ctx.currentTime;
    notes.forEach((midi, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = midiToFrequency(midi);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}
