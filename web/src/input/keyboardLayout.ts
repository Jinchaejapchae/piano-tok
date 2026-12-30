import { isBlackKeyMidi, resolvePitchDisplay } from '../theory/pitch';
import type { KeyboardRange } from '../types/music';
import type { KeyboardLayoutOverride } from '../types/progress';

export interface KeySpec {
  midi: number;
  isBlack: boolean;
  whiteIndex: number; // for white keys: 0..N-1; for black keys: index of preceding white key
  koreanName: string;
  colorHex: string;
  octave: number;
}

export const MIN_WHITE_KEY_WIDTH_PX = 38;

export function buildKeys(startMidi: number, endMidi: number): KeySpec[] {
  const keys: KeySpec[] = [];
  let whiteCount = 0;

  for (let midi = startMidi; midi <= endMidi; midi++) {
    const isBlack = isBlackKeyMidi(midi);
    const display = resolvePitchDisplay(midi, 'C');
    if (isBlack) {
      keys.push({
        midi,
        isBlack: true,
        whiteIndex: Math.max(0, whiteCount - 1),
        koreanName: display.koreanName,
        colorHex: display.colorHex,
        octave: display.octave,
      });
    } else {
      keys.push({
        midi,
        isBlack: false,
        whiteIndex: whiteCount,
        koreanName: display.koreanName,
        colorHex: display.colorHex,
        octave: display.octave,
      });
      whiteCount += 1;
    }
  }
  return keys;
}

export interface KeyGeometry {
  midi: number;
  isBlack: boolean;
  leftPct: number;
  widthPct: number;
  koreanName: string;
  colorHex: string;
}

export function computeKeyGeometryMap(startMidi: number, endMidi: number): Map<number, KeyGeometry> {
  const keys = buildKeys(startMidi, endMidi);
  const whiteCount = Math.max(1, keys.filter((k) => !k.isBlack).length);
  const whitePct = 100 / whiteCount;
  const blackPct = whitePct * 0.62;
  const map = new Map<number, KeyGeometry>();

  for (const k of keys) {
    if (!k.isBlack) {
      map.set(k.midi, {
        midi: k.midi,
        isBlack: false,
        leftPct: k.whiteIndex * whitePct,
        widthPct: whitePct,
        koreanName: k.koreanName,
        colorHex: k.colorHex,
      });
    } else {
      map.set(k.midi, {
        midi: k.midi,
        isBlack: true,
        leftPct: (k.whiteIndex + 1) * whitePct - blackPct / 2,
        widthPct: blackPct,
        koreanName: k.koreanName,
        colorHex: k.colorHex,
      });
    }
  }
  return map;
}

export function chooseKeyboardMode(
  range: KeyboardRange,
  viewportWidthPx: number,
  twoHandSong: boolean,
  override: KeyboardLayoutOverride = 'auto'
): 'single' | 'dual' {
  if (override === 'single') return 'single';
  if (override === 'dual') return 'dual';
  if (!twoHandSong) return 'single';

  const whiteKeys = buildKeys(range.startMidi, range.endMidi).filter((k) => !k.isBlack).length;
  if (whiteKeys === 0) return 'single';
  const widthPerKey = viewportWidthPx / whiteKeys;
  return widthPerKey < MIN_WHITE_KEY_WIDTH_PX ? 'dual' : 'single';
}

// PC keyboard mapping: home row = C4..E5, lower row = C3..B3 for two-hand PC play
export const PC_KEY_MAP: Record<string, number> = {
  // Right hand (C4..E5)
  a: 60,
  w: 61,
  s: 62,
  e: 63,
  d: 64,
  f: 65,
  t: 66,
  g: 67,
  y: 68,
  h: 69,
  u: 70,
  j: 71,
  k: 72,
  o: 73,
  l: 74,
  p: 75,
  ';': 76,
  // Left hand lower octave (C3..B3)
  z: 48,
  x: 50,
  c: 52,
  v: 53,
  b: 55,
  n: 57,
  m: 59,
};
