import type {
  Finger,
  Hand,
  KeySignature,
  NoteEvent,
  NoteSpelling,
  Song,
  TimeSignature,
} from '../types/music';

const KOREAN_TO_LETTER: Record<string, { letter: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'; semitone: number }> = {
  도: { letter: 'C', semitone: 0 },
  레: { letter: 'D', semitone: 2 },
  미: { letter: 'E', semitone: 4 },
  파: { letter: 'F', semitone: 5 },
  솔: { letter: 'G', semitone: 7 },
  라: { letter: 'A', semitone: 9 },
  시: { letter: 'B', semitone: 11 },
};

export type SolfegeParseResult =
  | { ok: true; song: Song }
  | { ok: false; error: string; token?: string };

function parseSingleNoteToken(
  raw: string,
  defaultOctave: number
): { midi: number; spelling: NoteSpelling; durationMult: number } | null {
  let token = raw.trim();
  let durationMult = 1;
  if (token.endsWith('.')) {
    durationMult = 0.5;
    token = token.slice(0, -1);
  }
  const m = /^(도|레|미|파|솔|라|시)(#|♯|b|♭)?([2-6])?(#|♯|b|♭)?$/.exec(token);
  if (!m) return null;

  const base = KOREAN_TO_LETTER[m[1]];
  const accRaw = m[2] || m[4] || '';
  const acc: '#' | 'b' | '' = accRaw === '#' || accRaw === '♯' ? '#' : accRaw === 'b' || accRaw === '♭' ? 'b' : '';
  const octave = m[3] ? Number(m[3]) : defaultOctave;

  const midi = (octave + 1) * 12 + base.semitone + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  const spelling = `${base.letter}${acc}` as NoteSpelling;
  return { midi, spelling, durationMult };
}

function estimateFinger(midi: number, hand: Hand): Finger {
  const delta = hand === 'R' ? midi - 60 : 55 - midi;
  if (delta <= 1) return 1;
  if (delta <= 3) return 2;
  if (delta <= 5) return 3;
  if (delta <= 7) return 4;
  return 5;
}

function parseHandLine(
  text: string,
  hand: Hand,
  defaultOctave: number
): { ok: true; notes: NoteEvent[] } | { ok: false; error: string; token?: string } {
  const cleaned = text.replace(/\|/g, ' ').trim();
  if (!cleaned) return { ok: true, notes: [] };

  const tokens = cleaned.match(/\([^)]+\)|\S+/g) ?? [];
  const notes: NoteEvent[] = [];
  let beat = 0;
  let idx = 0;

  for (const tok of tokens) {
    if (tok === '-') {
      if (notes.length > 0) {
        notes[notes.length - 1].duration += 1;
      }
      beat += 1;
      continue;
    }

    if (tok === '쉼' || tok.toLowerCase() === 'r') {
      beat += 1;
      continue;
    }

    if (tok.startsWith('(') && tok.endsWith(')')) {
      const inner = tok.slice(1, -1).trim();
      // Support both "(도레)" and "(도 레)" while rejecting unknown characters
      const subTokens = inner.includes(' ')
        ? inner.split(/\s+/).filter(Boolean)
        : (inner.match(/(?:도|레|미|파|솔|라|시)(?:[#♯b♭]?[2-6]?[#♯b♭]?)/g) ?? []);

      if (subTokens.length === 0 || (!inner.includes(' ') && subTokens.join('') !== inner)) {
        return { ok: false, error: `괄호 안의 계이름 "${tok}"을 이해할 수 없어요.`, token: tok };
      }
      const eachDur = subTokens.length === 2 ? 0.5 : 1 / subTokens.length;
      for (const st of subTokens) {
        const parsed = parseSingleNoteToken(st, defaultOctave);
        if (!parsed) {
          return { ok: false, error: `"${st}"은(는) 알 수 없는 계이름이에요.`, token: st };
        }
        notes.push({
          id: `sol-${hand}-${++idx}`,
          beat,
          duration: eachDur,
          midi: parsed.midi,
          spelling: parsed.spelling,
          hand,
          finger: estimateFinger(parsed.midi, hand),
        });
        beat += eachDur;
      }
      continue;
    }

    const parsed = parseSingleNoteToken(tok, defaultOctave);
    if (!parsed) {
      return {
        ok: false,
        error: `"${tok}"은(는) 올바른 계이름이 아니에요. 도·레·미·파·솔·라·시, #, b, 쉼, - 만 써 주세요.`,
        token: tok,
      };
    }

    notes.push({
      id: `sol-${hand}-${++idx}`,
      beat,
      duration: parsed.durationMult,
      midi: parsed.midi,
      spelling: parsed.spelling,
      hand,
      finger: estimateFinger(parsed.midi, hand),
    });
    beat += parsed.durationMult;
  }

  return { ok: true, notes };
}

export function parseSolfegeToSong(input: {
  title: string;
  rightHand: string;
  leftHand?: string;
  bpm?: number;
  timeSignature?: TimeSignature;
  keySignature?: KeySignature;
}): SolfegeParseResult {
  const rhRes = parseHandLine(input.rightHand, 'R', 4);
  if (!rhRes.ok) return rhRes;

  const lhRes = input.leftHand ? parseHandLine(input.leftHand, 'L', 3) : { ok: true as const, notes: [] };
  if (!lhRes.ok) return lhRes;

  const allNotes = [...rhRes.notes, ...lhRes.notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  if (allNotes.length === 0) {
    return { ok: false, error: '오른손 계이름을 한 음 이상 입력해 주세요.' };
  }

  const hasLH = lhRes.notes.length > 0;
  const minMidi = Math.min(...allNotes.map((n) => n.midi));
  const maxMidi = Math.max(...allNotes.map((n) => n.midi));
  const startMidi = Math.max(36, Math.floor(minMidi / 12) * 12);
  const endMidi = Math.min(84, Math.max(startMidi + 12, Math.ceil(maxMidi / 12) * 12));

  const song: Song = {
    id: `custom-sol-${Date.now()}`,
    title: input.title.trim() || '우리 집 계이름 노래',
    subtitle: '계이름 입력기로 만든 우리 집 노래',
    stage: hasLH ? 4 : 2,
    category: 'custom',
    license: 'user-private',
    bpm: Math.max(55, Math.min(160, input.bpm ?? 96)),
    timeSignature: input.timeSignature ?? '4/4',
    keySignature: input.keySignature ?? 'C',
    clefMode: hasLH ? 'grand' : 'treble',
    keyboardRange: { startMidi, endMidi },
    notes: allNotes,
  };

  return { ok: true, song };
}
