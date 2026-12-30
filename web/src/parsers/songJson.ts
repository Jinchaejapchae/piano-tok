import type { KeySignature, NoteEvent, Song, StageNumber, TimeSignature } from '../types/music';

interface PianoTokBundleFile {
  format: 'pianotok-songs-v1';
  exportedAt: string;
  songs: Song[];
}

const VALID_KEYS: KeySignature[] = ['C', 'G', 'F'];
const VALID_TIMES: TimeSignature[] = ['4/4', '3/4', '2/4'];

export function exportSongsToJson(songs: Song[]): string {
  const payload: PianoTokBundleFile = {
    format: 'pianotok-songs-v1',
    exportedAt: new Date().toISOString(),
    songs,
  };
  return JSON.stringify(payload, null, 2);
}

export function normalizeImportedSong(raw: unknown): Song | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || !s.id.trim() || typeof s.title !== 'string' || !s.title.trim()) {
    return null;
  }
  if (!Array.isArray(s.notes) || s.notes.length === 0) return null;

  const notes: NoteEvent[] = [];
  for (let i = 0; i < s.notes.length; i++) {
    const n = s.notes[i];
    if (!n || typeof n !== 'object') return null;
    const ne = n as Record<string, unknown>;
    if (
      typeof ne.beat !== 'number' ||
      !Number.isFinite(ne.beat) ||
      typeof ne.duration !== 'number' ||
      !Number.isFinite(ne.duration) ||
      ne.duration <= 0 ||
      typeof ne.midi !== 'number' ||
      !Number.isFinite(ne.midi) ||
      ne.midi < 21 ||
      ne.midi > 108 ||
      (ne.hand !== 'R' && ne.hand !== 'L')
    ) {
      return null;
    }
    const finger =
      typeof ne.finger === 'number' && [1, 2, 3, 4, 5].includes(ne.finger)
        ? (ne.finger as 1 | 2 | 3 | 4 | 5)
        : undefined;
    notes.push({
      id: typeof ne.id === 'string' && ne.id.trim() ? ne.id : `${s.id}-n-${i + 1}`,
      beat: ne.beat,
      duration: ne.duration,
      midi: Math.round(ne.midi),
      spelling: typeof ne.spelling === 'string' ? (ne.spelling as NoteEvent['spelling']) : undefined,
      hand: ne.hand,
      finger,
      lyric: typeof ne.lyric === 'string' ? ne.lyric : undefined,
    });
  }

  notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);

  const hasLH = notes.some((n) => n.hand === 'L');
  const minMidi = Math.min(...notes.map((n) => n.midi));
  const maxMidi = Math.max(...notes.map((n) => n.midi));
  const defaultStart = Math.max(36, Math.floor(minMidi / 12) * 12);
  const defaultEnd = Math.min(84, Math.max(defaultStart + 12, Math.ceil(maxMidi / 12) * 12));

  const rawRange = s.keyboardRange as Record<string, unknown> | undefined;
  const startMidi =
    rawRange && typeof rawRange.startMidi === 'number' && Number.isFinite(rawRange.startMidi)
      ? Math.min(defaultStart, Math.round(rawRange.startMidi))
      : defaultStart;
  const endMidi =
    rawRange && typeof rawRange.endMidi === 'number' && Number.isFinite(rawRange.endMidi)
      ? Math.max(defaultEnd, Math.round(rawRange.endMidi))
      : defaultEnd;

  const keySignature: KeySignature = VALID_KEYS.includes(s.keySignature as KeySignature)
    ? (s.keySignature as KeySignature)
    : 'C';
  const timeSignature: TimeSignature = VALID_TIMES.includes(s.timeSignature as TimeSignature)
    ? (s.timeSignature as TimeSignature)
    : '4/4';
  const bpm =
    typeof s.bpm === 'number' && Number.isFinite(s.bpm) ? Math.max(55, Math.min(160, Math.round(s.bpm))) : 96;
  const stage: StageNumber =
    typeof s.stage === 'number' && [1, 2, 3, 4, 5].includes(s.stage)
      ? (s.stage as StageNumber)
      : hasLH
        ? 4
        : 2;

  return {
    id: s.id.trim(),
    title: s.title.trim(),
    subtitle: typeof s.subtitle === 'string' ? s.subtitle : '우리 집 노래',
    stage,
    category: 'custom',
    license: 'user-private',
    composer: typeof s.composer === 'string' ? s.composer : undefined,
    bpm,
    timeSignature,
    keySignature,
    clefMode: s.clefMode === 'grand' || hasLH ? 'grand' : 'treble',
    keyboardRange: { startMidi, endMidi },
    notes,
  };
}

export function importSongsFromJson(raw: string): { ok: true; songs: Song[] } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(raw);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).songs)
        ? ((parsed as Record<string, unknown>).songs as unknown[])
        : [parsed];

    const valid = list.map(normalizeImportedSong).filter((s): s is Song => s !== null);

    if (valid.length === 0) {
      return { ok: false, error: '유효한 피아노톡 노래 데이터가 들어있지 않아요.' };
    }
    return { ok: true, songs: valid };
  } catch {
    return { ok: false, error: 'JSON 파일 형식이 올바르지 않아요.' };
  }
}
