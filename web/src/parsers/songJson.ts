import type { Song } from '../types/music';

interface PianoTokBundleFile {
  format: 'pianotok-songs-v1';
  exportedAt: string;
  songs: Song[];
}

export function exportSongsToJson(songs: Song[]): string {
  const payload: PianoTokBundleFile = {
    format: 'pianotok-songs-v1',
    exportedAt: new Date().toISOString(),
    songs,
  };
  return JSON.stringify(payload, null, 2);
}

function isValidSong(raw: unknown): raw is Song {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || typeof s.title !== 'string') return false;
  if (!Array.isArray(s.notes) || s.notes.length === 0) return false;
  for (const n of s.notes) {
    if (!n || typeof n !== 'object') return false;
    const ne = n as Record<string, unknown>;
    if (
      typeof ne.beat !== 'number' ||
      typeof ne.duration !== 'number' ||
      typeof ne.midi !== 'number' ||
      (ne.hand !== 'R' && ne.hand !== 'L')
    ) {
      return false;
    }
  }
  return true;
}

export function importSongsFromJson(raw: string): { ok: true; songs: Song[] } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(raw);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).songs)
        ? ((parsed as Record<string, unknown>).songs as unknown[])
        : [parsed];

    const valid = list.filter(isValidSong).map((song) => ({
      ...song,
      license: 'user-private' as const,
      category: 'custom' as const,
    }));

    if (valid.length === 0) {
      return { ok: false, error: '유효한 피아노톡 노래 데이터가 들어있지 않아요.' };
    }
    return { ok: true, songs: valid };
  } catch {
    return { ok: false, error: 'JSON 파일 형식이 올바르지 않아요.' };
  }
}
