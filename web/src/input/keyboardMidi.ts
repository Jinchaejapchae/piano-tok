import { PC_KEY_MAP } from './keyboardLayout';

export interface MidiInputCallbacks {
  onNoteOn: (midi: number, velocity: number, voiceId: string) => void;
  onNoteOff: (midi: number, voiceId: string) => void;
}

export function attachPcKeyboard(callbacks: MidiInputCallbacks): () => void {
  const held = new Set<string>();

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const tag = (ev.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = ev.key.toLowerCase();
    const midi = PC_KEY_MAP[key];
    if (midi === undefined || held.has(key)) return;
    held.add(key);
    callbacks.onNoteOn(midi, 0.85, `kbd-${key}`);
  };

  const onKeyUp = (ev: KeyboardEvent) => {
    const key = ev.key.toLowerCase();
    const midi = PC_KEY_MAP[key];
    if (midi === undefined || !held.has(key)) return;
    held.delete(key);
    callbacks.onNoteOff(midi, `kbd-${key}`);
  };

  const onBlur = () => {
    for (const key of held) {
      const midi = PC_KEY_MAP[key];
      if (midi !== undefined) {
        callbacks.onNoteOff(midi, `kbd-${key}`);
      }
    }
    held.clear();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  };
}

interface MidiMessageEventLike {
  data: Uint8Array;
}

interface MidiInputLike {
  name?: string;
  onmidimessage: ((ev: MidiMessageEventLike) => void) | null;
}

interface MidiAccessLike {
  inputs: Map<string, MidiInputLike>;
}

export async function attachWebMidi(callbacks: MidiInputCallbacks): Promise<{
  supported: boolean;
  connectedNames: string[];
  disconnect: () => void;
}> {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { requestMIDIAccess?: () => Promise<MidiAccessLike> }) : null;
  if (!nav || typeof nav.requestMIDIAccess !== 'function') {
    return { supported: false, connectedNames: [], disconnect: () => {} };
  }

  try {
    const access = await nav.requestMIDIAccess();
    const connectedNames: string[] = [];
    const boundInputs: MidiInputLike[] = [];

    for (const input of access.inputs.values()) {
      connectedNames.push(input.name || 'MIDI 피아노');
      input.onmidimessage = (ev) => {
        const [status, midi, velocity] = ev.data;
        const type = status & 0xf0;
        if (type === 0x90 && velocity > 0) {
          callbacks.onNoteOn(midi, Math.max(0.2, velocity / 127), `midi-in-${midi}`);
        } else if (type === 0x80 || (type === 0x90 && velocity === 0)) {
          callbacks.onNoteOff(midi, `midi-in-${midi}`);
        }
      };
      boundInputs.push(input);
    }

    return {
      supported: true,
      connectedNames,
      disconnect: () => {
        for (const inp of boundInputs) inp.onmidimessage = null;
      },
    };
  } catch {
    return { supported: false, connectedNames: [], disconnect: () => {} };
  }
}
