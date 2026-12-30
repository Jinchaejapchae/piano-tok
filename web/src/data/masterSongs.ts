import type { Finger, Hand, NoteEvent, NoteSpelling, Song } from '../types/music';

type TokenSpec =
  | [string, number, Finger?, string?]
  | { notes: Array<[string, Finger?]>; dur: number };

const NOTE_BASE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function parsePitchToken(token: string): { midi: number; spelling: NoteSpelling } {
  const m = /^([A-G])(#|b)?(\d)$/.exec(token);
  if (!m) throw new Error(`Invalid pitch token: ${token}`);
  const letter = m[1];
  const acc = m[2] ?? '';
  const octave = Number(m[3]);
  const semitone = NOTE_BASE[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  const midi = (octave + 1) * 12 + semitone;
  const spelling = (acc ? `${letter}${acc}` : letter) as NoteSpelling;
  return { midi, spelling };
}

function buildHandNotes(prefix: string, hand: Hand, tokens: TokenSpec[]): NoteEvent[] {
  const out: NoteEvent[] = [];
  let beat = 0;
  let idx = 0;
  for (const t of tokens) {
    if (Array.isArray(t)) {
      const [pitch, dur, finger, lyric] = t;
      if (pitch !== 'R') {
        const { midi, spelling } = parsePitchToken(pitch);
        out.push({
          id: `${prefix}-${hand}-${++idx}`,
          beat,
          duration: dur,
          midi,
          spelling,
          hand,
          finger,
          lyric,
        });
      }
      beat += dur;
    } else {
      for (const [pitch, finger] of t.notes) {
        const { midi, spelling } = parsePitchToken(pitch);
        out.push({
          id: `${prefix}-${hand}-${++idx}`,
          beat,
          duration: t.dur,
          midi,
          spelling,
          hand,
          finger,
        });
      }
      beat += t.dur;
    }
  }
  return out;
}

function mergeHands(rh: NoteEvent[], lh: NoteEvent[]): NoteEvent[] {
  return [...rh, ...lh].sort((a, b) => a.beat - b.beat || (a.hand === 'L' ? -1 : 1) || a.midi - b.midi);
}

export const STAGE5_MASTER_SONGS: Song[] = [
  // 1. 고양이 춤 (Der Flohwalzer) - 검은 건반 위를 톡톡 뛰는 초인기 양손 곡!
  {
    id: 's5-flea-waltz',
    title: '고양이 춤 (검은 건반 스피드)',
    subtitle: '양손으로 검은 건반을 톡톡 튀며 달리는 인기 챌린지 곡',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: '전래 피아노 소품 (Der Flohwalzer)',
    bpm: 128,
    timeSignature: '2/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 48, endMidi: 85 },
    notes: mergeHands(
      buildHandNotes('s5-flea', 'R', [
        // Intro & Theme A (x2)
        ['D#5', 0.5, 3], ['C#5', 0.5, 2],
        ['R', 0.5], { notes: [['F#5', 4], ['A#5', 5]], dur: 0.5 }, ['R', 0.5], { notes: [['F#5', 4], ['A#5', 5]], dur: 0.5 },
        ['D#5', 0.5, 3], ['C#5', 0.5, 2],
        ['R', 0.5], { notes: [['F#5', 4], ['A#5', 5]], dur: 0.5 }, ['R', 0.5], { notes: [['F#5', 4], ['A#5', 5]], dur: 0.5 },
        ['D#5', 0.5, 3], ['C#5', 0.5, 2],
        ['R', 0.5], { notes: [['F5', 3], ['B5', 5]], dur: 0.5 }, ['R', 0.5], { notes: [['F5', 3], ['B5', 5]], dur: 0.5 },
        ['D#5', 0.5, 2], ['C#5', 0.5, 1],
        ['R', 0.5], { notes: [['F5', 3], ['B5', 5]], dur: 0.5 }, ['R', 0.5], { notes: [['F5', 3], ['B5', 5]], dur: 0.5 },
        // Fast chromatic sparkle phrase
        ['F#5', 0.5, 2], ['G#5', 0.5, 3], ['A#5', 0.5, 4], ['B5', 0.5, 5],
        ['A#5', 0.5, 4], ['G#5', 0.5, 3], ['F#5', 0.5, 2], ['D#5', 0.5, 1],
        ['C#5', 0.5, 2], ['D#5', 0.5, 3], ['F5', 0.5, 4], ['F#5', 1.5, 5],
        // Repeat burst
        ['D#5', 0.5, 3], ['C#5', 0.5, 2],
        ['R', 0.5], { notes: [['F#5', 4], ['A#5', 5]], dur: 0.5 }, ['R', 0.5], { notes: [['F#5', 4], ['A#5', 5]], dur: 0.5 },
        ['D#5', 0.5, 3], ['C#5', 0.5, 2],
        { notes: [['F#5', 2], ['A#5', 4], ['C#6', 5]], dur: 2 },
      ]),
      buildHandNotes('s5-flea', 'L', [
        ['R', 1],
        ['F#3', 0.5, 5], ['R', 0.5], ['C#4', 0.5, 2], ['R', 0.5],
        ['R', 1],
        ['F#3', 0.5, 5], ['R', 0.5], ['C#4', 0.5, 2], ['R', 0.5],
        ['R', 1],
        ['C#3', 0.5, 5], ['R', 0.5], ['G#3', 0.5, 2], ['R', 0.5],
        ['R', 1],
        ['C#3', 0.5, 5], ['R', 0.5], ['G#3', 0.5, 2], ['R', 0.5],
        ['F#3', 1, 5], ['C#4', 1, 1],
        ['G#3', 1, 4], ['C#4', 1, 1],
        ['C#3', 1, 5], ['F#3', 2, 2],
        ['R', 1],
        ['F#3', 0.5, 5], ['R', 0.5], ['C#4', 0.5, 2], ['R', 0.5],
        ['R', 1],
        { notes: [['F#3', 5], ['C#4', 1]], dur: 2 },
      ])
    ),
  },

  // 2. 모차르트 터키 행진곡 (Rondo Alla Turca) - 빠른 16분음표 질주 + 왼손 점프 반주!
  {
    id: 's5-turkish-march',
    title: '터키 행진곡 (모차르트)',
    subtitle: '빠른 16분음표 멜로디와 신나는 왼손 쿵짝 반주!',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: 'W. A. Mozart (1783)',
    bpm: 122,
    timeSignature: '2/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 45, endMidi: 84 },
    notes: mergeHands(
      buildHandNotes('s5-turk', 'R', [
        // Pickup + A minor theme
        ['B4', 0.25, 4], ['A4', 0.25, 3], ['G#4', 0.25, 2], ['A4', 0.25, 3],
        ['C5', 1, 5], ['R', 0.25], ['D5', 0.25, 4], ['C5', 0.25, 3], ['B4', 0.25, 2], ['C5', 0.25, 3],
        ['E5', 1, 5], ['R', 0.25], ['F5', 0.25, 4], ['E5', 0.25, 3], ['D#5', 0.25, 2], ['E5', 0.25, 3],
        ['B5', 0.25, 5], ['A5', 0.25, 4], ['G#5', 0.25, 3], ['A5', 0.25, 4],
        ['B5', 0.25, 5], ['A5', 0.25, 4], ['G#5', 0.25, 3], ['A5', 0.25, 4],
        ['C6', 1, 5], ['A5', 0.5, 3], ['C6', 0.5, 5],
        // Descending sparkling runs
        ['B5', 0.5, 4], ['A5', 0.5, 3], ['G5', 0.5, 2], ['A5', 0.5, 3],
        ['B5', 0.5, 4], ['A5', 0.5, 3], ['G5', 0.5, 2], ['A5', 0.5, 3],
        ['B5', 0.5, 4], ['A5', 0.5, 3], ['G5', 0.5, 2], ['F#5', 0.5, 2],
        ['E5', 1.5, 1],
        // Repeat motif louder with chords
        ['B4', 0.25, 4], ['A4', 0.25, 3], ['G#4', 0.25, 2], ['A4', 0.25, 3],
        ['C5', 0.5, 5], ['E5', 0.5, 5], ['D5', 0.25, 4], ['C5', 0.25, 3], ['B4', 0.25, 2], ['C5', 0.25, 3],
        ['E5', 0.5, 4], ['A5', 0.5, 5], ['G#5', 0.25, 4], ['A5', 0.25, 5], ['B5', 0.25, 5], ['G#5', 0.25, 4],
        { notes: [['A4', 1], ['C5', 3], ['A5', 5]], dur: 2 },
      ]),
      buildHandNotes('s5-turk', 'L', [
        ['R', 1],
        ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, { notes: [['E3', 2], ['A3', 1]], dur: 0.5 },
        ['R', 0.25], ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, { notes: [['E3', 2], ['A3', 1]], dur: 0.5 },
        ['R', 0.25], ['A2', 0.5, 5], { notes: [['C3', 4], ['E3', 2]], dur: 0.5 }, ['A2', 0.5, 5], { notes: [['C3', 4], ['E3', 2]], dur: 0.5 },
        ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 },
        ['E3', 0.5, 5], { notes: [['G3', 3], ['B3', 1]], dur: 0.5 }, ['E3', 0.5, 5], { notes: [['G3', 3], ['B3', 1]], dur: 0.5 },
        ['E3', 0.5, 5], { notes: [['G3', 3], ['B3', 1]], dur: 0.5 }, ['E3', 0.5, 5], { notes: [['G3', 3], ['B3', 1]], dur: 0.5 },
        ['E3', 0.5, 5], ['B3', 0.5, 1], ['B2', 0.5, 5], ['B3', 0.5, 1],
        ['E3', 1.5, 3],
        ['R', 1],
        ['A2', 0.5, 5], ['E3', 0.5, 2], ['A3', 0.5, 1], ['E3', 0.5, 2],
        ['A2', 0.5, 5], ['E3', 0.5, 2], ['E3', 0.5, 3], ['G#3', 0.5, 1],
        { notes: [['A2', 5], ['E3', 2], ['A3', 1]], dur: 2 },
      ])
    ),
  },

  // 3. 파헬벨 캐논 변주곡 - 4분 -> 8분 -> 16분음표 폭포수 대질주!
  {
    id: 's5-canon-virtuoso',
    title: '캐논 변주곡 · 화려한 풀버전',
    subtitle: '잔잔한 시작에서 16분음표 폭포수까지 터지는 명곡 변주',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: 'J. Pachelbel',
    bpm: 92,
    timeSignature: '4/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 48, endMidi: 86 },
    notes: mergeHands(
      buildHandNotes('s5-canv', 'R', [
        // Var 1: flowing 8th notes
        ['E5', 0.5, 5], ['C5', 0.5, 3], ['D5', 0.5, 4], ['E5', 0.5, 5],
        ['D5', 0.5, 4], ['B4', 0.5, 2], ['C5', 0.5, 3], ['D5', 0.5, 4],
        ['C5', 0.5, 3], ['A4', 0.5, 1], ['B4', 0.5, 2], ['C5', 0.5, 3],
        ['B4', 0.5, 2], ['G4', 0.5, 1], ['A4', 0.5, 2], ['B4', 0.5, 3],
        ['A4', 0.5, 2], ['F4', 0.5, 1], ['G4', 0.5, 2], ['A4', 0.5, 3],
        ['G4', 0.5, 2], ['E4', 0.5, 1], ['F4', 0.5, 2], ['G4', 0.5, 3],
        ['A4', 0.5, 3], ['C5', 0.5, 5], ['B4', 0.5, 4], ['A4', 0.5, 3],
        ['B4', 0.5, 4], ['D5', 0.5, 5], ['C5', 0.5, 4], ['B4', 0.5, 3],
        // Var 2: dazzling 16th-note waterfall run!
        ['C5', 0.25, 1], ['E5', 0.25, 2], ['G5', 0.25, 4], ['E5', 0.25, 2], ['D5', 0.25, 1], ['G5', 0.25, 3], ['B5', 0.25, 5], ['G5', 0.25, 3],
        ['E5', 0.25, 1], ['A5', 0.25, 3], ['C6', 0.25, 5], ['A5', 0.25, 3], ['B4', 0.25, 1], ['E5', 0.25, 2], ['G5', 0.25, 4], ['E5', 0.25, 2],
        ['C5', 0.25, 1], ['F5', 0.25, 3], ['A5', 0.25, 5], ['F5', 0.25, 3], ['C5', 0.25, 1], ['E5', 0.25, 2], ['G5', 0.25, 4], ['E5', 0.25, 2],
        ['F5', 0.25, 2], ['A5', 0.25, 4], ['C6', 0.25, 5], ['A5', 0.25, 4], ['G5', 0.25, 3], ['B5', 0.25, 5], ['D6', 0.25, 5], ['B5', 0.25, 4],
        // Grand Finale Chord
        { notes: [['C5', 1], ['E5', 2], ['G5', 4], ['C6', 5]], dur: 4 },
      ]),
      buildHandNotes('s5-canv', 'L', [
        // Arpeggiated bass for Var 1
        ['C3', 0.5, 5], ['G3', 0.5, 2], ['C4', 0.5, 1], ['G3', 0.5, 2],
        ['G3', 0.5, 3], ['D4', 0.5, 1], ['B3', 0.5, 2], ['G3', 0.5, 3],
        ['A3', 0.5, 3], ['E4', 0.5, 1], ['C4', 0.5, 2], ['A3', 0.5, 3],
        ['E3', 0.5, 5], ['B3', 0.5, 2], ['E4', 0.5, 1], ['B3', 0.5, 2],
        ['F3', 0.5, 5], ['C4', 0.5, 2], ['F4', 0.5, 1], ['C4', 0.5, 2],
        ['C3', 0.5, 5], ['G3', 0.5, 2], ['C4', 0.5, 1], ['G3', 0.5, 2],
        ['F3', 0.5, 5], ['C4', 0.5, 2], ['A3', 0.5, 3], ['F3', 0.5, 5],
        ['G3', 0.5, 4], ['D4', 0.5, 1], ['B3', 0.5, 2], ['G3', 0.5, 4],
        // Driving 8th bass for Var 2
        ['C3', 0.5, 5], ['G3', 0.5, 1], ['G3', 0.5, 3], ['D4', 0.5, 1],
        ['A3', 0.5, 3], ['E4', 0.5, 1], ['E3', 0.5, 5], ['B3', 0.5, 1],
        ['F3', 0.5, 5], ['C4', 0.5, 1], ['C3', 0.5, 5], ['G3', 0.5, 1],
        ['F3', 0.5, 5], ['C4', 0.5, 1], ['G3', 0.5, 4], ['D4', 0.5, 1],
        { notes: [['C3', 5], ['G3', 2], ['C4', 1]], dur: 4 },
      ])
    ),
  },

  // 4. 왕벌의 비행 - 초고속 반음계 폭포수!
  {
    id: 's5-bumblebee',
    title: '왕벌의 비행 (스피드 챌린지)',
    subtitle: '붕붕 날아다니는 초고속 반음계 음표 폭포수!',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: 'N. Rimsky-Korsakov (1900)',
    bpm: 128,
    timeSignature: '2/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 48, endMidi: 81 },
    notes: mergeHands(
      buildHandNotes('s5-bee', 'R', [
        // Iconic descending & swirling chromatic buzz
        ['E5', 0.25, 4], ['D#5', 0.25, 3], ['D5', 0.25, 2], ['C#5', 0.25, 3],
        ['C5', 0.25, 2], ['B4', 0.25, 1], ['A#4', 0.25, 2], ['B4', 0.25, 1],
        ['E5', 0.25, 4], ['D#5', 0.25, 3], ['D5', 0.25, 2], ['C#5', 0.25, 3],
        ['C5', 0.25, 2], ['B4', 0.25, 1], ['A#4', 0.25, 2], ['A4', 0.25, 1],
        // Climbing swarm!
        ['A4', 0.25, 1], ['A#4', 0.25, 2], ['B4', 0.25, 1], ['C5', 0.25, 2],
        ['C#5', 0.25, 3], ['D5', 0.25, 1], ['D#5', 0.25, 2], ['E5', 0.25, 3],
        ['F5', 0.25, 1], ['F#5', 0.25, 2], ['G5', 0.25, 3], ['G#5', 0.25, 4],
        ['A5', 0.25, 5], ['G#5', 0.25, 4], ['G5', 0.25, 3], ['F#5', 0.25, 2],
        // Swooping back down
        ['F5', 0.25, 4], ['E5', 0.25, 3], ['D#5', 0.25, 2], ['D5', 0.25, 1],
        ['C#5', 0.25, 3], ['C5', 0.25, 2], ['B4', 0.25, 1], ['A#4', 0.25, 2],
        ['A4', 0.5, 1], ['E5', 0.5, 4], ['A5', 1, 5],
      ]),
      buildHandNotes('s5-bee', 'L', [
        ['A3', 0.5, 5], ['E4', 0.5, 1], ['A3', 0.5, 5], ['E4', 0.5, 1],
        ['A3', 0.5, 5], ['E4', 0.5, 1], ['A3', 0.5, 5], ['E4', 0.5, 1],
        ['A3', 0.5, 5], ['C4', 0.5, 3], ['D4', 0.5, 2], ['E4', 0.5, 1],
        ['F3', 0.5, 5], ['D4', 0.5, 1], ['E3', 0.5, 5], ['G#3', 0.5, 2],
        ['A3', 0.5, 5], ['E4', 0.5, 1], ['G3', 0.5, 4], ['E4', 0.5, 1],
        { notes: [['A3', 5], ['E4', 1]], dur: 2 },
      ])
    ),
  },

  // 5. 엘리제를 위하여 확장 마스터 버전 (A + 밝은 F장조 B섹션 + A)
  {
    id: 's5-fur-elise-full',
    title: '엘리제를 위하여 (확장 풀버전)',
    subtitle: '유명한 주제에 이어 신나는 F장조 중간부까지 완주!',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: 'L. v. Beethoven (1810)',
    bpm: 98,
    timeSignature: '3/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 40, endMidi: 81 },
    notes: mergeHands(
      buildHandNotes('s5-elif', 'R', [
        // Theme A
        ['E5', 0.5, 5], ['D#5', 0.5, 4], ['E5', 0.5, 5], ['D#5', 0.5, 4], ['E5', 0.5, 5], ['B4', 0.5, 2],
        ['D5', 0.5, 4], ['C5', 0.5, 3], ['A4', 1, 1], ['C4', 0.5, 1], ['E4', 0.5, 2],
        ['A4', 0.5, 4], ['B4', 1, 5], ['E4', 0.5, 1], ['G#4', 0.5, 2], ['B4', 0.5, 4],
        ['C5', 1, 5], ['E4', 0.5, 1], ['E5', 0.5, 5], ['D#5', 0.5, 4], ['E5', 0.5, 5],
        ['D#5', 0.5, 4], ['E5', 0.5, 5], ['B4', 0.5, 2], ['D5', 0.5, 4], ['C5', 0.5, 3], ['A4', 1, 1],
        // Bright C/F major middle section!
        ['B4', 0.5, 2], ['C5', 0.5, 3], ['D5', 0.5, 4],
        ['E5', 1.5, 5], ['G4', 0.5, 1], ['F5', 0.5, 5], ['E5', 0.5, 4],
        ['D5', 1.5, 3], ['F4', 0.5, 1], ['E5', 0.5, 5], ['D5', 0.5, 4],
        ['C5', 1.5, 3], ['E4', 0.5, 1], ['D5', 0.5, 4], ['C5', 0.5, 3],
        ['B4', 1, 2], ['E5', 0.5, 5], ['D#5', 0.5, 4], ['E5', 0.5, 5], ['D#5', 0.5, 4],
        ['E5', 0.5, 5], ['B4', 0.5, 2], ['D5', 0.5, 4], ['C5', 0.5, 3], ['A4', 2, 1],
      ]),
      buildHandNotes('s5-elif', 'L', [
        ['R', 3],
        ['A2', 0.5, 5], ['E3', 0.5, 2], ['A3', 1, 1], ['R', 1],
        ['E2', 0.5, 5], ['E3', 0.5, 2], ['G#3', 1, 1], ['R', 1],
        ['A2', 0.5, 5], ['E3', 0.5, 2], ['A3', 1.5, 1],
        ['R', 1.5], ['A2', 0.5, 5], ['E3', 0.5, 2], ['A3', 1, 1],
        ['R', 1.5],
        ['C3', 0.5, 5], ['G3', 0.5, 2], ['C4', 1, 1], ['R', 1],
        ['G3', 0.5, 4], ['B3', 0.5, 2], ['D4', 1, 1], ['R', 1],
        ['A2', 0.5, 5], ['E3', 0.5, 2], ['A3', 1, 1], ['R', 1],
        ['E3', 1, 4], ['R', 2],
        ['A2', 0.5, 5], ['E3', 0.5, 2], { notes: [['A3', 2], ['C4', 1]], dur: 3 },
      ])
    ),
  },

  // 6. 베토벤 월광 소나타 1악장 (아르페지오 물결)
  {
    id: 's5-moonlight',
    title: '월광 소나타 1악장 (아르페지오)',
    subtitle: '밤하늘 달빛처럼 흐르는 아름다운 왼손 옥타브와 물결 화음',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: 'L. v. Beethoven (1801)',
    bpm: 72,
    timeSignature: '4/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 44, endMidi: 81 },
    notes: mergeHands(
      buildHandNotes('s5-moon', 'R', [
        // Measure 1: C# minor arpeggio wave
        ['G#4', 0.5, 1], ['C#5', 0.5, 2], ['E5', 0.5, 4], ['G#4', 0.5, 1], ['C#5', 0.5, 2], ['E5', 0.5, 4], ['G#4', 0.5, 1], ['C#5', 0.5, 2],
        // Measure 2: B bass passing
        ['G#4', 0.5, 1], ['C#5', 0.5, 2], ['E5', 0.5, 4], ['G#4', 0.5, 1], ['C#5', 0.5, 2], ['E5', 0.5, 4], ['G#4', 0.5, 1], ['C#5', 0.5, 2],
        // Measure 3: A major -> D major (Neapolitan color)
        ['A4', 0.5, 1], ['C#5', 0.5, 2], ['E5', 0.5, 4], ['A4', 0.5, 1], ['A4', 0.5, 1], ['D5', 0.5, 3], ['F#5', 0.5, 5], ['A4', 0.5, 1],
        // Measure 4: G#7 tension -> C#m resolution with melody!
        ['G#4', 0.5, 1], ['C5', 0.5, 2], ['F#5', 0.5, 5], ['G#4', 0.5, 1], ['G#4', 0.5, 1], ['C#5', 0.5, 2], ['E5', 0.5, 4], ['G#4', 0.5, 1],
        // Measure 5: Iconic G#5 dotted melody floating on top
        { notes: [['G#4', 1], ['G#5', 5]], dur: 1.5 }, ['C#5', 0.5, 2], ['G#5', 0.5, 5], ['E5', 0.5, 3], { notes: [['G#4', 1], ['G#5', 5]], dur: 1 },
        { notes: [['A4', 1], ['A5', 5]], dur: 2 }, { notes: [['G#4', 1], ['G#5', 5]], dur: 2 },
      ]),
      buildHandNotes('s5-moon', 'L', [
        { notes: [['C#3', 5], ['C#4', 1]], dur: 4 },
        { notes: [['B2', 5], ['B3', 1]], dur: 4 },
        { notes: [['A2', 5], ['A3', 1]], dur: 2 }, { notes: [['F#3', 5], ['A3', 2]], dur: 2 },
        { notes: [['G#2', 5], ['G#3', 1]], dur: 2 }, { notes: [['C#3', 5], ['G#3', 1]], dur: 2 },
        { notes: [['C#3', 5], ['C#4', 1]], dur: 4 },
        { notes: [['F#3', 5], ['C#4', 1]], dur: 2 }, { notes: [['C#3', 5], ['G#3', 1]], dur: 2 },
      ])
    ),
  },

  // 7. 브람스 헝가리 무곡 5번
  {
    id: 's5-hungarian-dance',
    title: '헝가리 무곡 5번 (브람스)',
    subtitle: '드라마틱한 강약과 신나는 집시 리듬의 명곡!',
    stage: 5,
    category: 'classic',
    license: 'public-domain',
    composer: 'J. Brahms (1869)',
    bpm: 116,
    timeSignature: '2/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 45, endMidi: 81 },
    notes: mergeHands(
      buildHandNotes('s5-hung', 'R', [
        ['A4', 1.5, 1], ['C5', 0.5, 3],
        ['E5', 1.5, 5], ['C5', 0.5, 3],
        ['B4', 0.5, 2], ['C5', 0.5, 3], ['D5', 0.5, 4], ['B4', 0.5, 2],
        ['C5', 1, 3], ['A4', 1, 1],
        // Fast fiery 16th dance phrase!
        ['E5', 0.25, 3], ['F5', 0.25, 4], ['E5', 0.25, 3], ['D#5', 0.25, 2], ['E5', 0.5, 3], ['A5', 0.5, 5],
        ['G5', 0.25, 4], ['F5', 0.25, 3], ['E5', 0.25, 2], ['D5', 0.25, 1], ['C5', 0.5, 2], ['E5', 0.5, 4],
        ['D5', 0.25, 3], ['E5', 0.25, 4], ['D5', 0.25, 3], ['C5', 0.25, 2], ['B4', 0.5, 1], ['E5', 0.5, 4],
        { notes: [['A4', 1], ['C5', 3], ['A5', 5]], dur: 2 },
      ]),
      buildHandNotes('s5-hung', 'L', [
        ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, ['E3', 0.5, 3], { notes: [['A3', 2], ['C4', 1]], dur: 0.5 },
        ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, ['E3', 0.5, 3], { notes: [['A3', 2], ['C4', 1]], dur: 0.5 },
        ['E3', 0.5, 5], { notes: [['G#3', 3], ['B3', 1]], dur: 0.5 }, ['E3', 0.5, 5], { notes: [['G#3', 3], ['B3', 1]], dur: 0.5 },
        ['A2', 0.5, 5], ['E3', 0.5, 2], ['A3', 1, 1],
        ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 }, ['A2', 0.5, 5], { notes: [['E3', 2], ['A3', 1]], dur: 0.5 },
        ['D3', 0.5, 5], { notes: [['F3', 3], ['A3', 1]], dur: 0.5 }, ['C3', 0.5, 5], { notes: [['E3', 3], ['G3', 1]], dur: 0.5 },
        ['E3', 0.5, 5], { notes: [['G#3', 3], ['B3', 1]], dur: 0.5 }, ['E3', 0.5, 5], { notes: [['G#3', 3], ['B3', 1]], dur: 0.5 },
        { notes: [['A2', 5], ['E3', 2], ['A3', 1]], dur: 2 },
      ])
    ),
  },

  // 8. 네온 K-POP 댄스 피아노 (오리지널 마스터)
  {
    id: 's5-neon-kpop-master',
    title: '네온 K-POP 댄스 피아노 (마스터)',
    subtitle: '아이돌 댄스곡 느낌! 빠른 싱코페이션과 왼손 옥타브 펌핑',
    stage: 5,
    category: 'pop-practice',
    license: 'original',
    composer: '피아노톡 오리지널',
    bpm: 124,
    timeSignature: '4/4',
    keySignature: 'C',
    clefMode: 'grand',
    keyboardRange: { startMidi: 48, endMidi: 86 },
    notes: mergeHands(
      buildHandNotes('s5-kpop', 'R', [
        // Hook A (C - G - Am - F with energetic 16th syncopation)
        ['E5', 0.5, 3], ['G5', 0.5, 4], ['C6', 0.5, 5], ['B5', 0.25, 4], ['G5', 0.75, 2], ['E5', 0.5, 1], ['G5', 0.5, 3], ['A5', 0.5, 4],
        ['G5', 0.5, 3], ['D5', 0.5, 1], ['B5', 0.5, 5], ['A5', 0.25, 4], ['G5', 0.75, 3], ['D5', 0.5, 1], ['G5', 0.5, 3], ['B5', 0.5, 5],
        ['C6', 0.5, 5], ['A5', 0.5, 3], ['E5', 0.5, 1], ['A5', 0.5, 3], ['B5', 0.5, 4], ['C6', 0.5, 5], ['B5', 0.5, 4], ['A5', 0.5, 3],
        ['F5', 0.5, 1], ['A5', 0.5, 3], ['C6', 0.5, 5], ['A5', 0.5, 3], ['G5', 0.5, 2], ['B5', 0.5, 4], ['D6', 1, 5],
        // Climax Drop chords!
        { notes: [['E5', 1], ['G5', 3], ['C6', 5]], dur: 0.75 }, { notes: [['E5', 1], ['G5', 3], ['C6', 5]], dur: 0.75 }, ['B5', 0.5, 4],
        ['A5', 0.5, 3], ['G5', 0.5, 2], ['E5', 0.5, 1], ['G5', 0.5, 3],
        { notes: [['F5', 1], ['A5', 3], ['C6', 5]], dur: 0.75 }, { notes: [['G5', 1], ['B5', 3], ['D6', 5]], dur: 0.75 },
        ['C6', 0.5, 5], ['B5', 0.5, 4], { notes: [['E5', 1], ['G5', 2], ['C6', 5]], dur: 1.5 },
      ]),
      buildHandNotes('s5-kpop', 'L', [
        ['C3', 0.5, 5], ['C4', 0.5, 1], ['C3', 0.5, 5], ['C4', 0.5, 1], ['C3', 0.5, 5], ['G3', 0.5, 2], ['C4', 0.5, 1], ['G3', 0.5, 2],
        ['G3', 0.5, 4], ['D4', 0.5, 1], ['G3', 0.5, 4], ['D4', 0.5, 1], ['G3', 0.5, 4], ['B3', 0.5, 2], ['D4', 0.5, 1], ['B3', 0.5, 2],
        ['A3', 0.5, 4], ['E4', 0.5, 1], ['A3', 0.5, 4], ['E4', 0.5, 1], ['A3', 0.5, 4], ['C4', 0.5, 2], ['E4', 0.5, 1], ['C4', 0.5, 2],
        ['F3', 0.5, 5], ['C4', 0.5, 1], ['F3', 0.5, 5], ['C4', 0.5, 1], ['G3', 0.5, 4], ['D4', 0.5, 1], ['G3', 0.5, 4], ['D4', 0.5, 1],
        { notes: [['C3', 5], ['G3', 2], ['C4', 1]], dur: 1.5 }, ['C3', 0.5, 5], { notes: [['G3', 4], ['D4', 1]], dur: 2 },
        { notes: [['F3', 5], ['C4', 1]], dur: 0.75 }, { notes: [['G3', 4], ['D4', 1]], dur: 0.75 }, { notes: [['C3', 5], ['G3', 2], ['C4', 1]], dur: 2.5 },
      ])
    ),
  },
];
