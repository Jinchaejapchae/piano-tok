import { describe, expect, it } from 'vitest';
import { parseSolfegeToSong } from '../src/parsers/solfegeParser';
import { PianoTokStore } from '../src/storage/store';

describe('PianoTokStore', () => {
  it('tracks best stars, daily stamps, streaks, and custom songs resiliently', () => {
    const backing = new Map<string, string>();
    const storageLike = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => backing.set(k, v),
      removeItem: (k: string) => backing.delete(k),
    };

    const store = new PianoTokStore(storageLike);
    store.recordSongResult('s1-butterfly', 2, 75, '2026-12-28');
    store.recordSongResult('s1-butterfly', 1, 50, '2026-12-29'); // should keep best=2
    const prog = store.getAllProgress()['s1-butterfly'];
    expect(prog.bestStars).toBe(2);
    expect(prog.playCount).toBe(2);

    expect(store.getStamps()).toHaveLength(2);
    expect(store.getStreak('2026-12-29')).toBe(2);

    const parsed = parseSolfegeToSong({ title: '내 노래', rightHand: '도 레 미 파' });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      store.saveCustomSong(parsed.song);
      expect(store.getCustomSongs()).toHaveLength(1);
      store.deleteCustomSong(parsed.song.id);
      expect(store.getCustomSongs()).toHaveLength(0);
    }

    // Corrupted JSON resilience
    backing.set('pianotok:v1:progress', '{corrupted');
    expect(store.getAllProgress()).toEqual({});
  });
});
