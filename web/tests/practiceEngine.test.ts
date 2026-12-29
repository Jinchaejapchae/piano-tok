import { describe, expect, it, vi } from 'vitest';
import type { AudioBackend } from '../src/audio/types';
import { PracticeEngine, groupNotesIntoSteps } from '../src/engine/practiceEngine';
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

const sampleSong: Song = {
  id: 'test-song',
  title: '테스트',
  subtitle: '',
  stage: 4,
  category: 'lesson',
  license: 'original',
  bpm: 120, // 500ms per beat
  timeSignature: '4/4',
  keySignature: 'C',
  clefMode: 'grand',
  keyboardRange: { startMidi: 48, endMidi: 72 },
  notes: [
    // Step 0 (beat 0): RH C4 + E4 chord + LH C3
    { id: 'n1', beat: 0, duration: 1, midi: 60, hand: 'R', finger: 1 },
    { id: 'n2', beat: 0, duration: 1, midi: 64, hand: 'R', finger: 3 },
    { id: 'n3', beat: 0, duration: 2, midi: 48, hand: 'L', finger: 5 },
    // Step 1 (beat 1): RH G4
    { id: 'n4', beat: 1, duration: 1, midi: 67, hand: 'R', finger: 5 },
  ],
};

describe('PracticeEngine', () => {
  it('groups simultaneous notes by beat into steps', () => {
    const steps = groupNotesIntoSteps(sampleSong.notes);
    expect(steps).toHaveLength(2);
    expect(steps[0].notes).toHaveLength(3);
    expect(steps[1].notes).toHaveLength(1);
  });

  it('handles staggered 2-note chord within 350ms window in Wait Mode without false wrong', () => {
    const audio = makeAudioMock();
    const engine = new PracticeEngine(audio);
    engine.loadSong(sampleSong, { mode: 'wait', handMode: 'R', tempoScale: 1 });
    engine.start(0);

    // Wrong key first -> wrong, does not advance
    const w = engine.handleNoteOn(62, 1000);
    expect(w.outcome).toBe('wrong');
    expect(engine.getSnapshot().currentStepIndex).toBe(0);

    // Press C4 at 1050ms -> partial
    const p1 = engine.handleNoteOn(60, 1050);
    expect(p1.outcome).toBe('partial');
    expect(engine.getSnapshot().currentStepIndex).toBe(0);

    // Press E4 at 1250ms (200ms later, <= 350ms) -> hit, advances & plays LH backing at 0.6 velocity
    const p2 = engine.handleNoteOn(64, 1250);
    expect(p2.outcome).toBe('hit');
    expect(engine.getSnapshot().currentStepIndex).toBe(1);
    expect(audio.playTimedNote).toHaveBeenCalledWith(48, expect.any(Number), 0.6);

    // Final note -> song completed with >= 1 star
    const p3 = engine.handleNoteOn(67, 1500);
    expect(p3.outcome).toBe('hit');
    const snap = engine.getSnapshot();
    expect(snap.completed).toBe(true);
    expect(snap.stars).toBeGreaterThanOrEqual(1);
  });

  it('runs Rhythm Mode with 4-beat count-in, note-on tolerance, and non-blocking scroll', () => {
    const audio = makeAudioMock();
    const engine = new PracticeEngine(audio);
    engine.loadSong(sampleSong, { mode: 'rhythm', handMode: 'R', tempoScale: 1 });
    engine.start(1000); // 120 BPM = 500ms/beat -> 4-beat count-in ends at 3000ms

    engine.tick(1010);
    expect(engine.getSnapshot().countInRemaining).toBe(4);
    expect(audio.playMetronome).toHaveBeenCalled();

    // At t=3050ms (beat 0 + 50ms -> within ±220ms perfect window)
    engine.tick(3050);
    expect(engine.getSnapshot().countInRemaining).toBe(0);
    const r1 = engine.handleNoteOn(60, 3050);
    expect(r1.outcome).toBe('perfect');

    // Advance past entire song -> completes without stalling on missed notes, awards >= 1 star
    engine.tick(6000);
    const snap = engine.getSnapshot();
    expect(snap.completed).toBe(true);
    expect(snap.stars).toBeGreaterThanOrEqual(1);
  });

  it('auto-plays all notes on schedule in Listen Mode', () => {
    const audio = makeAudioMock();
    const engine = new PracticeEngine(audio);
    engine.loadSong(sampleSong, { mode: 'listen', handMode: 'both', tempoScale: 1 });
    engine.start(0);

    engine.tick(10);
    expect(audio.playTimedNote).toHaveBeenCalledTimes(3); // beat 0 notes
    engine.tick(520);
    expect(audio.playTimedNote).toHaveBeenCalledTimes(4); // beat 1 note
  });
});
