import { describe, expect, it, vi } from 'vitest';
import { WebAudioPianoSynth } from '../src/audio/webAudioSynth';

function createMockAudioContext() {
  const oscillators: Array<{ type: string; frequency: { value: number }; started: boolean; stopped: boolean }> = [];
  const resume = vi.fn(async () => {
    ctx.state = 'running';
  });

  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });

  const makeNode = () => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  });

  const ctx = {
    state: 'suspended' as 'suspended' | 'running',
    currentTime: 1.0,
    destination: makeNode(),
    resume,
    createDynamicsCompressor: vi.fn(() => ({
      ...makeNode(),
      threshold: makeParam(-14),
      knee: makeParam(12),
      ratio: makeParam(4),
      attack: makeParam(0.003),
      release: makeParam(0.15),
    })),
    createGain: vi.fn(() => ({
      ...makeNode(),
      gain: makeParam(1),
    })),
    createBiquadFilter: vi.fn(() => ({
      ...makeNode(),
      type: 'lowpass',
      frequency: makeParam(3000),
      Q: makeParam(1),
    })),
    createOscillator: vi.fn(() => {
      const osc = {
        ...makeNode(),
        type: 'sine',
        frequency: makeParam(440),
        started: false,
        stopped: false,
        start: vi.fn(() => {
          osc.started = true;
        }),
        stop: vi.fn(() => {
          osc.stopped = true;
        }),
      };
      oscillators.push(osc);
      return osc;
    }),
    oscillators,
  };

  return ctx;
}

describe('WebAudioPianoSynth', () => {
  it('unlocks suspended AudioContext cleanly and schedules harmonics through compressor', async () => {
    const mockCtx = createMockAudioContext();
    const synth = new WebAudioPianoSynth(() => mockCtx as unknown as AudioContext);

    await synth.unlock();
    expect(mockCtx.resume).toHaveBeenCalledTimes(1);

    synth.noteOn(60, 0.9, 'p1');
    expect(mockCtx.createDynamicsCompressor).toHaveBeenCalledTimes(1);
    expect(mockCtx.oscillators.some((o) => Math.abs(o.frequency.value - 261.6256) < 0.1)).toBe(true);
    expect(synth.getActiveVoiceCount()).toBe(1);

    synth.noteOff(60, 'p1');
    expect(synth.getActiveVoiceCount()).toBe(0);
  });

  it('caps polyphony at 16 active voices via oldest-voice stealing', async () => {
    const mockCtx = createMockAudioContext();
    const synth = new WebAudioPianoSynth(() => mockCtx as unknown as AudioContext);
    await synth.unlock();

    for (let i = 0; i < 20; i++) {
      synth.noteOn(48 + i, 0.8, `v-${i}`);
    }
    expect(synth.getActiveVoiceCount()).toBe(16);

    synth.stopAll();
    expect(synth.getActiveVoiceCount()).toBe(0);
  });

  it('switches voice presets and plays metronome & feedback chimes', async () => {
    const mockCtx = createMockAudioContext();
    const synth = new WebAudioPianoSynth(() => mockCtx as unknown as AudioContext);
    await synth.unlock();

    synth.setPreset('musicbox');
    expect(synth.getPreset()).toBe('musicbox');
    synth.noteOn(72, 0.8);

    synth.setPreset('epiano');
    expect(synth.getPreset()).toBe('epiano');
    synth.noteOn(64, 0.8);

    const beforeCount = mockCtx.oscillators.length;
    synth.playMetronome(true);
    synth.playMetronome(false);
    synth.playFeedback('complete');
    expect(mockCtx.oscillators.length).toBeGreaterThan(beforeCount + 2);
  });
});
