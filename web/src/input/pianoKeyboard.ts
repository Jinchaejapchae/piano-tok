import type { Finger, Hand, KeyboardRange } from '../types/music';
import type { KeyboardLayoutOverride } from '../types/progress';
import { buildKeys, chooseKeyboardMode } from './keyboardLayout';

export interface KeyGuidance {
  midi: number;
  hand: Hand;
  finger?: Finger;
}

export interface PianoKeyboardConfig {
  range: KeyboardRange;
  twoHandSong: boolean;
  layoutOverride: KeyboardLayoutOverride;
  showSolfege: boolean;
  showRainbowColors: boolean;
  viewportWidth?: number;
}

export interface PianoKeyboardCallbacks {
  onNoteOn: (midi: number, voiceId: string) => void;
  onNoteOff: (midi: number, voiceId: string) => void;
}

export class PianoKeyboard {
  private container: HTMLElement | null = null;
  private callbacks: PianoKeyboardCallbacks;
  private activePointers = new Map<number, { midi: number; el: HTMLElement }>();
  private keyElements = new Map<number, HTMLElement[]>();
  private config: PianoKeyboardConfig | null = null;
  private currentMode: 'single' | 'dual' = 'single';

  constructor(callbacks: PianoKeyboardCallbacks) {
    this.callbacks = callbacks;
  }

  mount(container: HTMLElement): void {
    this.container = container;
    container.classList.add('pt-keyboard-host');
    container.addEventListener('pointerdown', this.handlePointerDown);
    container.addEventListener('pointerup', this.handlePointerEnd);
    container.addEventListener('pointercancel', this.handlePointerEnd);
    container.addEventListener('pointerleave', this.handlePointerLeave);
  }

  getActiveMode(): 'single' | 'dual' {
    return this.currentMode;
  }

  configure(cfg: PianoKeyboardConfig): void {
    this.config = cfg;
    if (!this.container) return;
    const width = cfg.viewportWidth ?? (this.container.clientWidth || window.innerWidth || 900);
    this.currentMode = chooseKeyboardMode(cfg.range, width, cfg.twoHandSong, cfg.layoutOverride);
    this.render();
  }

  private render(): void {
    if (!this.container || !this.config) return;
    this.releaseAllPointers();
    this.keyElements.clear();
    this.container.innerHTML = '';

    if (this.currentMode === 'dual') {
      const rhRow = this.buildRow(60, Math.max(72, this.config.range.endMidi), '오른손 (높은음)');
      const lhRow = this.buildRow(Math.min(48, this.config.range.startMidi), 59, '왼손 (낮은음)');
      this.container.classList.add('pt-keyboard-dual');
      this.container.appendChild(rhRow);
      this.container.appendChild(lhRow);
    } else {
      this.container.classList.remove('pt-keyboard-dual');
      const row = this.buildRow(this.config.range.startMidi, this.config.range.endMidi);
      this.container.appendChild(row);
    }
  }

  private buildRow(startMidi: number, endMidi: number, label?: string): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'pt-kb-row';
    if (label) {
      const tag = document.createElement('div');
      tag.className = 'pt-kb-row-label';
      tag.textContent = label;
      wrapper.appendChild(tag);
    }

    const keys = buildKeys(startMidi, endMidi);
    const whites = keys.filter((k) => !k.isBlack);
    const blacks = keys.filter((k) => k.isBlack);
    const whiteCount = Math.max(1, whites.length);

    const rail = document.createElement('div');
    rail.className = 'pt-kb-rail';

    for (const k of whites) {
      const btn = document.createElement('div');
      btn.className = 'pt-key pt-key-white';
      btn.dataset.midi = String(k.midi);
      btn.style.width = `${100 / whiteCount}%`;

      if (this.config?.showRainbowColors) {
        const dot = document.createElement('span');
        dot.className = 'pt-key-color-bar';
        dot.style.backgroundColor = k.colorHex;
        btn.appendChild(dot);
      }

      if (this.config?.showSolfege) {
        const nameEl = document.createElement('span');
        nameEl.className = 'pt-key-label';
        nameEl.textContent = k.midi === 60 ? '도(C4)' : k.koreanName;
        btn.appendChild(nameEl);
      }

      const fingerEl = document.createElement('span');
      fingerEl.className = 'pt-key-finger';
      btn.appendChild(fingerEl);

      rail.appendChild(btn);
      this.registerKeyEl(k.midi, btn);
    }

