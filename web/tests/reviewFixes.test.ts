import { describe, expect, it, vi } from 'vitest';
import { WebAudioPianoSynth } from '../src/audio/webAudioSynth';
import { attachPcKeyboard } from '../src/input/keyboardMidi';
import { parseSolfegeToSong } from '../src/parsers/solfegeParser';
import { importSongsFromJson } from '../src/parsers/songJson';
import { escapeHtml } from '../src/ui/escapeHtml';

describe('final review critical & important fixes', () => {
  it('escapes HTML special characters to prevent XSS in UI templates (#1)', () => {
    expect(escapeHtml('<img src=x onerror="alert(1)"> & \'test\'')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;test&#39;'
    );
  });

  it('normalizes partial imported JSON songs with safe defaults and validates keySignature (#3)', () => {
    const partial = JSON.stringify({
      songs: [
        {
          id: 'p1',
          title: '부분 JSON 곡',
          notes: [{ beat: 0, duration: 1, midi: 60, hand: 'R' }],
        },
      ],
    });
    const res = importSongsFromJson(partial);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const song = res.songs[0];
    expect(song.timeSignature).toBe('4/4');
    expect(song.keySignature).toBe('C');
    expect(song.clefMode).toBe('treble');
    expect(song.bpm).toBeGreaterThanOrEqual(55);
    expect(song.keyboardRange.startMidi).toBeLessThanOrEqual(60);
    expect(song.keyboardRange.endMidi).toBeGreaterThanOrEqual(60);
    expect(song.notes[0].id).toBeTruthy();

    const invalidKey = JSON.stringify({
      songs: [
        {
          id: 'p2',
          title: '이상한 조표',
          keySignature: 'Z#',
          notes: [{ beat: 0, duration: 1, midi: 60, hand: 'R' }],
        },
      ],
    });
    const res2 = importSongsFromJson(invalidKey);
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.songs[0].keySignature).toBe('C');
    }
  });

  it('resumes AudioContext from iOS Safari interrupted state in unlock/noteOn/playFeedback (#4)', async () => {
    const resume = vi.fn(async () => {
      mockCtx.state = 'running';
    });
    const makeParam = (initial = 0) => ({
      value: initial,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    });
    const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
    const mockCtx = {
      state: 'interrupted' as string,
      currentTime: 0,
      destination: node(),
      resume,
      createDynamicsCompressor: vi.fn(() => ({
        ...node(),
        threshold: makeParam(),
        knee: makeParam(),
        ratio: makeParam(),
        attack: makeParam(),
        release: makeParam(),
      })),
      createGain: vi.fn(() => ({ ...node(), gain: makeParam(1) })),
      createBiquadFilter: vi.fn(() => ({ ...node(), type: 'lowpass', frequency: makeParam(), Q: makeParam() })),
      createOscillator: vi.fn(() => ({ ...node(), type: 'sine', frequency: makeParam(), start: vi.fn(), stop: vi.fn() })),
    };

    const synth = new WebAudioPianoSynth(() => mockCtx as unknown as AudioContext);
    await synth.unlock();
    expect(resume).toHaveBeenCalledTimes(1);

    mockCtx.state = 'interrupted';
    synth.playFeedback('sparkle');
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid tokens inside parenthesized solfege groups instead of dropping them (#6)', () => {
    const res = parseSolfegeToSong({ title: '괄호 오류', rightHand: '(도뷁레)' });
    expect(res.ok).toBe(false);
  });

  it('releases all held PC keyboard notes on window blur (#8)', () => {
    const onDown = vi.fn();
    const onUp = vi.fn();
    const detach = attachPcKeyboard({ onNoteOn: onDown, onNoteOff: onUp });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(onDown).toHaveBeenCalledWith(60, 0.85, 'kbd-a');

    window.dispatchEvent(new Event('blur'));
    expect(onUp).toHaveBeenCalledWith(60, 'kbd-a');

    detach();
  });
});
