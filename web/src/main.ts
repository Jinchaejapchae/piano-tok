import './styles/theme.css';
import { WebAudioPianoSynth } from './audio/webAudioSynth';
import { loadBundledPrivateSongs } from './data/privateLoader';
import { BUILTIN_SONGS } from './data/songs';
import { PianoTokStore } from './storage/store';
import type { InteractiveLesson, Song, StageNumber } from './types/music';
import type { PracticeMode } from './types/progress';
import { mountFreePlayView } from './ui/freePlayView';
import { renderHomeView } from './ui/homeView';
import { renderMySongsView } from './ui/mySongsView';
import { mountPracticeView } from './ui/practiceView';
import { mountQuizView } from './ui/quizView';
import { renderStampView } from './ui/stampView';

type TabId = 'home' | 'free' | 'quiz' | 'stamps' | 'mysongs';

const audio = new WebAudioPianoSynth();
const store = new PianoTokStore();

let activeTab: TabId = 'home';
let selectedStage: StageNumber = 1;
let activePractice: { song: Song; lesson?: InteractiveLesson; initialMode?: PracticeMode } | null = null;
let unmountView: (() => void) | null = null;

function getAllSongs(): Song[] {
  const bundledPrivate = loadBundledPrivateSongs();
  const custom = store.getCustomSongs();
  const seen = new Set<string>();
  const out: Song[] = [];
  for (const s of [...BUILTIN_SONGS, ...bundledPrivate, ...custom]) {
    if (!seen.has(s.id)) {
      seen.add(s.id);
      out.push(s);
    }
  }
  return out;
}

function renderApp(): void {
  if (unmountView) {
    unmountView();
    unmountView = null;
  }

  const root = document.getElementById('app');
  if (!root) return;

  if (activePractice) {
    unmountView = mountPracticeView(root, {
      song: activePractice.song,
      lesson: activePractice.lesson,
      initialMode: activePractice.initialMode,
      audio,
      store,
      onExit: () => {
        activePractice = null;
        renderApp();
      },
      onStartFollowUpSong: (songId) => {
        const nextSong = getAllSongs().find((s) => s.id === songId);
        activePractice = nextSong ? { song: nextSong } : null;
        renderApp();
      },
    });
    return;
  }

  const streak = store.getStreak();
  root.innerHTML = `
    <div class="app-shell">
      <nav class="top-nav">
        <div class="brand" id="pt-brand">
          <img class="brand-icon" src="./icons/icon.svg" alt="피아노톡" />
          <span class="font-title">피아노톡</span>
        </div>
        <div class="nav-tabs">
          <button class="nav-btn ${activeTab === 'home' ? 'active' : ''}" data-tab="home">🏠 레슨·곡</button>
          <button class="nav-btn ${activeTab === 'free' ? 'active' : ''}" data-tab="free">🎹 자유 피아노</button>
          <button class="nav-btn ${activeTab === 'quiz' ? 'active' : ''}" data-tab="quiz">⭐ 계이름 퀴즈</button>
          <button class="nav-btn ${activeTab === 'stamps' ? 'active' : ''}" data-tab="stamps">📅 도장판</button>
          <button class="nav-btn ${activeTab === 'mysongs' ? 'active' : ''}" data-tab="mysongs">🎵 우리 집 노래함</button>
        </div>
        <div class="streak-pill">🔥 연속 ${streak}일</div>
      </nav>
      <main id="pt-main" style="flex:1;display:flex;flex-direction:column;min-height:0"></main>
    </div>
  `;

  root.querySelector('#pt-brand')?.addEventListener('click', () => {
    activeTab = 'home';
    renderApp();
  });

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = (btn as HTMLElement).dataset.tab as TabId;
      renderApp();
    });
  });

  const main = root.querySelector('#pt-main') as HTMLElement;
  const allSongs = getAllSongs();

  if (activeTab === 'home') {
    renderHomeView(main, {
      songs: allSongs,
      progressMap: store.getAllProgress(),
      selectedStage,
      onSelectStage: (st) => {
        selectedStage = st;
        renderApp();
      },
      onStartSong: (song, initialMode) => {
        activePractice = { song, initialMode };
        renderApp();
      },
      onStartLesson: (lesson) => {
        const followUp = allSongs.find((s) => s.id === lesson.followUpSongId) ?? allSongs[0];
        activePractice = { song: followUp, lesson };
        renderApp();
      },
    });
  } else if (activeTab === 'free') {
    unmountView = mountFreePlayView(main, audio);
  } else if (activeTab === 'quiz') {
    unmountView = mountQuizView(main, audio);
  } else if (activeTab === 'stamps') {
    renderStampView(main, store);
  } else if (activeTab === 'mysongs') {
    renderMySongsView(main, {
      store,
      onPlaySong: (song) => {
        activePractice = { song };
        renderApp();
      },
      onSongsChanged: () => {},
    });
  }
}

// Unlock/resume Web Audio on pointer gestures (handles iOS Safari suspended & interrupted states)
window.addEventListener(
  'pointerdown',
  () => {
    void audio.unlock();
  },
  { passive: true }
);

// Register offline PWA Service Worker on HTTPS/localhost
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration errors in local WebView wrappers
    });
  });
}

renderApp();
