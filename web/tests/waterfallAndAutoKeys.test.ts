import { describe, expect, it, vi } from 'vitest';
import type { AudioBackend } from '../src/audio/types';
import { PracticeEngine } from '../src/engine/practiceEngine';
import { computeKeyGeometryMap } from '../src/input/keyboardLayout';
import type { Song } from '../src/types/music';

function makeAudioMock(): AudioBackend {
  return {
    unlock: vi.fn(async () => {}),
    noteOn: vi.fn(),
    noteOff: vi.fn(),
    playTimedNote: vi.fn(),
    stopAll: vi.fn(),
    setPreset: vi.fn(),
    getPreset: vi.fn(() => 'piano' as const),
    playMetronome: vi.fn(),
    playFeedback: vi.fn(),
  };
}

const demoSong: Song = {
  id: 'auto-key-test',
  title: '자동 건반 테스트',
  subtitle: '',
  stage: 5,
  category: 'classic',
  license: 'public-domain',
  bpm: 120, // 500ms per beat
  timeSignature: '4/4',
  keySignature: 'C',
  clefMode: 'grand',
  keyboardRange: { startMidi: 48, endMidi: 72 },
  notes: [
    { id: 'a1', beat: 0, duration: 1, midi: 60, hand: 'R', finger: 1 },
    { id: 'a2', beat: 0, duration: 2, midi: 48, hand: 'L', finger: 5 },
    { id: 'a3', beat: 1, duration: 1, midi: 64, hand: 'R', finger: 3 },
  ],
};

describe('auto-pressed keys, combo counter, and waterfall key alignment', () => {
  it('exposes currently sounding auto-played keys in Listen Mode for live key press animation', () => {
    const engine = new PracticeEngine(makeAudioMock());
    engine.loadSong(demoSong, { mode: 'listen', handMode: 'both', tempoScale: 1 });
    engine.start(0);

    // At t=100ms (beat 0.2): C4 (0..1) and C3 (0..2) are active
    const s1 = engine.tick(100);
    expect(s1.activeAutoNotes.map((n) => n.midi).sort()).toEqual([48, 60]);

    // At t=600ms (beat 1.2): C3 (0..2) still held, C4 released, E4 (1..2) pressed
    const s2 = engine.tick(600);
    expect(s2.activeAutoNotes.map((n) => n.midi).sort()).toEqual([48, 64]);

    // At t=1200ms (beat 2.4): all released
    const s3 = engine.tick(1200);
    expect(s3.activeAutoNotes).toEqual([]);
  });

  it('tracks combo streak on hits and resets on wrong press', () => {
    const engine = new PracticeEngine(makeAudioMock());
    engine.loadSong(demoSong, { mode: 'wait', handMode: 'R', tempoScale: 1 });
    engine.start(0);

    engine.handleNoteOn(60, 100);
    expect(engine.getSnapshot().combo).toBe(1);

    engine.handleNoteOn(62, 200); // wrong
    expect(engine.getSnapshot().combo).toBe(0);

    engine.handleNoteOn(64, 300);
    expect(engine.getSnapshot().combo).toBe(1);
    expect(engine.getSnapshot().maxCombo).toBe(1);
  });

  it('computes exact percentage geometry for every white and black key for waterfall alignment', () => {
    const geo = computeKeyGeometryMap(60, 72); // C4..C5 (8 white keys)
    const c4 = geo.get(60)!;
    const cs4 = geo.get(61)!;
    const c5 = geo.get(72)!;

    expect(c4.isBlack).toBe(false);
    expect(c4.leftPct).toBeCloseTo(0, 3);
    expect(c4.widthPct).toBeCloseTo(12.5, 3);
    expect(cs4.isBlack).toBe(true);
    expect(cs4.leftPct).toBeGreaterThan(c4.leftPct);
    expect(cs4.leftPct).toBeLessThan(12.5);
    expect(c5.leftPct + c5.widthPct).toBeCloseTo(100, 3);
  });
});
