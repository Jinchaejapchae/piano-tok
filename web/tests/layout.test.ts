import { describe, expect, it, vi } from 'vitest';
import { chooseKeyboardMode, buildKeys } from '../src/input/keyboardLayout';
import { attachWebMidi } from '../src/input/keyboardMidi';
import { PianoKeyboard } from '../src/input/pianoKeyboard';
import { getLedgerLineSteps, noteYOffset } from '../src/notation/sheetLayout';

describe('sheet layout, responsive keyboard, multi-touch, and Web MIDI', () => {
  it('computes accurate treble and bass ledger lines and staff offsets', () => {
    // Treble: E4(2), G4(4), B4(6), D5(8), F5(10)
    expect(getLedgerLineSteps(0, 'treble')).toEqual([0]); // Middle C4
    expect(getLedgerLineSteps(2, 'treble')).toEqual([]); // E4 bottom line
    expect(getLedgerLineSteps(12, 'treble')).toEqual([12]); // A5 above staff

    // Bass: G2(-10), B2(-8), D3(-6), F3(-4), A3(-2)
    expect(getLedgerLineSteps(0, 'bass')).toEqual([0]); // Middle C4 above bass staff
    expect(getLedgerLineSteps(-4, 'bass')).toEqual([]); // F3 4th line

    // Higher pitch -> smaller Y (higher on screen)
    expect(noteYOffset(4, 'treble', 12)).toBeLessThan(noteYOffset(2, 'treble', 12));
  });

  it('switches two-hand songs to dual-row when white keys would be narrower than 38px', () => {
    const range = { startMidi: 48, endMidi: 72 }; // 15 white keys
    expect(chooseKeyboardMode(range, 520, true, 'auto')).toBe('dual');
    expect(chooseKeyboardMode(range, 900, true, 'auto')).toBe('single');
    expect(chooseKeyboardMode(range, 520, false, 'auto')).toBe('single');
    expect(buildKeys(60, 72).filter((k) => !k.isBlack)).toHaveLength(8);
  });

  it('tracks independent multi-touch pointers and releases cleanly on pointercancel', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const onDown = vi.fn();
    const onUp = vi.fn();
    const kb = new PianoKeyboard({ onNoteOn: onDown, onNoteOff: onUp });
    kb.mount(host);
    kb.configure({
      range: { startMidi: 60, endMidi: 72 },
      twoHandSong: false,
      layoutOverride: 'single',
      showSolfege: true,
      showRainbowColors: true,
      viewportWidth: 900,
    });

    const keyC4 = host.querySelector('[data-midi="60"]') as HTMLElement;
    const keyE4 = host.querySelector('[data-midi="64"]') as HTMLElement;
    expect(keyC4).toBeTruthy();
    expect(keyE4).toBeTruthy();

    const makePointerEvent = (type: string, pointerId: number) => {
      const ev = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
      Object.defineProperty(ev, 'pointerId', { value: pointerId });
      return ev;
    };

    keyC4.dispatchEvent(makePointerEvent('pointerdown', 1));
    keyE4.dispatchEvent(makePointerEvent('pointerdown', 2));
    expect(onDown).toHaveBeenCalledWith(60, 'ptr-1');
    expect(onDown).toHaveBeenCalledWith(64, 'ptr-2');

    // pointercancel on finger 1 releases C4 without dropping E4
    keyC4.dispatchEvent(makePointerEvent('pointercancel', 1));
    expect(onUp).toHaveBeenCalledWith(60, 'ptr-1');
    expect(onUp).not.toHaveBeenCalledWith(64, 'ptr-2');

    keyE4.dispatchEvent(makePointerEvent('pointerup', 2));
    expect(onUp).toHaveBeenCalledWith(64, 'ptr-2');

    kb.destroy();
    host.remove();
  });

  it('gracefully reports unsupported Web MIDI when browser lacks requestMIDIAccess', async () => {
    const res = await attachWebMidi({ onNoteOn: vi.fn(), onNoteOff: vi.fn() });
    expect(res.supported).toBe(false);
    expect(res.connectedNames).toEqual([]);
    res.disconnect();
  });
});
