import type { PianoTokStore } from '../storage/store';

const STICKER_EMOJI: Record<string, string> = {
  star: '⭐',
  cat: '🐱',
  ribbon: '🎀',
  music: '🎵',
  heart: '💖',
  crown: '👑',
  flower: '🌸',
};

export function renderStampView(container: HTMLElement, store: PianoTokStore): void {
  const stamps = store.getStamps();
  const stampByDate = new Map(stamps.map((s) => [s.date, s]));
  const streak = store.getStreak();
  const allProgress = Object.values(store.getAllProgress());
  const totalStars = allProgress.reduce((sum, p) => sum + p.bestStars, 0);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();

  container.innerHTML = '';
  const scroll = document.createElement('div');
  scroll.className = 'view-scroll';

  scroll.innerHTML = `
    <div class="panel-card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div>
        <h2 style="margin:0 0 4px">📅 ${year}년 ${month + 1}월 연습 도장판</h2>
        <p style="margin:0;color:var(--text-soft)">하루에 한 곡만 완주해도 귀여운 도장이 꾹 찍혀요!</p>
      </div>
      <div style="display:flex;gap:10px">
        <span class="streak-pill">🔥 연속 ${streak}일</span>
        <span class="streak-pill">⭐ 모은 별 ${totalStars}개</span>
      </div>
    </div>
    <div class="panel-card">
      <div class="stamp-grid" id="stamp-grid"></div>
    </div>
  `;

  const grid = scroll.querySelector('#stamp-grid') as HTMLElement;
  ['일', '월', '화', '수', '목', '금', '토'].forEach((wd) => {
    const h = document.createElement('div');
    h.style.textAlign = 'center';
    h.style.fontFamily = "'Jua', sans-serif";
    h.style.color = 'var(--text-soft)';
    h.textContent = wd;
    grid.appendChild(h);
  });

  for (let i = 0; i < firstWeekday; i++) {
    grid.appendChild(document.createElement('div'));
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const rec = stampByDate.get(key);
    const cell = document.createElement('div');
    cell.className = `stamp-cell ${rec ? 'stamped' : ''}`;
    cell.innerHTML = `
      <div style="font-size:0.78rem;color:var(--text-soft)">${d}</div>
      <div style="font-size:1.35rem">${rec ? (STICKER_EMOJI[rec.stickerId] ?? '⭐') : ''}</div>
    `;
    grid.appendChild(cell);
  }

  container.appendChild(scroll);
}
