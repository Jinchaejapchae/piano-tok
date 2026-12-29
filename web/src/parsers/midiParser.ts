import type { Finger, NoteEvent, Song } from '../types/music';

export interface MidiTrackSummary {
  index: number;
  name: string;
  noteCount: number;
  minMidi: number;
  maxMidi: number;
}

export type MidiInspectResult =
  | { ok: true; format: number; ticksPerBeat: number; bpm: number; tracks: MidiTrackSummary[] }
  | { ok: false; error: string };

export type MidiParseResult = { ok: true; song: Song } | { ok: false; error: string };

interface RawMidiNote {
  trackIndex: number;
  startTick: number;
  endTick: number;
  midi: number;
}

class ByteReader {
  offset = 0;
  private view: DataView;
  private bytes: Uint8Array;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
  }

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  readStr(len: number): string {
    if (this.remaining < len) throw new Error('MIDI 파일 데이터가 중간에 끊겨 있어요.');
    let out = '';
    for (let i = 0; i < len; i++) {
      out += String.fromCharCode(this.bytes[this.offset + i]);
    }
    this.offset += len;
    return out;
  }

  readU8(): number {
    if (this.remaining < 1) throw new Error('MIDI 파일 데이터를 읽을 수 없어요.');
    return this.bytes[this.offset++];
  }

  readU16(): number {
    if (this.remaining < 2) throw new Error('MIDI 파일 헤더가 손상되었어요.');
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  readU32(): number {
    if (this.remaining < 4) throw new Error('MIDI 파일 헤더가 손상되었어요.');
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readVlq(): number {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.readU8();
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) return value;
    }
    throw new Error('MIDI 시간 정보(VLQ)가 올바르지 않아요.');
  }

  readBytes(len: number): Uint8Array {
    if (this.remaining < len) throw new Error('MIDI 트랙 길이가 실제 파일보다 커요.');
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return slice;
  }
}

function parseSmfCore(buffer: ArrayBuffer): {
  format: number;
  ticksPerBeat: number;
  bpm: number;
  tracks: MidiTrackSummary[];
  rawNotes: RawMidiNote[];
} {
  if (!buffer || buffer.byteLength < 14) {
    throw new Error('올바른 MIDI(.mid) 파일이 아니에요. 파일이 너무 작거나 비어 있어요.');
  }

  const reader = new ByteReader(buffer);
  const headerTag = reader.readStr(4);
  if (headerTag !== 'MThd') {
    throw new Error('MIDI(.mid) 파일 형식이 아니에요 (MThd 헤더 없음).');
  }
  const headerLen = reader.readU32();
  if (headerLen < 6) {
    throw new Error('MIDI 헤더 길이가 올바르지 않아요.');
  }
  const format = reader.readU16();
  const trackCount = reader.readU16();
  const division = reader.readU16();
  if (headerLen > 6) {
    reader.readBytes(headerLen - 6);
  }
  if ((division & 0x8000) !== 0) {
    throw new Error('SMPTE 타임코드 MIDI는 아직 지원하지 않아요.');
  }
  const ticksPerBeat = division || 480;

  let bpm = 100;
  let tempoFound = false;
  const tracks: MidiTrackSummary[] = [];
  const rawNotes: RawMidiNote[] = [];

  for (let t = 0; t < trackCount; t++) {
    if (reader.remaining < 8) break;
    const tag = reader.readStr(4);
    const len = reader.readU32();
    const chunkBytes = reader.readBytes(len);
    if (tag !== 'MTrk') continue;

    const tr = new ByteReader(new Uint8Array(chunkBytes).buffer);
    let tick = 0;
    let runningStatus = 0;
    let trackName = `트랙 ${t + 1}`;
    const active = new Map<string, number>();
    let noteCount = 0;
    let minMidi = 127;
    let maxMidi = 0;

    while (tr.remaining > 0) {
      const delta = tr.readVlq();
      tick += delta;

      let status = tr.readU8();
      if (status < 0x80) {
        if (runningStatus === 0) {
          throw new Error('MIDI 이벤트 상태 바이트가 잘못되었어요.');
        }
        tr.offset -= 1;
        status = runningStatus;
      } else if (status < 0xf0) {
        runningStatus = status;
      }

      if (status === 0xff) {
        const metaType = tr.readU8();
        const metaLen = tr.readVlq();
        const data = tr.readBytes(metaLen);
        if (metaType === 0x51 && data.length === 3 && !tempoFound) {
          const usPerBeat = (data[0] << 16) | (data[1] << 8) | data[2];
          if (usPerBeat > 0) {
            bpm = Math.max(50, Math.min(180, Math.round(60_000_000 / usPerBeat)));
            tempoFound = true;
          }
        } else if (metaType === 0x03 && data.length > 0) {
          try {
            trackName = new TextDecoder('utf-8').decode(data).trim() || trackName;
          } catch {
            // keep default name
          }
        } else if (metaType === 0x2f) {
          break;
        }
      } else if (status === 0xf0 || status === 0xf7) {
        const sysexLen = tr.readVlq();
        tr.readBytes(sysexLen);
      } else {
        const eventType = status & 0xf0;
        const channel = status & 0x0f;
        if (eventType === 0x90) {
          const midi = tr.readU8();
          const velocity = tr.readU8();
          if (channel === 9) continue; // skip percussion channel
          const key = `${channel}:${midi}`;
          if (velocity > 0) {
            active.set(key, tick);
          } else if (active.has(key)) {
            const startTick = active.get(key)!;
            active.delete(key);
            rawNotes.push({ trackIndex: t, startTick, endTick: Math.max(tick, startTick + 1), midi });
            noteCount++;
            if (midi < minMidi) minMidi = midi;
            if (midi > maxMidi) maxMidi = midi;
          }
        } else if (eventType === 0x80) {
          const midi = tr.readU8();
          tr.readU8();
          if (channel === 9) continue;
          const key = `${channel}:${midi}`;
          if (active.has(key)) {
            const startTick = active.get(key)!;
            active.delete(key);
            rawNotes.push({ trackIndex: t, startTick, endTick: Math.max(tick, startTick + 1), midi });
            noteCount++;
            if (midi < minMidi) minMidi = midi;
            if (midi > maxMidi) maxMidi = midi;
          }
        } else if (eventType === 0xc0 || eventType === 0xd0) {
          tr.readU8();
        } else {
          tr.readU8();
          tr.readU8();
        }
      }
    }

    tracks.push({
      index: t,
      name: trackName,
      noteCount,
      minMidi: noteCount > 0 ? minMidi : 60,
      maxMidi: noteCount > 0 ? maxMidi : 72,
    });
  }

  return { format, ticksPerBeat, bpm, tracks, rawNotes };
}

