import type { KeySignature, NoteEvent, NoteSpelling } from '../types/music';

export type PitchLetter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

export interface PitchDisplay {
  letter: PitchLetter;
  accidental: '#' | 'b' | '';
  octave: number;
  diatonicStep: number; // C4 = 0, D4 = 1, ..., B3 = -1
  koreanName: string;
  colorHex: string;
}

export interface AccidentalMark {
  symbol: '#' | 'b' | '♮' | '';
  isHelper: boolean;
}

const LETTER_INDEX: Record<PitchLetter, number> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
};

const LETTER_KOREAN: Record<PitchLetter, string> = {
  C: '도',
  D: '레',
  E: '미',
  F: '파',
  G: '솔',
  A: '라',
  B: '시',
};

export const SOLFEGE_COLORS: Record<PitchLetter, string> = {
  C: '#FF6B7B',
  D: '#FF9E57',
  E: '#F2C94C',
  F: '#4CC38A',
  G: '#4DA6FF',
  A: '#9B7BFF',
  B: '#E972B9',
};

const SHARP_SPELLINGS: NoteSpelling[] = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
];

const FLAT_SPELLINGS: NoteSpelling[] = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
];

const KEY_SIGNATURE_ACCIDENTALS: Record<KeySignature, Partial<Record<PitchLetter, '#' | 'b'>>> = {
  C: {},
  G: { F: '#' },
  F: { B: 'b' },
};

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlackKeyMidi(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

function parseSpelling(spelling: NoteSpelling): { letter: PitchLetter; accidental: '#' | 'b' | '' } {
  const letter = spelling[0] as PitchLetter;
  const accidental = (spelling.slice(1) as '#' | 'b' | '') || '';
  return { letter, accidental };
}

export function resolvePitchDisplay(
  midi: number,
  keySig: KeySignature,
  explicitSpelling?: NoteSpelling
): PitchDisplay {
  const pc = ((midi % 12) + 12) % 12;
  const defaultSpelling = keySig === 'F' ? FLAT_SPELLINGS[pc] : SHARP_SPELLINGS[pc];
  const { letter, accidental } = parseSpelling(explicitSpelling ?? defaultSpelling);

  const baseOctave = Math.floor(midi / 12) - 1;
  // Adjust octave only if enharmonic crosses C/B boundary (not used in standard 12-pc set, safe guard)
  const octave = baseOctave;
  const diatonicStep = (octave - 4) * 7 + LETTER_INDEX[letter];
  const koreanName = `${LETTER_KOREAN[letter]}${accidental}`;
  const colorHex = SOLFEGE_COLORS[letter];

  return {
    letter,
    accidental,
    octave,
    diatonicStep,
    koreanName,
    colorHex,
  };
}

export function midiToKoreanSolfege(midi: number, spelling?: NoteSpelling): string {
  return resolvePitchDisplay(midi, 'C', spelling).koreanName;
}

export function getKeySignatureDefaults(keySig: KeySignature): Partial<Record<PitchLetter, '#' | 'b'>> {
  return KEY_SIGNATURE_ACCIDENTALS[keySig];
}

export function computeMeasureAccidentals(
  notes: NoteEvent[],
  keySig: KeySignature,
  beatsPerMeasure: number,
  hintsOn: boolean
): Map<string, AccidentalMark> {
  const result = new Map<string, AccidentalMark>();
  const keyDefaults = KEY_SIGNATURE_ACCIDENTALS[keySig];

  const sorted = [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  let currentMeasure = -1;
  let measureState = new Map<string, '#' | 'b' | ''>();

  for (const note of sorted) {
    const measure = Math.floor((note.beat + 1e-6) / beatsPerMeasure);
    if (measure !== currentMeasure) {
      currentMeasure = measure;
      measureState = new Map();
    }

    const display = resolvePitchDisplay(note.midi, keySig, note.spelling);
    const slotKey = `${display.letter}${display.octave}`;
    const keyDefault = keyDefaults[display.letter] ?? '';
    const activeInMeasure = measureState.has(slotKey) ? measureState.get(slotKey)! : keyDefault;

    if (display.accidental === activeInMeasure) {
      if (hintsOn && display.accidental !== '') {
        result.set(note.id, { symbol: display.accidental, isHelper: true });
      } else {
        result.set(note.id, { symbol: '', isHelper: false });
      }
    } else {
      const symbol: '#' | 'b' | '♮' = display.accidental === '' ? '♮' : display.accidental;
      result.set(note.id, { symbol, isHelper: false });
      measureState.set(slotKey, display.accidental);
    }
  }

  return result;
}
