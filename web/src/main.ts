import './styles/theme.css';
import { WebAudioPianoSynth } from './audio/webAudioSynth';
import { loadBundledPrivateSongs } from './data/privateLoader';
import { BUILTIN_SONGS } from './data/songs';
import { PianoTokStore } from './storage/store';
import { syncFromGoogleDrive } from './sync/driveSync';
import type { InteractiveLesson, Song, StageNumber } from './types/music';
import type { PracticeMode } from './types/progress';
import { escapeHtml } from './ui/escapeHtml';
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
let updateNotice: { label: string; actionLabel: string; onAction: () => void } | null = null;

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

function showAppUpdateNotice(info: { version: string; apkUrl?: string; windowsUrl?: string }): void {
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const downloadUrl = isAndroid ? info.apkUrl : isWindows ? info.windowsUrl : undefined;

  updateNotice = {
    label: `✨ 피아노톡 새 버전 (v${info.version})이 올라왔어요!`,
    actionLabel: downloadUrl ? '⬇ 새 버전 받기' : '🔄 지금 업데이트',
    onAction: () => {
      if (downloadUrl) {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        window.location.reload();
      }
    },
  };
  if (!activePractice) renderApp();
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
      ${
        updateNotice
          ? `<div class="update-banner" id="pt-update-banner">
               <span>${escapeHtml(updateNotice.label)}</span>
               <div style="display:flex;gap:6px">
                 <button class="btn-primary" id="pt-upd-act" style="padding:5px 12px;font-size:0.86rem">${escapeHtml(updateNotice.actionLabel)}</button>
                 <button class="btn-secondary" id="pt-upd-close" style="padding:5px 10px;font-size:0.82rem">닫기</button>
               </div>
             </div>`
          : ''
      }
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

  root.querySelector('#pt-upd-act')?.addEventListener('click', () => updateNotice?.onAction());
  root.querySelector('#pt-upd-close')?.addEventListener('click', () => {
    updateNotice = null;
    renderApp();
  });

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
      onPlaySong: (song, initialMode) => {
        activePractice = { song, initialMode };
        renderApp();
      },
      onSongsChanged: () => {},
      onAppUpdateFound: showAppUpdateNotice,
    });
  }
}

// Auto-sync Google Drive songs & check app version in background on startup
async function runStartupDriveSync(): Promise<void> {
  const cfg = store.getDriveConfig();
  if (!cfg.endpointUrl.trim() || !cfg.autoSyncOnStart) return;
  const res = await syncFromGoogleDrive(cfg, store.getCustomSongs());
  if (!res.ok) return;

  store.replaceCustomSongs(res.songs);
  store.saveDriveConfig({ lastSyncedAt: new Date().toISOString() });

  if (res.hasAppUpdate) {
    showAppUpdateNotice({
      version: res.latestVersion,
      apkUrl: res.apkUrl,
      windowsUrl: res.windowsUrl,
    });
  } else if (res.added > 0 || res.updated > 0 || res.removed > 0) {
    updateNotice = {
      label: `☁️ 구글 드라이브 동기화 완료! (새 곡 +${res.added}, 수정 ${res.updated}, 삭제 ${res.removed})`,
      actionLabel: '노래함 보기',
      onAction: () => {
        updateNotice = null;
        activeTab = 'mysongs';
        renderApp();
      },
    };
    if (!activePractice) renderApp();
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

// Register offline PWA Service Worker and notify on new PWA update
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              updateNotice = {
                label: '✨ 피아노톡 새 버전이 준비됐어요!',
                actionLabel: '🔄 지금 새로고침',
                onAction: () => window.location.reload(),
              };
              if (!activePractice) renderApp();
            }
          });
        });
      })
      .catch(() => {
        // Ignore SW registration errors in local WebView wrappers
      });
  });
}

renderApp();
void runStartupDriveSync();
