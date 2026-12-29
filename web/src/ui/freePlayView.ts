import type { AudioBackend } from '../audio/types';
import { attachPcKeyboard } from '../input/keyboardMidi';
import { PianoKeyboard } from '../input/pianoKeyboard';
import { midiToKoreanSolfege } from '../theory/pitch';
import type { VoicePreset } from '../types/progress';

interface RecordedHit {
  midi: number;
  offsetMs: number;
}

export function mountFreePlayView(container: HTMLElement, audio: AudioBackend): () => void {
  let startMidi = 48;
  let endMidi = 72;
  let preset: VoicePreset = audio.getPreset();
  let recording = false;
  let recordStartMs = 0;
  let recorded: RecordedHit[] = [];
  const replayTimers: number[] = [];

  container.innerHTML = `
    <div class="practice-screen">
      <div class="practice-topbar">
        <div class="practice-title-group">
          <strong class="font-title" style="font-size:1.1rem">🎹 자유 피아노</strong>
          <span class="badge-soft" id="fp-last-note">건반을 눌러 연주해 보세요!</span>
        </div>
        <div class="practice-controls" id="fp-controls"></div>
      </div>
      <div class="keyboard-stage" id="fp-kb" style="flex:1"></div>
    </div>
  `;

  const lastNoteEl = container.querySelector('#fp-last-note') as HTMLElement;
  const controlsEl = container.querySelector('#fp-controls') as HTMLElement;
  const kbEl = container.querySelector('#fp-kb') as HTMLElement;

  const onDown = (midi: number, voiceId: string) => {
    void audio.unlock();
    audio.noteOn(midi, 0.88, voiceId);
    keyboard.setPressed(midi, true);
    lastNoteEl.textContent = `지금 누른 음: ${midiToKoreanSolfege(midi)}`;
    if (recording) {
      recorded.push({ midi, offsetMs: performance.now() - recordStartMs });
    }
  };

  const onUp = (midi: number, voiceId: string) => {
    audio.noteOff(midi, voiceId);
    keyboard.setPressed(midi, false);
  };

  const keyboard = new PianoKeyboard({ onNoteOn: onDown, onNoteOff: onUp });
  keyboard.mount(kbEl);

  const detachPc = attachPcKeyboard({
    onNoteOn: (midi, _v, id) => onDown(midi, id),
    onNoteOff: (midi, id) => onUp(midi, id),
  });

  const renderKb = () => {
    keyboard.configure({
      range: { startMidi, endMidi },
      twoHandSong: false,
      layoutOverride: 'single',
      showSolfege: true,
      showRainbowColors: true,
      viewportWidth: kbEl.clientWidth || window.innerWidth,
    });
  };

  const renderControls = () => {
    controlsEl.innerHTML = `
      <button class="ctrl-chip ${preset === 'piano' ? 'active' : ''}" data-preset="piano">🎹 피아노</button>
      <button class="ctrl-chip ${preset === 'musicbox' ? 'active' : ''}" data-preset="musicbox">🎵 오르골</button>
      <button class="ctrl-chip ${preset === 'epiano' ? 'active' : ''}" data-preset="epiano">✨ 일렉</button>
      <button class="ctrl-chip" id="fp-oct-down">◀ 낮은음</button>
      <button class="ctrl-chip" id="fp-oct-up">높은음 ▶</button>
      <button class="ctrl-chip ${recording ? 'active' : ''}" id="fp-rec">${recording ? '⏹ 녹음 멈춤' : '● 녹음'}</button>
      <button class="ctrl-chip" id="fp-play" ${recorded.length === 0 ? 'disabled' : ''}>▶ 다시 듣기 (${recorded.length})</button>
    `;

    controlsEl.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        preset = (btn as HTMLElement).dataset.preset as VoicePreset;
        audio.setPreset(preset);
        renderControls();
      });
    });

    controlsEl.querySelector('#fp-oct-down')?.addEventListener('click', () => {
      if (startMidi > 36) {
        startMidi -= 12;
        endMidi -= 12;
        renderKb();
      }
    });

    controlsEl.querySelector('#fp-oct-up')?.addEventListener('click', () => {
      if (endMidi < 84) {
        startMidi += 12;
        endMidi += 12;
        renderKb();
      }
    });

    controlsEl.querySelector('#fp-rec')?.addEventListener('click', () => {
      recording = !recording;
      if (recording) {
        recorded = [];
        recordStartMs = performance.now();
      }
      renderControls();
    });

    controlsEl.querySelector('#fp-play')?.addEventListener('click', () => {
      replayTimers.forEach((t) => clearTimeout(t));
      replayTimers.length = 0;
      for (const hit of recorded) {
        const id = window.setTimeout(() => {
          audio.playTimedNote(hit.midi, 0.45, 0.85);
          keyboard.setPressed(hit.midi, true);
          window.setTimeout(() => keyboard.setPressed(hit.midi, false), 220);
        }, hit.offsetMs);
        replayTimers.push(id);
      }
    });
  };

  renderKb();
  renderControls();

  return () => {
    replayTimers.forEach((t) => clearTimeout(t));
    detachPc();
    keyboard.destroy();
    audio.stopAll();
  };
}