function estimateFinger(midi: number, hand: 'R' | 'L'): Finger {
  const offset = hand === 'R' ? midi - 60 : 60 - midi;
  if (offset <= 1) return 1;
  if (offset <= 3) return 2;
  if (offset <= 5) return 3;
  if (offset <= 7) return 4;
  return 5;
}

export function inspectMidi(buffer: ArrayBuffer): MidiInspectResult {
  try {
    const parsed = parseSmfCore(buffer);
    return {
      ok: true,
      format: parsed.format,
      ticksPerBeat: parsed.ticksPerBeat,
      bpm: parsed.bpm,
      tracks: parsed.tracks,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MIDI 파일을 읽는 중 오류가 났어요.',
    };
  }
}

export function parseMidiToSong(
  buffer: ArrayBuffer,
  options: {
    title: string;
    splitMidi?: number;
    selectedTracks?: number[];
    quantize?: 0.25 | 0.5;
  }
): MidiParseResult {
  try {
    const parsed = parseSmfCore(buffer);
    const splitMidi = options.splitMidi ?? 60;
    const quantize = options.quantize ?? 0.25;
    const selectedSet = options.selectedTracks ? new Set(options.selectedTracks) : null;

    const filtered = parsed.rawNotes.filter(
      (n) => (!selectedSet || selectedSet.has(n.trackIndex)) && n.midi >= 36 && n.midi <= 96
    );
    if (filtered.length === 0) {
      return { ok: false, error: '선택한 트랙에 피아노 음표가 없어요.' };
    }

    const minTick = Math.min(...filtered.map((n) => n.startTick));
    const notes: NoteEvent[] = filtered
      .map((n, idx) => {
        const rawBeat = (n.startTick - minTick) / parsed.ticksPerBeat;
        const rawDur = (n.endTick - n.startTick) / parsed.ticksPerBeat;
        const beat = Math.round(rawBeat / quantize) * quantize;
        const duration = Math.max(0.5, Math.round(rawDur / quantize) * quantize);
        const hand: 'R' | 'L' = n.midi >= splitMidi ? 'R' : 'L';
        return {
          id: `midi-${idx + 1}`,
          beat,
          duration,
          midi: n.midi,
          hand,
          finger: estimateFinger(n.midi, hand),
        };
      })
      .sort((a, b) => a.beat - b.beat || a.midi - b.midi);

    const hasLH = notes.some((n) => n.hand === 'L');
    const minMidi = Math.min(...notes.map((n) => n.midi));
    const maxMidi = Math.max(...notes.map((n) => n.midi));
    const startMidi = Math.max(36, Math.floor(minMidi / 12) * 12);
    const endMidi = Math.min(84, Math.max(startMidi + 12, Math.ceil(maxMidi / 12) * 12));

    const song: Song = {
      id: `custom-midi-${Date.now()}`,
      title: options.title.trim() || '우리 집 MIDI 노래',
      subtitle: 'MIDI 파일에서 가져온 우리 집 노래',
      stage: hasLH ? 4 : 3,
      category: 'custom',
      license: 'user-private',
      bpm: parsed.bpm,
      timeSignature: '4/4',
      keySignature: 'C',
      clefMode: hasLH ? 'grand' : 'treble',
      keyboardRange: { startMidi, endMidi },
      notes,
    };
    return { ok: true, song };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MIDI 파일을 변환할 수 없어요.',
    };
  }
}
