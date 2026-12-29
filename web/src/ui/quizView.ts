import type { AudioBackend } from '../audio/types';
import { PianoKeyboard } from '../input/pianoKeyboard';
import { SheetRenderer } from '../notation/sheetRenderer';
import { midiToKoreanSolfege } from '../theory/pitch';
import type { Song } from '../types/music';

type QuizLevel = 'stage1' | 'stage2' | 'stage4';

const QUIZ_POOLS: Record<QuizLevel, { label: string; midis: number[]; range: { startMidi: number; endMidi: number }; clef: 'treble' | 'grand' }> = {
  stage1: {
    label: '1단계 (도~솔)',
    midis: [60, 62, 64, 65, 67],
    range: { startMidi: 60, endMidi: 72 },
    clef: 'treble',
  },
  stage2: {
    label: '2단계 (한 옥타브)',
    midis: [60, 62, 64, 65, 67, 69, 71, 72],
    range: { startMidi: 60, endMidi: 72 },
    clef: 'treble',
  },
  stage4: {
    label: '4단계 (낮은음자리표)',
    midis: [48, 50, 52, 53, 55, 57, 59, 60],
    range: { startMidi: 48, endMidi: 60 },
    clef: 'grand',
  },
};

export function mountQuizView(container: HTMLElement, audio: AudioBackend): () => void {
  let level: QuizLevel = 'stage1';
  let questionIndex = 0;
  let score = 0;
  let targetMidi = 60;
  let feedback = '악보에 뜬 음표를 보고 맞는 건반을 눌러보세요!';

  container.innerHTML = `
    <div class="practice-screen">
      <div class="practice-topbar">
        <div class="practice-title-group">
          <strong class="font-title" style="font-size:1.1rem">⭐ 계이름 반짝 퀴즈</strong>
          <span class="badge-soft" id="qz-status">1 / 10 문제 · 0점</span>
        </div>
        <div class="practice-controls" id="qz-controls"></div>
      </div>
      <div class="sheet-stage">
        <canvas class="sheet-canvas" id="qz-canvas"></canvas>
        <div id="qz-feedback" style="position:absolute;bottom:10px;left:50%;transform:translateX(-50%);background:#FFF4D6;padding:6px 16px;border-radius:999px;font-family:'Jua',sans-serif;font-size:0.95rem;border:1.5px solid #FFE08A"></div>
      </div>
      <div class="keyboard-stage" id="qz-kb"></div>
    </div>
  `;

  const statusEl = container.querySelector('#qz-status') as HTMLElement;
  const controlsEl = container.querySelector('#qz-controls') as HTMLElement;
  const canvas = container.querySelector('#qz-canvas') as HTMLCanvasElement;
  const feedbackEl = container.querySelector('#qz-feedback') as HTMLElement;
  const kbEl = container.querySelector('#qz-kb') as HTMLElement;

  const sheet = new SheetRenderer();
  sheet.mount(canvas);

  const nextQuestion = () => {
    const pool = QUIZ_POOLS[level].midis;
    targetMidi = pool[Math.floor(Math.random() * pool.length)];
    const song: Song = {
      id: 'quiz-note',
      title: '퀴즈',
      subtitle: '',
      stage: 1,
      category: 'lesson',
      license: 'original',
      bpm: 100,
      timeSignature: '4/4',
      keySignature: 'C',
      clefMode: QUIZ_POOLS[level].clef,
      keyboardRange: QUIZ_POOLS[level].range,
      notes: [
        {
          id: 'q1',
          beat: 0,
          duration: 2,
          midi: targetMidi,
          hand: level === 'stage4' ? 'L' : 'R',
        },
      ],
    };
    sheet.setSong(song);
    sheet.render(null, { showSolfege: false, showFingers: false, showRainbowColors: true }, performance.now());
    statusEl.textContent = `${Math.min(questionIndex + 1, 10)} / 10 문제 · ${score}점`;
    feedbackEl.textContent = feedback;
  };

  const keyboard = new PianoKeyboard({
    onNoteOn: (midi, voiceId) => {
      void audio.unlock();
      audio.noteOn(midi, 0.85, voiceId);
      keyboard.setPressed(midi, true);
      if (midi === targetMidi) {
        score += 10;
        questionIndex += 1;
        audio.playFeedback('sparkle');
        if (questionIndex >= 10) {
          audio.playFeedback('complete');
          feedback = `🎉 10문제 완료! ${score}점! 새 라운드를 시작할게요!`;
          questionIndex = 0;
          score = 0;
        } else {
          feedback = `정답! "${midiToKoreanSolfege(midi)}" 잘 찾았어요! ✨`;
        }
        nextQuestion();
      } else {
        sheet.triggerWrongShake(performance.now());
        feedback = `방금 누른 건 "${midiToKoreanSolfege(midi)}"예요. 한 번 더 찾아볼까요?`;
        feedbackEl.textContent = feedback;
      }
    },
    onNoteOff: (midi, voiceId) => {
      audio.noteOff(midi, voiceId);
      keyboard.setPressed(midi, false);
    },
  });
  keyboard.mount(kbEl);

  const configure = () => {
    const cfg = QUIZ_POOLS[level];
    keyboard.configure({
      range: cfg.range,
      twoHandSong: false,
      layoutOverride: 'single',
      showSolfege: true,
      showRainbowColors: true,
      viewportWidth: kbEl.clientWidth || window.innerWidth,
    });
    questionIndex = 0;
    score = 0;
    feedback = '악보에 뜬 음표를 보고 맞는 건반을 눌러보세요!';
    nextQuestion();
  };

  const renderControls = () => {
    controlsEl.innerHTML = (Object.keys(QUIZ_POOLS) as QuizLevel[])
      .map(
        (lv) =>
          `<button class="ctrl-chip ${lv === level ? 'active' : ''}" data-lv="${lv}">${QUIZ_POOLS[lv].label}</button>`
      )
      .join('');
    controlsEl.querySelectorAll('[data-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        level = (btn as HTMLElement).dataset.lv as QuizLevel;
        renderControls();
        configure();
      });
    });
  };

  renderControls();
  configure();

  const onResize = () => {
    sheet.resize();
    keyboard.configure({
      range: QUIZ_POOLS[level].range,
      twoHandSong: false,
      layoutOverride: 'single',
      showSolfege: true,
      showRainbowColors: true,
      viewportWidth: kbEl.clientWidth || window.innerWidth,
    });
  };
  window.addEventListener('resize', onResize);

  let rafId = 0;
  const loop = (now: number) => {
    sheet.render(null, { showSolfege: false, showFingers: false, showRainbowColors: true }, now);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    keyboard.destroy();
    sheet.destroy();
    audio.stopAll();
  };
}
