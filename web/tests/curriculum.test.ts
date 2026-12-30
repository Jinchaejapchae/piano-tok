import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_LESSONS } from '../src/data/lessons';
import { BUILTIN_SONGS } from '../src/data/songs';
import { buildPrivateSongsModuleCode } from '../src/data/privatePlugin';

describe('4-stage curriculum & copyright safety', () => {
  it('provides 4 interactive lessons covering stages 1..4 with key-drill steps', () => {
    expect(BUILTIN_LESSONS).toHaveLength(4);
    expect(BUILTIN_LESSONS.map((l) => l.stage)).toEqual([1, 2, 3, 4]);
    const songIds = new Set(BUILTIN_SONGS.map((s) => s.id));
    for (const lesson of BUILTIN_LESSONS) {
      expect(lesson.steps.length).toBeGreaterThanOrEqual(3);
      expect(lesson.steps.length).toBeLessThanOrEqual(4);
      expect(lesson.steps.some((st) => st.kind === 'key-drill')).toBe(true);
      expect(songIds.has(lesson.followUpSongId)).toBe(true);
    }
  });

  it('provides at least 24 copyright-safe built-in songs across all 4 stages', () => {
    expect(BUILTIN_SONGS.length).toBeGreaterThanOrEqual(24);
    const ids = new Set<string>();
    const countsByStage: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    for (const song of BUILTIN_SONGS) {
      expect(ids.has(song.id)).toBe(false);
      ids.add(song.id);
      countsByStage[song.stage] += 1;

      expect(['public-domain', 'original']).toContain(song.license);
      expect(song.notes.length).toBeGreaterThanOrEqual(8);
      expect(song.bpm).toBeGreaterThanOrEqual(55);
      expect(song.bpm).toBeLessThanOrEqual(160);

      let prevBeat = -1;
      for (const note of song.notes) {
        expect(note.midi).toBeGreaterThanOrEqual(song.keyboardRange.startMidi);
        expect(note.midi).toBeLessThanOrEqual(song.keyboardRange.endMidi);
        expect(note.duration).toBeGreaterThan(0);
        expect(note.beat).toBeGreaterThanOrEqual(prevBeat);
        prevBeat = note.beat;
        if (note.finger !== undefined) {
          expect([1, 2, 3, 4, 5]).toContain(note.finger);
        }
      }
    }

    expect(countsByStage[1]).toBeGreaterThanOrEqual(5);
    expect(countsByStage[2]).toBeGreaterThanOrEqual(5);
    expect(countsByStage[3]).toBeGreaterThanOrEqual(5);
    expect(countsByStage[4]).toBeGreaterThanOrEqual(5);
    expect(countsByStage[5]).toBeGreaterThanOrEqual(8);
  });

  it('uses grand staff + both hands for stage 4 and accurate enharmonic spellings', () => {
    const stage4 = BUILTIN_SONGS.filter((s) => s.stage === 4);
    for (const song of stage4) {
      expect(song.clefMode).toBe('grand');
      expect(song.notes.some((n) => n.hand === 'R')).toBe(true);
      expect(song.notes.some((n) => n.hand === 'L')).toBe(true);
    }

    const furElise = BUILTIN_SONGS.find((s) => s.id === 'fur-elise');
    expect(furElise).toBeDefined();
    expect(furElise!.notes.some((n) => n.spelling === 'D#')).toBe(true);
    expect(furElise!.notes.some((n) => n.spelling === 'G#')).toBe(true);

    const minuet = BUILTIN_SONGS.find((s) => s.id === 'bach-minuet-g');
    expect(minuet).toBeDefined();
    expect(minuet!.keySignature).toBe('G');
  });

  it('isolates private-songs/ when PIANOTOK_INCLUDE_PRIVATE is unset', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pianotok-priv-'));
    try {
      fs.writeFileSync(
        path.join(tmpDir, 'secret-song.json'),
        JSON.stringify({ id: 'secret-1', title: 'Secret' }),
        'utf8'
      );
      const publicBundle = buildPrivateSongsModuleCode(tmpDir, false);
      expect(publicBundle).toBe('export default [];');

      const privateBundle = buildPrivateSongsModuleCode(tmpDir, true);
      expect(privateBundle).toContain('secret-1');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
