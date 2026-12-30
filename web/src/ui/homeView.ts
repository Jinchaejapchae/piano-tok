import { BUILTIN_LESSONS } from '../data/lessons';
import type { InteractiveLesson, Song, StageNumber } from '../types/music';
import type { PracticeMode, SongProgress } from '../types/progress';
import { escapeHtml } from './escapeHtml';

const STAGE_META: Record<StageNumber, { label: string; desc: string }> = {
  1: { label: '1단계 · 도레미 첫걸음', desc: '오른손 5음 자리와 첫 동요' },
  2: { label: '2단계 · 한 옥타브와 리듬', desc: '높은 도까지 & 다양한 박자' },
  3: { label: '3단계 · 검은 건반 & 팝', desc: '# / ♭, 손가락 돌리기, 팝 리듬' },
  4: { label: '4단계 · 왼손과 양손 합주', desc: '낮은음자리표 대보표 & 명곡' },
  5: { label: '🔥 5단계 · 도전! 마스터곡', desc: '화려한 16분음표 · 고난도 양손 연주' },
};

export interface HomeViewProps {
  songs: Song[];
  progressMap: Record<string, SongProgress>;
  selectedStage: StageNumber;
  onSelectStage: (stage: StageNumber) => void;
  onStartSong: (song: Song, initialMode?: PracticeMode) => void;
  onStartLesson: (lesson: InteractiveLesson) => void;
}

