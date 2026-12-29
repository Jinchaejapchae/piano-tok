import { describe, expect, it } from 'vitest';
import { inspectMidi, parseMidiToSong } from '../src/parsers/midiParser';
import { parseSolfegeToSong } from '../src/parsers/solfegeParser';
import { exportSongsToJson, importSongsFromJson } from '../src/parsers/songJson';

function buildTestSmf(tracks: number[][], format = 0, ticksPerBeat = 480): ArrayBuffer {
  const bytes: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const pushU32 = (n: number) => {
    bytes.push((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
  };
  const pushU16 = (n: number) => {
    bytes.push((n >>> 8) & 0xff, n & 0xff);
  };

  pushStr('MThd');
  pushU32(6);
  pushU16(format);
  pushU16(tracks.length);
  pushU16(ticksPerBeat);

  for (const trk of tracks) {
    pushStr('MTrk');
    pushU32(trk.length);
    bytes.push(...trk);
  }
  return new Uint8Array(bytes).buffer;
}

function vlq(n: number): number[] {
  const parts = [n & 0x7f];
  let v = n >>> 7;
  while (v > 0) {
    parts.unshift((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return parts;
}

describe('MIDI, Korean solfege, and JSON parsers', () => {
  it('parses SMF Type 0 MIDI with tempo, chord, and RH/LH split', () => {
    const track = [
      // Set tempo 120 BPM (500000 us = 0x07A120)
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      // Beat 0: LH C3 (48) + RH C4 (60) + E4 (64)
      0x00, 0x90, 48, 90,
      0x00, 0x90, 60, 90,
      0x00, 0x90, 64, 90,
      // Off at beat 1 (480 ticks)
      ...vlq(480), 0x80, 48, 0,
      0x00, 0x80, 60, 0,
      0x00, 0x80, 64, 0,
      // Beat 1: RH G4 (67) for 1 beat
      0x00, 0x90, 67, 90,
      ...vlq(480), 0x80, 67, 0,
      // End of track
      0x00, 0xff, 0x2f, 0x00,
    ];
    const buf = buildTestSmf([track], 0, 480);
    const info = inspectMidi(buf);
    expect(info.ok).toBe(true);
    if (!info.ok) return;
    expect(info.bpm).toBe(120);
    expect(info.tracks[0].noteCount).toBe(4);

    const parsed = parseMidiToSong(buf, { title: '우리 집 테스트곡', splitMidi: 60 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.song.license).toBe('user-private');
    expect(parsed.song.clefMode).toBe('grand');
    expect(parsed.song.notes.filter((n) => n.hand === 'L')).toHaveLength(1);
    expect(parsed.song.notes.filter((n) => n.hand === 'R')).toHaveLength(3);
  });

  it('returns structured Korean errors on malformed MIDI without throwing', () => {
    expect(parseMidiToSong(new ArrayBuffer(0), { title: '빈 파일' }).ok).toBe(false);
    const badHeader = new TextEncoder().encode('NOTM1234567890').buffer;
    const res = parseMidiToSong(badHeader, { title: '잘못된 파일' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.length).toBeGreaterThan(0);
    }
  });

  it('parses Korean solfege notation with ties, accidentals, octaves, rests, eighth pairs, and left hand', () => {
    const res = parseSolfegeToSong({
      title: '나비야 테스트',
      rightHand: '솔 미 미 - | 파 레 레 - | 도5 파# 시b 쉼 (도레)',
      leftHand: '도3 - 솔3 -',
      bpm: 96,
      timeSignature: '4/4',
      keySignature: 'C',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const rh = res.song.notes.filter((n) => n.hand === 'R');
    const lh = res.song.notes.filter((n) => n.hand === 'L');
    expect(rh).toHaveLength(11);
    expect(rh[0].midi).toBe(67);
    expect(rh[2].duration).toBe(2); // 미 -
    expect(rh[6].midi).toBe(72); // 도5
    expect(rh[7].midi).toBe(66); // 파#
    expect(rh[8].midi).toBe(70); // 시b
    expect(rh[9].duration).toBe(0.5); // (도레)
    expect(rh[10].duration).toBe(0.5);
    expect(lh).toHaveLength(2);
    expect(res.song.clefMode).toBe('grand');
  });

  it('rejects unknown Korean solfege tokens cleanly without throwing', () => {
    const bad = parseSolfegeToSong({ title: '오류', rightHand: '도 뷁 미' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.token).toBe('뷁');
    }
    const empty = parseSolfegeToSong({ title: '빈곡', rightHand: '   ' });
    expect(empty.ok).toBe(false);
  });

  it('round-trips songs through .pianotok.json and rejects malformed JSON', () => {
    const parsed = parseSolfegeToSong({ title: '백업곡', rightHand: '도 레 미 파 솔 -' });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const json = exportSongsToJson([parsed.song]);
    const restored = importSongsFromJson(json);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.songs).toHaveLength(1);
      expect(restored.songs[0].title).toBe('백업곡');
    }
    expect(importSongsFromJson('{not valid').ok).toBe(false);
    expect(importSongsFromJson(JSON.stringify({ songs: [{ bad: true }] })).ok).toBe(false);
  });
});
