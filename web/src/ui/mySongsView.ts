import { inspectMidi, parseMidiToSong } from '../parsers/midiParser';
import { parseSolfegeToSong } from '../parsers/solfegeParser';
import { exportSongsToJson, importSongsFromJson } from '../parsers/songJson';
import type { PianoTokStore } from '../storage/store';
import type { KeySignature, Song, TimeSignature } from '../types/music';
import { escapeHtml } from './escapeHtml';

export interface MySongsViewProps {
  store: PianoTokStore;
  onPlaySong: (song: Song) => void;
  onSongsChanged: () => void;
}

export function renderMySongsView(container: HTMLElement, props: MySongsViewProps): void {
  const { store } = props;
  container.innerHTML = '';
  const scroll = document.createElement('div');
  scroll.className = 'view-scroll';

  const customSongs = store.getCustomSongs();

  scroll.innerHTML = `
    <div class="panel-card" style="background:linear-gradient(110deg,#FFF3F7,#F3F8FF)">
      <h2 style="margin:0 0 6px">🎵 우리 집 노래함 (로컬 비공개 전용)</h2>
      <p style="margin:0;color:var(--text-soft)">
        핑크퐁 노래나 아이가 좋아하는 최신 유행곡의 <strong>MIDI(.mid) 파일</strong>을 불러오거나,
        <strong>한글 계이름</strong>으로 직접 적어 이 기기에만 안전하게 저장하고 따라치기 연습을 할 수 있어요.
      </p>
    </div>

    <div class="studio-grid">
      <!-- 1. MIDI Import -->
      <div class="panel-card">
        <h3 style="margin-top:0">📂 MIDI (.mid) 파일 불러오기</h3>
        <label class="form-label" for="ms-midi-title">노래 제목</label>
        <input class="text-input" id="ms-midi-title" placeholder="예: 아기 상어 (우리 집 연습용)" />
        <label class="form-label" for="ms-midi-file">MIDI 파일 선택 (.mid)</label>
        <input class="text-input" type="file" id="ms-midi-file" accept=".mid,.midi" />
        <label class="form-label" for="ms-midi-split">왼손 / 오른손 나눌 기준 음</label>
        <select class="select-input" id="ms-midi-split">
          <option value="60" selected>가운데 도 (C4) 기준 — 추천</option>
          <option value="55">낮은 솔 (G3) 기준</option>
          <option value="0">모두 오른손으로 연습</option>
        </select>
        <div id="ms-midi-msg"></div>
        <button class="btn-primary" id="ms-midi-save" style="margin-top:12px" disabled>악보로 변환해서 저장</button>
      </div>

      <!-- 2. Korean Solfege Editor -->
      <div class="panel-card">
        <h3 style="margin-top:0">✏️ 한글 계이름으로 노래 만들기</h3>
        <label class="form-label" for="ms-sol-title">노래 제목</label>
        <input class="text-input" id="ms-sol-title" placeholder="예: 우리 딸이 좋아하는 노래" />
        <label class="form-label" for="ms-sol-rh">오른손 계이름 (예: 솔 미 미 - | 파 레 레 - | (도레) 미 파)</label>
        <textarea class="text-area" id="ms-sol-rh" placeholder="도 레 미 파 | 솔 솔 솔 - | 라 시 도5 -"></textarea>
        <label class="form-label" for="ms-sol-lh">왼손 계이름 (선택, 비워두면 오른손 곡)</label>
        <input class="text-input" id="ms-sol-lh" placeholder="예: 도3 - 솔3 - | 파3 - 도3 -" />
        <div style="display:flex;gap:8px;margin-top:8px">
          <select class="select-input" id="ms-sol-time">
            <option value="4/4" selected>4/4 박자</option>
            <option value="3/4">3/4 박자</option>
            <option value="2/4">2/4 박자</option>
          </select>
          <select class="select-input" id="ms-sol-key">
            <option value="C" selected>다장조 (C)</option>
            <option value="G">사장조 (G · 파♯)</option>
            <option value="F">바장조 (F · 시♭)</option>
          </select>
        </div>
        <div id="ms-sol-msg"></div>
        <button class="btn-primary" id="ms-sol-save" style="margin-top:12px">계이름 노래 저장하기</button>
      </div>
    </div>

    <!-- 3. Backup / Restore & Saved List -->
    <div class="panel-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <h3 style="margin:0">저장된 우리 집 노래 (${customSongs.length}곡)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-secondary" id="ms-export">⬇ 백업 파일 내보내기 (.pianotok.json)</button>
          <label class="btn-secondary" style="cursor:pointer">
            ⬆ 백업 파일 불러오기
            <input type="file" id="ms-import" accept=".json" style="display:none" />
          </label>
        </div>
      </div>
      <div id="ms-backup-msg"></div>
      <div class="song-grid" id="ms-list"></div>
    </div>
  `;

  // MIDI handler
  let loadedMidiBuffer: ArrayBuffer | null = null;
  const midiTitle = scroll.querySelector('#ms-midi-title') as HTMLInputElement;
  const midiFile = scroll.querySelector('#ms-midi-file') as HTMLInputElement;
  const midiSplit = scroll.querySelector('#ms-midi-split') as HTMLSelectElement;
  const midiMsg = scroll.querySelector('#ms-midi-msg') as HTMLElement;
  const midiSaveBtn = scroll.querySelector('#ms-midi-save') as HTMLButtonElement;

  midiFile.addEventListener('change', async () => {
    const file = midiFile.files?.[0];
    if (!file) return;
    loadedMidiBuffer = await file.arrayBuffer();
    const info = inspectMidi(loadedMidiBuffer);
    if (!info.ok) {
      midiMsg.innerHTML = `<div class="error-box">${escapeHtml(info.error)}</div>`;
      midiSaveBtn.disabled = true;
      return;
    }
    if (!midiTitle.value.trim()) {
      midiTitle.value = file.name.replace(/\.(mid|midi)$/i, '');
    }
    const totalNotes = info.tracks.reduce((sum, t) => sum + t.noteCount, 0);
    midiMsg.innerHTML = `<div class="success-box">확인 완료! 템포 ${info.bpm} BPM · 총 ${totalNotes}개 음표를 찾았어요.</div>`;
    midiSaveBtn.disabled = false;
  });

  midiSaveBtn.addEventListener('click', () => {
    if (!loadedMidiBuffer) return;
    const res = parseMidiToSong(loadedMidiBuffer, {
      title: midiTitle.value,
      splitMidi: Number(midiSplit.value),
    });
    if (!res.ok) {
      midiMsg.innerHTML = `<div class="error-box">${escapeHtml(res.error)}</div>`;
      return;
    }
    store.saveCustomSong(res.song);
    props.onSongsChanged();
    renderMySongsView(container, props);
  });

  // Solfege handler
  const solTitle = scroll.querySelector('#ms-sol-title') as HTMLInputElement;
  const solRh = scroll.querySelector('#ms-sol-rh') as HTMLTextAreaElement;
  const solLh = scroll.querySelector('#ms-sol-lh') as HTMLInputElement;
  const solTime = scroll.querySelector('#ms-sol-time') as HTMLSelectElement;
  const solKey = scroll.querySelector('#ms-sol-key') as HTMLSelectElement;
  const solMsg = scroll.querySelector('#ms-sol-msg') as HTMLElement;

  scroll.querySelector('#ms-sol-save')?.addEventListener('click', () => {
    const res = parseSolfegeToSong({
      title: solTitle.value,
      rightHand: solRh.value,
      leftHand: solLh.value,
      timeSignature: solTime.value as TimeSignature,
      keySignature: solKey.value as KeySignature,
    });
    if (!res.ok) {
      solMsg.innerHTML = `<div class="error-box">${escapeHtml(res.error)}</div>`;
      return;
    }
    store.saveCustomSong(res.song);
    props.onSongsChanged();
    renderMySongsView(container, props);
  });

  // Export / Import JSON
  const backupMsg = scroll.querySelector('#ms-backup-msg') as HTMLElement;
  scroll.querySelector('#ms-export')?.addEventListener('click', () => {
    const songs = store.getCustomSongs();
    if (songs.length === 0) {
      backupMsg.innerHTML = `<div class="error-box">내보낼 우리 집 노래가 아직 없어요.</div>`;
      return;
    }
    const blob = new Blob([exportSongsToJson(songs)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-songs.pianotok.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  scroll.querySelector('#ms-import')?.addEventListener('change', async (ev) => {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importSongsFromJson(text);
    if (!res.ok) {
      backupMsg.innerHTML = `<div class="error-box">${escapeHtml(res.error)}</div>`;
      return;
    }
    for (const song of res.songs) {
      store.saveCustomSong(song);
    }
    props.onSongsChanged();
    renderMySongsView(container, props);
  });

  // Render saved songs
  const listEl = scroll.querySelector('#ms-list') as HTMLElement;
  if (customSongs.length === 0) {
    listEl.innerHTML = `<p style="color:var(--text-soft)">아직 저장된 노래가 없어요. 위에서 MIDI 파일이나 한글 계이름으로 추가해 보세요!</p>`;
  } else {
    for (const song of customSongs) {
      const card = document.createElement('article');
      card.className = 'song-card';
      card.innerHTML = `
        <div>
          <h4>${escapeHtml(song.title)}</h4>
          <p>${song.notes.length}개 음표 · ${song.clefMode === 'grand' ? '양손' : '오른손'}</p>
        </div>
        <div style="display:flex;gap:8px;justify-content:space-between">
          <button class="btn-primary" data-play style="padding:7px 14px;font-size:0.9rem">▶ 연습하기</button>
          <button class="btn-secondary" data-del style="padding:7px 12px;font-size:0.86rem">삭제</button>
        </div>
      `;
      card.querySelector('[data-play]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        props.onPlaySong(song);
      });
      card.querySelector('[data-del]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        store.deleteCustomSong(song.id);
        props.onSongsChanged();
        renderMySongsView(container, props);
      });
      listEl.appendChild(card);
    }
  }

  container.appendChild(scroll);
}
