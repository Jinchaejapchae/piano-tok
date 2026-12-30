import { describe, expect, it, vi } from 'vitest';
import {
  APP_VERSION,
  compareSemver,
  deleteFileFromGoogleDrive,
  filterAndSearchSongs,
  syncFromGoogleDrive,
  uploadFileToGoogleDrive,
} from '../src/sync/driveSync';
import type { Song } from '../src/types/music';
import type { DriveSyncConfig } from '../src/types/progress';

function buildMinimalMidiBase64(): string {
  // Minimal valid SMF Type 0 with 1 note (C4)
  const track = [
    0x00, 0x90, 60, 90,
    0x83, 0x60, 0x80, 60, 0,
    0x00, 0xff, 0x2f, 0x00,
  ];
  const bytes = [
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, track.length,
    ...track,
  ];
  return Buffer.from(bytes).toString('base64');
}

const config: DriveSyncConfig = {
  endpointUrl: 'https://script.google.com/macros/s/demo/exec',
  secret: 'my-family-pin',
  autoSyncOnStart: true,
};

describe('Google Drive sync, search, upload/delete, and version check', () => {
  it('compares semantic versions accurately', () => {
    expect(compareSemver('2.2.0', '2.1.0')).toBeGreaterThan(0);
    expect(compareSemver('2.1.0', '2.1.0')).toBe(0);
    expect(compareSemver('2.0.9', '2.1.0')).toBeLessThan(0);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('incrementally syncs new/changed MIDI files, removes deleted Drive songs, and preserves local-only songs', async () => {
    const localOnly: Song = {
      id: 'local-1',
      title: '로컬 전용 노래',
      subtitle: '',
      stage: 2,
      category: 'custom',
      license: 'user-private',
      bpm: 100,
      timeSignature: '4/4',
      keySignature: 'C',
      clefMode: 'treble',
      keyboardRange: { startMidi: 60, endMidi: 72 },
      notes: [{ id: 'n1', beat: 0, duration: 1, midi: 60, hand: 'R' }],
    };
    const unchangedDrive: Song = {
      ...localOnly,
      id: 'drive-f1',
      title: '이미 동기화된 곡',
      driveFileId: 'f1',
      driveUpdatedAt: '2026-12-30T01:00:00Z',
    };
    const deletedOnDrive: Song = {
      ...localOnly,
      id: 'drive-old',
      title: '드라이브에서 삭제된 곡',
      driveFileId: 'f-old',
      driveUpdatedAt: '2026-12-29T00:00:00Z',
    };

    const midiB64 = buildMinimalMidiBase64();
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('action=manifest')) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            version: '2.2.0',
            apkUrl: 'https://drive.google.com/file/d/apk/view',
            files: [
              { id: 'f1', name: '이미 동기화된 곡.mid', mimeType: 'audio/midi', updatedAt: '2026-12-30T01:00:00Z', size: 500 },
              { id: 'f2', name: '새로운_피아노곡.mid', mimeType: 'audio/midi', updatedAt: '2026-12-30T08:00:00Z', size: 500 },
            ],
          }),
        } as Response;
      }
      if (url.includes('action=file') && url.includes('id=f2')) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            id: 'f2',
            name: '새로운_피아노곡.mid',
            base64: midiB64,
          }),
        } as Response;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const result = await syncFromGoogleDrive(
      config,
      [localOnly, unchangedDrive, deletedOnDrive],
      fetchMock as unknown as typeof fetch
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.added).toBe(1);
    expect(result.removed).toBe(1);
    expect(result.hasAppUpdate).toBe(true);
    expect(result.latestVersion).toBe('2.2.0');
    // f1 should NOT be re-downloaded because updatedAt matches
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.songs.map((s) => s.id).sort()).toEqual(['drive-f1', 'drive-f2', 'local-1']);
  });

  it('uploads and deletes files via Google Drive Apps Script bridge and handles errors cleanly', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, id: 'new-file-id', name: 'test.mid' }),
    })) as unknown as typeof fetch;

    const up = await uploadFileToGoogleDrive(
      config,
      { name: 'test.mid', base64: buildMinimalMidiBase64(), mimeType: 'audio/midi' },
      fetchMock
    );
    expect(up.ok).toBe(true);

    const del = await deleteFileFromGoogleDrive(config, 'new-file-id', fetchMock);
    expect(del.ok).toBe(true);

    const failFetch = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const failed = await syncFromGoogleDrive(config, [], failFetch);
    expect(failed.ok).toBe(false);
  });

  it('filters and searches custom songs by Korean/English title and source', () => {
    const s1: Song = {
      id: '1',
      title: '쇼팽 녹턴 Op9',
      subtitle: '구글 드라이브',
      stage: 4,
      category: 'custom',
      license: 'user-private',
      bpm: 80,
      timeSignature: '4/4',
      keySignature: 'C',
      clefMode: 'grand',
      keyboardRange: { startMidi: 48, endMidi: 72 },
      notes: [],
      driveFileId: 'd1',
    };
    const s2: Song = { ...s1, id: '2', title: '아기 상어 (집 연습)', driveFileId: undefined };

    expect(filterAndSearchSongs([s1, s2], '녹턴', 'all')).toHaveLength(1);
    expect(filterAndSearchSongs([s1, s2], 'op9', 'drive')).toHaveLength(1);
    expect(filterAndSearchSongs([s1, s2], '', 'local').map((s) => s.id)).toEqual(['2']);
    expect(filterAndSearchSongs([s1, s2], '상어', 'drive')).toHaveLength(0);
  });
});