function renderStars(count: number): string {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

export function renderHomeView(container: HTMLElement, props: HomeViewProps): void {
  const { songs, progressMap, selectedStage } = props;
  const stageSongs = songs.filter((s) => s.stage === selectedStage && s.category !== 'custom');
  const stageLesson = BUILTIN_LESSONS.find((l) => l.stage === selectedStage);
  const customSongs = songs.filter((s) => s.category === 'custom');

  const recommended =
    songs.find((s) => s.category !== 'custom' && (progressMap[s.id]?.bestStars ?? 0) === 0) ?? songs[0];
  const showcaseSong = songs.find((s) => s.id === 's5-turkish-march') ?? songs[songs.length - 1];

  container.innerHTML = '';
  const scroll = document.createElement('div');
  scroll.className = 'view-scroll';

  // Hero Banner
  const hero = document.createElement('section');
  hero.className = 'hero-banner';
  hero.innerHTML = `
    <div>
      <h1>안녕! 오늘도 톡톡 피아노 쳐볼까? 🎹</h1>
      <p>빛나는 음표 폭포수와 악보를 보며 건반을 따라 누르면 도레미부터 마스터곡까지 금방 늘어요!</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn-secondary" id="hero-demo-btn">🔥 화려한 자동연주 구경하기</button>
      <button class="btn-primary" id="hero-start-btn">▶ 바로 연습하기</button>
    </div>
  `;
  hero.querySelector('#hero-start-btn')?.addEventListener('click', () => {
    if (recommended) props.onStartSong(recommended, 'wait');
  });
  hero.querySelector('#hero-demo-btn')?.addEventListener('click', () => {
    if (showcaseSong) props.onStartSong(showcaseSong, 'listen');
  });
  scroll.appendChild(hero);

  // Stage Tabs (1..5)
  const tabs = document.createElement('div');
  tabs.className = 'stage-tabs';
  ([1, 2, 3, 4, 5] as StageNumber[]).forEach((st) => {
    const btn = document.createElement('button');
    btn.className = `stage-tab ${st === selectedStage ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="st-num">${STAGE_META[st].label}</div>
      <div class="st-title">${STAGE_META[st].desc}</div>
    `;
    btn.addEventListener('click', () => props.onSelectStage(st));
    tabs.appendChild(btn);
  });
  scroll.appendChild(tabs);

  // Interactive Lesson Banner for stages 1..4
  if (stageLesson) {
    const lessonEl = document.createElement('div');
    lessonEl.className = 'lesson-card';
    lessonEl.innerHTML = `
      <div>
        <span class="badge-soft">✨ 인터랙티브 기초 레슨</span>
        <h3>${escapeHtml(stageLesson.title)}</h3>
        <p>${escapeHtml(stageLesson.subtitle)}</p>
      </div>
      <button class="btn-primary">레슨 시작</button>
    `;
    lessonEl.querySelector('button')?.addEventListener('click', () => props.onStartLesson(stageLesson));
    scroll.appendChild(lessonEl);
  } else if (selectedStage === 5) {
    const masterBanner = document.createElement('div');
    masterBanner.className = 'lesson-card';
    masterBanner.style.background = 'linear-gradient(110deg, #2D2144, #4D2E5E)';
    masterBanner.style.borderColor = '#FF7A90';
    masterBanner.style.color = '#FFFDF8';
    masterBanner.innerHTML = `
      <div>
        <span class="badge-soft" style="background:#FF7A90;color:#fff">🔥 마스터 챌린지 · 폭포수 자동연주 추천</span>
        <h3 style="color:#FFD166">어려운 명곡도 '들어보기'로 건반 눌림부터 구경해 보세요!</h3>
        <p style="color:#F0E6F7">느리게(65%) 속도로 맞추고 오른손부터 따라치면 초등학생도 터키 행진곡과 캐논에 도전할 수 있어요.</p>
      </div>
    `;
    scroll.appendChild(masterBanner);
  }

  // Stage Songs Grid
  const grid = document.createElement('div');
  grid.className = 'song-grid';
  for (const song of stageSongs) {
    const prog = progressMap[song.id];
    const card = document.createElement('article');
    card.className = 'song-card';
    const handTag = song.clefMode === 'grand' ? '양손 대보표' : '오른손';
    card.innerHTML = `
      <div>
        <div class="song-meta">
          <span class="badge-soft">${handTag} · ${escapeHtml(song.timeSignature)} · ${song.bpm} BPM</span>
          <span class="stars">${renderStars(prog?.bestStars ?? 0)}</span>
        </div>
        <h4 style="margin-top:8px">${escapeHtml(song.title)}</h4>
        <p>${escapeHtml(song.subtitle)}</p>
      </div>
      <div class="song-meta" style="gap:6px">
        <button class="btn-secondary" data-demo style="padding:5px 10px;font-size:0.82rem">▶ 들어보기</button>
        <span style="color:var(--accent-r);font-family:'Jua',sans-serif">따라치기 →</span>
      </div>
    `;
    card.querySelector('[data-demo]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      props.onStartSong(song, 'listen');
    });
    card.addEventListener('click', () => props.onStartSong(song, 'wait'));
    grid.appendChild(card);
  }
  scroll.appendChild(grid);

  // Custom / Local Songs section if present
  if (customSongs.length > 0) {
    const heading = document.createElement('h3');
    heading.style.margin = '24px 0 12px';
    heading.textContent = '🎵 우리 집 노래함 (로컬 전용)';
    scroll.appendChild(heading);

    const cGrid = document.createElement('div');
    cGrid.className = 'song-grid';
    for (const song of customSongs) {
      const prog = progressMap[song.id];
      const card = document.createElement('article');
      card.className = 'song-card';
      card.innerHTML = `
        <div>
          <div class="song-meta">
            <span class="badge-soft">우리 집 노래</span>
            <span class="stars">${renderStars(prog?.bestStars ?? 0)}</span>
          </div>
          <h4 style="margin-top:8px">${escapeHtml(song.title)}</h4>
          <p>${escapeHtml(song.subtitle)}</p>
        </div>
        <div class="song-meta">
          <button class="btn-secondary" data-demo style="padding:5px 10px;font-size:0.82rem">▶ 들어보기</button>
          <span style="color:var(--accent-r);font-family:'Jua',sans-serif">따라치기 →</span>
        </div>
      `;
      card.querySelector('[data-demo]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        props.onStartSong(song, 'listen');
      });
      card.addEventListener('click', () => props.onStartSong(song, 'wait'));
      cGrid.appendChild(card);
    }
    scroll.appendChild(cGrid);
  }

  container.appendChild(scroll);
}
