import { describe, expect, it } from 'vitest';
import {
  computeMeasureAccidentals,
  midiToFrequency,
  midiToKoreanSolfege,
  resolvePitchDisplay,
} from '../src/theory/pitch';
import type { NoteEvent } from '../src/types/music';

describe('pitch theory', () => {
  it('computes 12-TET frequency accurately for A4 and middle C', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 4);
    expect(midiToFrequency(60)).toBeCloseTo(261.6256, 3);
  });

  it('respects explicit enharmonic spellings for D# vs Eb', () => {
    const dSharp = resolvePitchDisplay(63, 'C', 'D#');
    expect(dSharp.letter).toBe('D');
    expect(dSharp.accidental).toBe('#');
    expect(dSharp.octave).toBe(4);
    expect(dSharp.koreanName).toBe('레#');

    const eFlat = resolvePitchDisplay(63, 'F', 'Eb');
    expect(eFlat.letter).toBe('E');
    expect(eFlat.accidental).toBe('b');
    expect(eFlat.octave).toBe(4);
    expect(eFlat.koreanName).toBe('미b');
  });

  it('maps middle C4 to diatonicStep 0, Korean 도, and rainbow coral color', () => {
    const c4 = resolvePitchDisplay(60, 'C');
    expect(c4.diatonicStep).toBe(0);
    expect(c4.koreanName).toBe('도');
    expect(c4.colorHex).toBe('#FF6B7B');
    expect(midiToKoreanSolfege(60)).toBe('도');
  });

  it('handles measure-scoped accidentals and naturals under G major key signature', () => {
    const notes: NoteEvent[] = [
      { id: 'n1', beat: 0, duration: 1, midi: 66, spelling: 'F#', hand: 'R' },
      { id: 'n2', beat: 1, duration: 1, midi: 65, spelling: 'F', hand: 'R' },
      { id: 'n3', beat: 4, duration: 1, midi: 66, spelling: 'F#', hand: 'R' },
    ];

    const standard = computeMeasureAccidentals(notes, 'G', 4, false);
    expect(standard.get('n1')).toEqual({ symbol: '', isHelper: false });
    expect(standard.get('n2')).toEqual({ symbol: '♮', isHelper: false });
    expect(standard.get('n3')).toEqual({ symbol: '', isHelper: false });

    const withHints = computeMeasureAccidentals(notes, 'G', 4, true);
    expect(withHints.get('n1')).toEqual({ symbol: '#', isHelper: true });
    expect(withHints.get('n2')).toEqual({ symbol: '♮', isHelper: false });
    expect(withHints.get('n3')).toEqual({ symbol: '#', isHelper: true });
  });
});
