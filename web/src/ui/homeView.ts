import { BUILTIN_LESSONS } from '../data/lessons';
import type { InteractiveLesson, Song, StageNumber } from '../types/music';
import type { SongProgress } from '../types/progress';
import { escapeHtml } from './escapeHtml';

const STAGE_META: Record<StageNumber, { label: string; desc: string }> = {
  1: { label: '1단계 · 도레미 첫걸음', desc: '오른손 5음 자리와 첫 동요' },
  2: { label: '2단계 · 한 옥타브와 리듬', desc: '높은 도까지 & 다양한 박자' },
  3: { label: '3단계 · 검은 건반 & 팝', desc: '# / ♭, 손가락 돌리기, 팝 리듬' },
  4: { label: '4단계 · 왼손과 양손 합주', desc: '낮은음자리표 대보표 & 명곡' },
};

export interface HomeViewProps {
  songs: Song[];
  progressMap: Record<string, SongProgress>;
  selectedStage: StageNumber;
  onSelectStage: (stage: StageNumber) => void;
  onStartSong: (song: Song) => void;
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

  // Suggest next unplayed or first song
  const recommended =
    songs.find((s) => s.category !== 'custom' && (progressMap[s.id]?.bestStars ?? 0) === 0) ?? songs[0];

  container.innerHTML = '';
  const scroll = document.createElement('div');
  scroll.className = 'view-scroll';

  // Hero Banner
  const hero = document.createElement('section');
  hero.className = 'hero-banner';
  hero.innerHTML = `
    <div>
      <h1>안녕! 오늘도 톡톡 피아노 쳐볼까? 🎹</h1>
      <p>화면 위 악보를 보며 아래 건반을 따라 누르면 도레미부터 양손 합주까지 금방 늘어요.</p>
    </div>
    <button class="btn-primary" id="hero-start-btn">▶ 바로 연습하기</button>
  `;
  hero.querySelector('#hero-start-btn')?.addEventListener('click', () => {
    if (recommended) props.onStartSong(recommended);
  });
  scroll.appendChild(hero);

  // Stage Tabs
  const tabs = document.createElement('div');
  tabs.className = 'stage-tabs';
  ([1, 2, 3, 4] as StageNumber[]).forEach((st) => {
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

  // Interactive Lesson Banner for this stage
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
          <span class="badge-soft">${handTag} · ${escapeHtml(song.timeSignature)}</span>
          <span class="stars">${renderStars(prog?.bestStars ?? 0)}</span>
        </div>
        <h4 style="margin-top:8px">${escapeHtml(song.title)}</h4>
        <p>${escapeHtml(song.subtitle)}</p>
      </div>
      <div class="song-meta">
        <span style="color:var(--text-soft)">${escapeHtml(song.composer ?? '')}</span>
        <span style="color:var(--accent-r);font-family:'Jua',sans-serif">연습하기 →</span>
      </div>
    `;
    card.addEventListener('click', () => props.onStartSong(song));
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
          <span style="color:var(--text-soft)">${song.notes.length}개 음표</span>
          <span style="color:var(--accent-r);font-family:'Jua',sans-serif">연습하기 →</span>
        </div>
      `;
      card.addEventListener('click', () => props.onStartSong(song));
      cGrid.appendChild(card);
    }
    scroll.appendChild(cGrid);
  }

  container.appendChild(scroll);
}
