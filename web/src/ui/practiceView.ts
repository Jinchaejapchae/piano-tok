import type { AudioBackend } from '../audio/types';
import { LessonRunner } from '../engine/lessonRunner';
import { PracticeEngine } from '../engine/practiceEngine';
import { attachPcKeyboard, attachWebMidi } from '../input/keyboardMidi';
import { PianoKeyboard } from '../input/pianoKeyboard';
import { SheetRenderer } from '../notation/sheetRenderer';
import { WaterfallRenderer } from '../notation/waterfallRenderer';
import type { PianoTokStore } from '../storage/store';
import type { InteractiveLesson, Song } from '../types/music';
import type { HandMode, PracticeMode, PracticeViewMode, VoicePreset } from '../types/progress';
import { escapeHtml } from './escapeHtml';

export interface PracticeViewProps {
  song: Song;
  lesson?: InteractiveLesson;
  initialMode?: PracticeMode;
  audio: AudioBackend;
  store: PianoTokStore;
  onExit: () => void;
  onStartFollowUpSong?: (songId: string) => void;
}

export function mountPracticeView(container: HTMLElement, props: PracticeViewProps): () => void {
  const { song, lesson, audio, store } = props;
  let settings = store.getSettings();
  let mode: PracticeMode = props.initialMode ?? 'wait';
  let handMode: HandMode = song.clefMode === 'grand' ? 'both' : 'R';
  let inLesson = Boolean(lesson);
  let completionShown = false;

  const engine = new PracticeEngine(audio);
  const lessonRunner = new LessonRunner();
  if (lesson) {
    lessonRunner.load(lesson);
  }
  const sheet = new SheetRenderer();
  const waterfall = new WaterfallRenderer();

  container.innerHTML = `
    <div class="practice-screen">
      <div class="rotate-hint">📱 태블릿이나 휴대폰을 가로로 돌리면 폭포수 음표와 건반이 훨씬 넓어져요!</div>
      <header class="practice-topbar">
        <div class="practice-title-group">
          <button class="btn-secondary" id="pt-back">← 홈</button>
          <div>
            <strong class="font-title" style="font-size:1.05rem">${escapeHtml(lesson ? lesson.title : song.title)}</strong>
            <span class="badge-soft" style="margin-left:6px">${song.stage === 5 ? '🔥 마스터' : `${song.stage}단계`}</span>
          </div>
        </div>
        <div class="practice-controls" id="pt-controls"></div>
      </header>
      <div class="practice-visuals mode-${settings.viewMode}" id="pt-visuals">
        <section class="sheet-stage" id="pt-sheet-stage">
          <canvas class="sheet-canvas" id="pt-sheet-canvas"></canvas>
        </section>
        <section class="waterfall-stage" id="pt-wf-stage">
          <canvas class="waterfall-canvas" id="pt-wf-canvas"></canvas>
        </section>
      </div>
      <section class="keyboard-stage" id="pt-kb-stage"></section>
    </div>
  `;

  const controlsEl = container.querySelector('#pt-controls') as HTMLElement;
  const visualsEl = container.querySelector('#pt-visuals') as HTMLElement;
  const sheetStage = container.querySelector('#pt-sheet-stage') as HTMLElement;
  const canvas = container.querySelector('#pt-sheet-canvas') as HTMLCanvasElement;
  const wfCanvas = container.querySelector('#pt-wf-canvas') as HTMLCanvasElement;
  const kbStage = container.querySelector('#pt-kb-stage') as HTMLElement;

  container.querySelector('#pt-back')?.addEventListener('click', () => {
    audio.stopAll();
    props.onExit();
  });

  const handlePress = (midi: number, voiceId: string, velocity = 0.88) => {
    void audio.unlock();
    audio.noteOn(midi, velocity, voiceId);
    keyboard.setPressed(midi, true);
    waterfall.setUserPressed(midi, true);

    if (inLesson && lesson) {
      const res = lessonRunner.handleKeyPress(midi);
      if (res.accepted) {
        audio.playFeedback('sparkle');
        waterfall.spawnKeyBurst(midi, '#FFD166');
      }
      renderLessonOverlay();
      updateKeyboardGuidance();
      return;
    }

    const judge = engine.handleNoteOn(midi, performance.now());
    if (judge.outcome === 'hit' || judge.outcome === 'perfect' || judge.outcome === 'good') {
      sheet.triggerHitSparkle(judge.matchedNoteIds);
      waterfall.spawnKeyBurst(midi, '#FFD166');
    } else if (judge.outcome === 'wrong') {
      sheet.triggerWrongShake(performance.now());
    }
    updateKeyboardGuidance();
    checkCompletion();
  };

  const handleRelease = (midi: number, voiceId: string) => {
    audio.noteOff(midi, voiceId);
    keyboard.setPressed(midi, false);
    waterfall.setUserPressed(midi, false);
  };

  const keyboard = new PianoKeyboard({
    onNoteOn: (midi, voiceId) => handlePress(midi, voiceId, 0.88),
    onNoteOff: (midi, voiceId) => handleRelease(midi, voiceId),
  });
  keyboard.mount(kbStage);
  sheet.mount(canvas);
  sheet.setSong(song);
  waterfall.mount(wfCanvas);

  const detachPc = attachPcKeyboard({
    onNoteOn: (midi, vel, id) => handlePress(midi, id, vel),
    onNoteOff: (midi, id) => handleRelease(midi, id),
  });

  let disconnectMidi = () => {};
  void attachWebMidi({
    onNoteOn: (midi, vel, id) => handlePress(midi, id, vel),
    onNoteOff: (midi, id) => handleRelease(midi, id),
  }).then((m) => {
    disconnectMidi = m.disconnect;
  });

  const applyViewModeClass = () => {
    const effectiveMode: PracticeViewMode = inLesson ? 'sheet' : settings.viewMode;
    visualsEl.className = `practice-visuals mode-${effectiveMode}`;
    sheet.resize();
    waterfall.resize();
  };

  const configureKeyboard = () => {
    const range = inLesson && lesson ? lesson.keyboardRange : song.keyboardRange;
    // Keep keyboard 1-row when waterfall is visible so falling note columns align 1:1 with keys
    const effectiveLayout =
      !inLesson && settings.viewMode !== 'sheet' ? 'single' : settings.keyboardLayout;
    keyboard.configure({
      range,
      twoHandSong: !inLesson && song.clefMode === 'grand',
      layoutOverride: effectiveLayout,
      showSolfege: settings.showSolfege,
      showRainbowColors: settings.showRainbowColors,
      viewportWidth: kbStage.clientWidth || window.innerWidth,
    });
    waterfall.setSongAndRange(song, keyboard.getRange());
    updateKeyboardGuidance();
  };

  const updateKeyboardGuidance = () => {
    if (inLesson && lesson) {
      const st = lessonRunner.getState();
      const targets =
        st.nextExpectedMidi !== null
          ? [{ midi: st.nextExpectedMidi, hand: (st.nextExpectedMidi < 60 ? 'L' : 'R') as 'R' | 'L' }]
          : (st.currentStep.highlightMidis ?? []).map((m) => ({
              midi: m,
              hand: (m < 60 ? 'L' : 'R') as 'R' | 'L',
            }));
      keyboard.setGuidance(targets);
      return;
    }

    const snap = engine.getSnapshot();
    if (mode === 'listen') {
      keyboard.setGuidance([]);
      return;
    }
    keyboard.setGuidance(
      snap.targetNotes.map((n) => ({
        midi: n.midi,
        hand: n.hand,
        finger: settings.showFingers ? n.finger : undefined,
      }))
    );
  };

  const reloadEngine = () => {
    completionShown = false;
    keyboard.setAutoPressed([]);
    engine.loadSong(song, { mode, handMode, tempoScale: settings.tempoScale });
    engine.start(performance.now());
    sheet.setSong(song);
    waterfall.setSongAndRange(song, keyboard.getRange());
    updateKeyboardGuidance();
  };

  const renderControls = () => {
    if (inLesson) {
      controlsEl.innerHTML = `<span class="badge-soft">기초 레슨 진행 중</span>`;
      return;
    }

    const speedLabel = settings.tempoScale <= 0.7 ? '느리게' : settings.tempoScale >= 0.98 ? '보통' : '조금 느리게';
    const voiceLabel: Record<VoicePreset, string> = {
      piano: '🎹 피아노',
      musicbox: '🎵 오르골',
      epiano: '✨ 일렉',
    };
    const viewLabel: Record<PracticeViewMode, string> = {
      both: '🌈 폭포수+악보',
      waterfall: '✨ 폭포수만',
      sheet: '🎼 악보만',
    };

    controlsEl.innerHTML = `
      <button class="ctrl-chip ${mode === 'wait' ? 'active' : ''}" data-mode="wait">따라치기</button>
      <button class="ctrl-chip ${mode === 'rhythm' ? 'active' : ''}" data-mode="rhythm">박자연습</button>
      <button class="ctrl-chip ${mode === 'listen' ? 'active' : ''}" data-mode="listen">▶ 들어보기</button>
      ${
        song.clefMode === 'grand'
          ? `
        <button class="ctrl-chip ${handMode === 'R' ? 'active' : ''}" data-hand="R">오른손</button>
        <button class="ctrl-chip ${handMode === 'L' ? 'active-l' : ''}" data-hand="L">왼손</button>
        <button class="ctrl-chip ${handMode === 'both' ? 'active' : ''}" data-hand="both">양손</button>
      `
          : ''
      }
      <button class="ctrl-chip active-l" id="pt-view">${viewLabel[settings.viewMode]}</button>
      <button class="ctrl-chip" id="pt-speed">속도: ${speedLabel}</button>
      <button class="ctrl-chip ${settings.showSolfege ? 'active' : ''}" id="pt-solfege">계이름</button>
      <button class="ctrl-chip ${settings.showFingers ? 'active' : ''}" id="pt-fingers">손가락</button>
      <button class="ctrl-chip" id="pt-voice">${voiceLabel[settings.voicePreset]}</button>
      <button class="ctrl-chip" id="pt-restart">↺ 처음부터</button>
    `;

    controlsEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        void audio.unlock();
        mode = (btn as HTMLElement).dataset.mode as PracticeMode;
        reloadEngine();
        renderControls();
      });
    });

    controlsEl.querySelectorAll('[data-hand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handMode = (btn as HTMLElement).dataset.hand as HandMode;
        reloadEngine();
        renderControls();
      });
    });

    controlsEl.querySelector('#pt-view')?.addEventListener('click', () => {
      const order: PracticeViewMode[] = ['both', 'waterfall', 'sheet'];
      const next = order[(order.indexOf(settings.viewMode) + 1) % order.length];
      settings = store.saveSettings({ viewMode: next });
      applyViewModeClass();
      configureKeyboard();
      renderControls();
    });

    controlsEl.querySelector('#pt-speed')?.addEventListener('click', () => {
      const next = settings.tempoScale <= 0.7 ? 0.85 : settings.tempoScale < 0.98 ? 1.0 : 0.65;
      settings = store.saveSettings({ tempoScale: next });
      reloadEngine();
      renderControls();
    });

    controlsEl.querySelector('#pt-solfege')?.addEventListener('click', () => {
      settings = store.saveSettings({ showSolfege: !settings.showSolfege });
      configureKeyboard();
      renderControls();
    });

    controlsEl.querySelector('#pt-fingers')?.addEventListener('click', () => {
      settings = store.saveSettings({ showFingers: !settings.showFingers });
      updateKeyboardGuidance();
      renderControls();
    });

    controlsEl.querySelector('#pt-voice')?.addEventListener('click', () => {
      const order: VoicePreset[] = ['piano', 'musicbox', 'epiano'];
      const next = order[(order.indexOf(settings.voicePreset) + 1) % order.length];
      settings = store.saveSettings({ voicePreset: next });
      audio.setPreset(next);
      renderControls();
    });

    controlsEl.querySelector('#pt-restart')?.addEventListener('click', () => {
      void audio.unlock();
      reloadEngine();
    });
  };

  let lessonBannerEl: HTMLElement | null = null;
  const renderLessonOverlay = () => {
    lessonBannerEl?.remove();
    lessonBannerEl = null;
    if (!inLesson || !lesson) return;

    const st = lessonRunner.getState();
    const banner = document.createElement('div');
    banner.className = 'lesson-banner';
    const progressText =
      st.currentStep.kind === 'key-drill'
        ? `<span class="badge-soft" style="margin-left:8px">미션 ${st.drillProgress} / ${st.drillTotal}</span>`
        : '';

    banner.innerHTML = `
      <div>
        <div style="margin-bottom:6px">
          <span class="badge-soft">${st.stepIndex + 1} / ${st.totalSteps} 단계</span>
          ${progressText}
        </div>
        <h2>${escapeHtml(st.currentStep.title)}</h2>
        <p>${escapeHtml(st.currentStep.description)}</p>
        ${st.currentStep.tip ? `<p style="color:#7A56B8;margin-top:6px">💡 ${escapeHtml(st.currentStep.tip)}</p>` : ''}
      </div>
      <div class="lesson-actions">
        <button class="btn-secondary" id="ls-prev" ${st.stepIndex === 0 ? 'disabled' : ''}>← 이전</button>
        <button class="btn-primary" id="ls-next" ${!st.stepCompleted ? 'disabled style="opacity:0.5"' : ''}>
          ${st.isLastStep ? '🎵 확인 곡 치러 가기!' : '다음 →'}
        </button>
      </div>
    `;

    banner.querySelector('#ls-prev')?.addEventListener('click', () => {
      lessonRunner.prev();
      renderLessonOverlay();
      updateKeyboardGuidance();
    });

    banner.querySelector('#ls-next')?.addEventListener('click', () => {
      if (!st.stepCompleted) return;
      if (st.isLastStep) {
        inLesson = false;
        lessonBannerEl?.remove();
        lessonBannerEl = null;
        if (props.onStartFollowUpSong) {
          props.onStartFollowUpSong(lesson.followUpSongId);
        } else {
          applyViewModeClass();
          configureKeyboard();
          reloadEngine();
          renderControls();
        }
      } else {
        lessonRunner.next();
        renderLessonOverlay();
        updateKeyboardGuidance();
      }
    });

    sheetStage.appendChild(banner);
    lessonBannerEl = banner;
  };

  let modalEl: HTMLElement | null = null;
  const checkCompletion = () => {
    const snap = engine.getSnapshot();
    if (!snap.completed || completionShown) return;
    completionShown = true;

    if (mode === 'listen') {
      modalEl = document.createElement('div');
      modalEl.className = 'modal-backdrop';
      modalEl.innerHTML = `
        <div class="modal-card">
          <h2 style="margin:0 0 10px">🎵 ${escapeHtml(song.title)} 감상 완료!</h2>
          <p style="margin:0 0 18px;color:var(--text-soft)">건반이 움직이는 걸 잘 봤나요? 이제 직접 따라쳐 볼까요?</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="btn-secondary" id="md-again">↺ 다시 듣기</button>
            <button class="btn-primary" id="md-try">🎹 지금 따라치기!</button>
          </div>
        </div>
      `;
      modalEl.querySelector('#md-again')?.addEventListener('click', () => {
        modalEl?.remove();
        modalEl = null;
        reloadEngine();
      });
      modalEl.querySelector('#md-try')?.addEventListener('click', () => {
        modalEl?.remove();
        modalEl = null;
        mode = 'wait';
        reloadEngine();
        renderControls();
      });
      document.body.appendChild(modalEl);
      return;
    }

    const stars = (snap.stars || 1) as 1 | 2 | 3;
    store.recordSongResult(song.id, stars, snap.accuracy);

    const cheers =
      stars === 3
        ? '완벽해요! 정말 멋진 피아니스트예요! 🌟'
        : stars === 2
          ? '아주 잘했어요! 한 번 더 치면 별 3개도 거뜬해요! 🎵'
          : '끝까지 완주했어요! 매일 연습 도장 꾹 찍어드렸어요! 💛';

    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card">
        <h2 style="margin:0">${escapeHtml(song.title)} 완주!</h2>
        <div class="modal-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <p style="margin:0 0 18px;color:var(--text-soft)">${cheers}<br/>정확도 ${snap.accuracy}% · 최고 ${snap.maxCombo} 콤보 · 오늘 도장 적립!</p>
        <div style="display:flex;gap:10px;justify-content:center">
          <button class="btn-secondary" id="md-again">↺ 한 번 더</button>
          <button class="btn-primary" id="md-home">홈으로</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#md-again')?.addEventListener('click', () => {
      modalEl?.remove();
      modalEl = null;
      reloadEngine();
    });
    modalEl.querySelector('#md-home')?.addEventListener('click', () => {
      modalEl?.remove();
      modalEl = null;
      props.onExit();
    });
    document.body.appendChild(modalEl);
  };

  // Init
  audio.setPreset(settings.voicePreset);
  applyViewModeClass();
  configureKeyboard();
  if (!inLesson) {
    reloadEngine();
  } else {
    renderLessonOverlay();
  }
  renderControls();

  const onResize = () => {
    sheet.resize();
    waterfall.resize();
    configureKeyboard();
  };
  window.addEventListener('resize', onResize);

  let rafId = 0;
  const loop = (now: number) => {
    if (!inLesson) {
      const snap = engine.tick(now);
      keyboard.setAutoPressed(snap.activeAutoNotes);
      if (settings.viewMode !== 'waterfall') {
        sheet.render(
          snap,
          {
            showSolfege: settings.showSolfege,
            showFingers: settings.showFingers,
            showRainbowColors: settings.showRainbowColors,
          },
          now
        );
      }
      if (settings.viewMode !== 'sheet') {
        waterfall.render(
          snap,
          {
            showSolfege: settings.showSolfege,
            showFingers: settings.showFingers,
            showRainbowColors: settings.showRainbowColors,
          },
          now
        );
      }
      if (snap.completed && !completionShown) {
        checkCompletion();
      }
    } else {
      sheet.render(
        null,
        {
          showSolfege: settings.showSolfege,
          showFingers: settings.showFingers,
          showRainbowColors: settings.showRainbowColors,
        },
        now
      );
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    detachPc();
    disconnectMidi();
    keyboard.destroy();
    sheet.destroy();
    waterfall.destroy();
    modalEl?.remove();
    audio.stopAll();
  };
}
