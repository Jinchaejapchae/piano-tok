export type StaffClef = 'treble' | 'bass';

// Treble staff lines: E4(2), G4(4), B4(6), D5(8), F5(10) -> middle line B4 = 6
// Bass staff lines:   G2(-10), B2(-8), D3(-6), F3(-4), A3(-2) -> middle line D3 = -6
export function getStaffBounds(clef: StaffClef): { bottomLineStep: number; topLineStep: number; middleLineStep: number } {
  if (clef === 'treble') {
    return { bottomLineStep: 2, topLineStep: 10, middleLineStep: 6 };
  }
  return { bottomLineStep: -10, topLineStep: -2, middleLineStep: -6 };
}

/**
 * Returns vertical pixel offset relative to the middle line of the staff.
 * Negative = higher on screen, positive = lower on screen.
 */
export function noteYOffset(diatonicStep: number, clef: StaffClef, lineSpacing: number): number {
  const { middleLineStep } = getStaffBounds(clef);
  const halfStepPx = lineSpacing / 2;
  return -(diatonicStep - middleLineStep) * halfStepPx;
}

export function getLedgerLineSteps(diatonicStep: number, clef: StaffClef): number[] {
  const { bottomLineStep, topLineStep } = getStaffBounds(clef);
  const lines: number[] = [];
  if (diatonicStep < bottomLineStep) {
    for (let s = bottomLineStep - 2; s >= diatonicStep; s -= 2) {
      lines.push(s);
    }
  } else if (diatonicStep > topLineStep) {
    for (let s = topLineStep + 2; s <= diatonicStep; s += 2) {
      lines.push(s);
    }
  }
  return lines;
}