    const whitePct = 100 / whiteCount;
    const blackPct = whitePct * 0.62;
    for (const k of blacks) {
      const btn = document.createElement('div');
      btn.className = 'pt-key pt-key-black';
      btn.dataset.midi = String(k.midi);
      btn.style.width = `${blackPct}%`;
      btn.style.left = `${(k.whiteIndex + 1) * whitePct - blackPct / 2}%`;

      const fingerEl = document.createElement('span');
      fingerEl.className = 'pt-key-finger';
      btn.appendChild(fingerEl);

      rail.appendChild(btn);
      this.registerKeyEl(k.midi, btn);
    }

    wrapper.appendChild(rail);
    return wrapper;
  }

  private registerKeyEl(midi: number, el: HTMLElement): void {
    const arr = this.keyElements.get(midi) ?? [];
    arr.push(el);
    this.keyElements.set(midi, arr);
  }

  setGuidance(targets: KeyGuidance[]): void {
    for (const els of this.keyElements.values()) {
      for (const el of els) {
        el.classList.remove('is-target-r', 'is-target-l');
        const finger = el.querySelector('.pt-key-finger');
        if (finger) finger.textContent = '';
      }
    }

    for (const t of targets) {
      const els = this.keyElements.get(t.midi);
      if (!els) continue;
      for (const el of els) {
        el.classList.add(t.hand === 'R' ? 'is-target-r' : 'is-target-l');
        const finger = el.querySelector('.pt-key-finger');
        if (finger && t.finger) {
          finger.textContent = String(t.finger);
        }
      }
    }
  }

  getRange(): KeyboardRange {
    return this.config?.range ?? { startMidi: 48, endMidi: 72 };
  }

  setPressed(midi: number, active: boolean): void {
    const els = this.keyElements.get(midi);
    if (!els) return;
    for (const el of els) {
      el.classList.toggle('is-pressed', active);
    }
  }

  setAutoPressed(notes: Array<{ midi: number; hand: Hand }>): void {
    const activeByMidi = new Map<number, Hand>();
    for (const n of notes) {
      activeByMidi.set(n.midi, n.hand);
    }
    for (const [midi, els] of this.keyElements) {
      const hand = activeByMidi.get(midi);
      for (const el of els) {
        el.classList.toggle('is-auto-r', hand === 'R');
        el.classList.toggle('is-auto-l', hand === 'L');
      }
    }
  }

  private handlePointerDown = (ev: PointerEvent): void => {
    const target = (ev.target as HTMLElement | null)?.closest('.pt-key') as HTMLElement | null;
    if (!target || !target.dataset.midi) return;
    ev.preventDefault();
    const midi = Number(target.dataset.midi);
    const prev = this.activePointers.get(ev.pointerId);
    if (prev) {
      prev.el.classList.remove('is-pressed');
      this.callbacks.onNoteOff(prev.midi, `ptr-${ev.pointerId}`);
    }
    this.activePointers.set(ev.pointerId, { midi, el: target });
    target.classList.add('is-pressed');
    this.callbacks.onNoteOn(midi, `ptr-${ev.pointerId}`);
  };

  private handlePointerEnd = (ev: PointerEvent): void => {
    const active = this.activePointers.get(ev.pointerId);
    if (!active) return;
    this.activePointers.delete(ev.pointerId);
    active.el.classList.remove('is-pressed');
    this.callbacks.onNoteOff(active.midi, `ptr-${ev.pointerId}`);
  };

  private handlePointerLeave = (ev: PointerEvent): void => {
    if (ev.target === this.container) {
      this.handlePointerEnd(ev);
    }
  };

  private releaseAllPointers(): void {
    for (const [pointerId, active] of this.activePointers) {
      active.el.classList.remove('is-pressed');
      this.callbacks.onNoteOff(active.midi, `ptr-${pointerId}`);
    }
    this.activePointers.clear();
  }

  destroy(): void {
    this.releaseAllPointers();
    if (this.container) {
      this.container.removeEventListener('pointerdown', this.handlePointerDown);
      this.container.removeEventListener('pointerup', this.handlePointerEnd);
      this.container.removeEventListener('pointercancel', this.handlePointerEnd);
      this.container.removeEventListener('pointerleave', this.handlePointerLeave);
    }
  }
}
