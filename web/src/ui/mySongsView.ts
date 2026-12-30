import { inspectMidi, parseMidiToSong } from '../parsers/midiParser';
import { parseSolfegeToSong } from '../parsers/solfegeParser';
import { exportSongsToJson, importSongsFromJson } from '../parsers/songJson';
import type { PianoTokStore } from '../storage/store';
import {
  APP_VERSION,
  arrayBufferToBase64,
  deleteFileFromGoogleDrive,
  filterAndSearchSongs,
  syncFromGoogleDrive,
  uploadFileToGoogleDrive,
  type SongSourceFilter,
} from '../sync/driveSync';
import type { KeySignature, Song, TimeSignature } from '../types/music';
import type { PracticeMode } from '../types/progress';
import { escapeHtml } from './escapeHtml';

export interface MySongsViewProps {
  store: PianoTokStore;
  onPlaySong: (song: Song, initialMode?: PracticeMode) => void;
  onSongsChanged: () => void;
  onAppUpdateFound?: (info: { version: string; apkUrl?: string; windowsUrl?: string }) => void;
}

let searchQueryState = '';
let sourceFilterState: SongSourceFilter = 'all';

export function renderMySongsView(container: HTMLElement, props: MySongsViewProps): void {
  const { store } = props;
  container.innerHTML = '';
  const scroll = document.createElement('div');
  scroll.className = 'view-scroll';

  const customSongs = store.getCustomSongs();
  const driveCfg = store.getDriveConfig();
  const hasDrive = Boolean(driveCfg.endpointUrl.trim());

  scroll.innerHTML = `
    <div class="panel-card" style="background:linear-gradient(110deg,#FFF3F7,#F3F8FF)">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="margin:0 0 6px">🎵 우리 집 노래함 (구글 드라이브 동기화 · MIDI 검색/추가/삭제)</h2>
          <p style="margin:0;color:var(--text-soft)">
            구글 드라이브 폴더와 연결하면 부모님이 올려둔 <strong>.mid / .json 노래</strong>가 자동으로 추가·업데이트되고,
            이 화면에서 직접 MIDI를 검색·추가·삭제할 수 있어요. <span class="badge-soft">현재 앱 v${APP_VERSION}</span>
          </p>
        </div>
      </div>
    </div>

    <!-- 1. Google Drive Sync Panel -->
    <div class="panel-card" style="border-color:#CBE6FF;background:#F9FCFF">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <h3 style="margin:0">☁️ 구글 드라이브 자동 동기화 & 업데이트 확인</h3>
        <span class="badge-soft">${driveCfg.lastSyncedAt ? `마지막 동기화: ${escapeHtml(driveCfg.lastSyncedAt.slice(0, 16).replace('T', ' '))}` : '아직 동기화 전'}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:8px">
        <div>
          <label class="form-label" for="ms-drive-url">Apps Script 웹앱 주소 (https://script.google.com/...)</label>
          <input class="text-input" id="ms-drive-url" value="${escapeHtml(driveCfg.endpointUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
        </div>
        <div>
          <label class="form-label" for="ms-drive-secret">우리 집 비밀코드</label>
          <input class="text-input" type="password" id="ms-drive-secret" value="${escapeHtml(driveCfg.secret)}" placeholder="Apps Script에 적은 비밀코드" />
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:12px">
        <label style="display:flex;align-items:center;gap:6px;font-size:0.92rem;cursor:pointer">
          <input type="checkbox" id="ms-drive-auto" ${driveCfg.autoSyncOnStart ? 'checked' : ''} />
          앱을 열 때 구글 드라이브 새 노래·업데이트 자동 확인
        </label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-secondary" id="ms-drive-save">설정 저장</button>
          <button class="btn-primary" id="ms-drive-sync">☁️ 지금 동기화 & 업데이트 확인</button>
        </div>
      </div>
      <div id="ms-drive-msg"></div>
    </div>

    <!-- 2. Web MIDI Quick Search -->
    <div class="panel-card">
      <h3 style="margin:0 0 6px">🔍 최신 가요 · 핑크퐁 · 애니 MIDI 빠르게 찾기</h3>
      <p style="margin:0 0 10px;color:var(--text-soft);font-size:0.9rem">
        찾고 싶은 곡 제목을 적고 버튼을 누르면 무료 MIDI 사이트 검색 결과가 바로 열려요. 내려받은 <code>.mid</code> 파일을 아래에서 추가하세요!
      </p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input class="text-input" id="ms-web-query" style="flex:1;min-width:200px" placeholder="예: Baby Shark, APT, IVE, Disney, Canon..." />
        <button class="btn-secondary" data-web-search="bitmidi">🎹 BitMidi 검색</button>
        <button class="btn-secondary" data-web-search="musescore">🎼 MuseScore 검색</button>
        <button class="btn-secondary" data-web-search="freemidi">🎵 FreeMidi 검색</button>
      </div>
    </div>

    <div class="studio-grid">
      <!-- 3. MIDI Multi-File Import + Optional Drive Upload -->
      <div class="panel-card">
        <h3 style="margin-top:0">📂 MIDI (.mid) 파일 추가 (여러 곡 동시 가능)</h3>
        <label class="form-label" for="ms-midi-title">노래 제목 (1곡일 때 직접 지정 가능)</label>
        <input class="text-input" id="ms-midi-title" placeholder="비워두면 파일 이름으로 자동 저장" />
        <label class="form-label" for="ms-midi-file">MIDI 파일 선택 (.mid / 여러 개 선택 가능)</label>
        <input class="text-input" type="file" id="ms-midi-file" accept=".mid,.midi" multiple />
        <label class="form-label" for="ms-midi-split">왼손 / 오른손 나눌 기준 음</label>
        <select class="select-input" id="ms-midi-split">
          <option value="60" selected>가운데 도 (C4) 기준 — 추천</option>
          <option value="55">낮은 솔 (G3) 기준</option>
          <option value="0">모두 오른손으로 연습</option>
        </select>
        ${
          hasDrive
            ? `<label style="display:flex;align-items:center;gap:6px;margin-top:10px;font-size:0.9rem;cursor:pointer">
                 <input type="checkbox" id="ms-midi-upload-drive" checked />
                 ☁️ 구글 드라이브 폴더에도 함께 올려서 다른 기기와 공유
               </label>`
            : ''
        }
        <div id="ms-midi-msg"></div>
        <button class="btn-primary" id="ms-midi-save" style="margin-top:12px" disabled>악보로 변환해서 추가</button>
      </div>

      <!-- 4. Korean Solfege Editor -->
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
        ${
          hasDrive
            ? `<label style="display:flex;align-items:center;gap:6px;margin-top:10px;font-size:0.9rem;cursor:pointer">
                 <input type="checkbox" id="ms-sol-upload-drive" />
                 ☁️ 구글 드라이브 폴더에도 함께 저장 (.pianotok.json)
               </label>`
            : ''
        }
        <div id="ms-sol-msg"></div>
        <button class="btn-primary" id="ms-sol-save" style="margin-top:12px">계이름 노래 저장하기</button>
      </div>
    </div>

    <!-- 5. Saved Songs Search, Filter, Backup, and Delete -->
    <div class="panel-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <h3 style="margin:0">저장된 우리 집 노래 (${customSongs.length}곡)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-secondary" id="ms-export">⬇ 백업 내보내기 (.pianotok.json)</button>
          <label class="btn-secondary" style="cursor:pointer">
            ⬆ 백업 불러오기
            <input type="file" id="ms-import" accept=".json" style="display:none" />
          </label>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <input class="text-input" id="ms-filter-query" style="flex:1;min-width:180px" value="${escapeHtml(searchQueryState)}" placeholder="🔎 저장된 노래 제목으로 검색..." />
        <button class="ctrl-chip ${sourceFilterState === 'all' ? 'active' : ''}" data-src-filter="all">전체</button>
        <button class="ctrl-chip ${sourceFilterState === 'drive' ? 'active-l' : ''}" data-src-filter="drive">☁️ 드라이브 곡</button>
        <button class="ctrl-chip ${sourceFilterState === 'local' ? 'active' : ''}" data-src-filter="local">📱 이 기기 곡</button>
      </div>

      <div id="ms-backup-msg"></div>
      <div class="song-grid" id="ms-list"></div>
    </div>
  `;

  // --- 1. Google Drive Sync bindings ---
  const urlInput = scroll.querySelector('#ms-drive-url') as HTMLInputElement;
  const secretInput = scroll.querySelector('#ms-drive-secret') as HTMLInputElement;
  const autoInput = scroll.querySelector('#ms-drive-auto') as HTMLInputElement;
  const driveMsg = scroll.querySelector('#ms-drive-msg') as HTMLElement;

  const saveDriveSettings = () =>
    store.saveDriveConfig({
      endpointUrl: urlInput.value.trim(),
      secret: secretInput.value.trim(),
      autoSyncOnStart: autoInput.checked,
    });

  scroll.querySelector('#ms-drive-save')?.addEventListener('click', () => {
    saveDriveSettings();
    driveMsg.innerHTML = `<div class="success-box">구글 드라이브 동기화 설정을 저장했어요!</div>`;
    renderMySongsView(container, props);
  });

  scroll.querySelector('#ms-drive-sync')?.addEventListener('click', async () => {
    const cfg = saveDriveSettings();
    driveMsg.innerHTML = `<div class="success-box">☁️ 구글 드라이브에서 새 MIDI와 업데이트를 확인 중이에요...</div>`;
    const res = await syncFromGoogleDrive(cfg, store.getCustomSongs());
    if (!res.ok) {
      driveMsg.innerHTML = `<div class="error-box">${escapeHtml(res.error)}</div>`;
      return;
    }
    store.replaceCustomSongs(res.songs);
    store.saveDriveConfig({ lastSyncedAt: new Date().toISOString() });
    props.onSongsChanged();
    if (res.hasAppUpdate && props.onAppUpdateFound) {
      props.onAppUpdateFound({
        version: res.latestVersion,
        apkUrl: res.apkUrl,
        windowsUrl: res.windowsUrl,
      });
    }
    const errNote = res.errors.length > 0 ? `<br/>주의: ${escapeHtml(res.errors.join(' / '))}` : '';
    const updNote = res.hasAppUpdate ? `<br/>✨ 새 앱 버전 v${escapeHtml(res.latestVersion)}이 있어요!` : '';
    renderMySongsView(container, props);
    const refreshedMsg = container.querySelector('#ms-drive-msg') as HTMLElement | null;
    if (refreshedMsg) {
      refreshedMsg.innerHTML = `<div class="success-box">동기화 완료! 새 곡 +${res.added} · 수정 ${res.updated} · 삭제 ${res.removed}${updNote}${errNote}</div>`;
    }
  });

  // --- 2. External MIDI search shortcuts ---
  const webQuery = scroll.querySelector('#ms-web-query') as HTMLInputElement;
  scroll.querySelectorAll('[data-web-search]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = encodeURIComponent(webQuery.value.trim() || 'piano');
      const site = (btn as HTMLElement).dataset.webSearch;
      const target =
        site === 'bitmidi'
          ? `https://bitmidi.com/search?q=${q}`
          : site === 'musescore'
            ? `https://musescore.com/sheetmusic?text=${q}`
            : `https://freemidi.org/search?q=${q}`;
      window.open(target, '_blank', 'noopener,noreferrer');
    });
  });

  // --- 3. Multi-file MIDI import (+ optional Drive upload) ---
  let stagedFiles: Array<{ name: string; buffer: ArrayBuffer }> = [];
  const midiTitle = scroll.querySelector('#ms-midi-title') as HTMLInputElement;
  const midiFile = scroll.querySelector('#ms-midi-file') as HTMLInputElement;
  const midiSplit = scroll.querySelector('#ms-midi-split') as HTMLSelectElement;
  const midiMsg = scroll.querySelector('#ms-midi-msg') as HTMLElement;
  const midiSaveBtn = scroll.querySelector('#ms-midi-save') as HTMLButtonElement;

  midiFile.addEventListener('change', async () => {
    const files = Array.from(midiFile.files ?? []);
    if (files.length === 0) return;
    stagedFiles = [];
    let validCount = 0;
    const errors: string[] = [];

    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const info = inspectMidi(buf);
        if (!info.ok) {
          errors.push(`${file.name}: ${info.error}`);
        } else {
          stagedFiles.push({ name: file.name, buffer: buf });
          validCount++;
        }
      } catch {
        errors.push(`${file.name}: 파일을 읽지 못했어요.`);
      }
    }

    if (validCount === 0) {
      midiMsg.innerHTML = `<div class="error-box">${escapeHtml(errors.join(' / '))}</div>`;
      midiSaveBtn.disabled = true;
      return;
    }
    if (files.length === 1 && !midiTitle.value.trim()) {
      midiTitle.value = files[0].name.replace(/\.(mid|midi)$/i, '').replace(/_/g, ' ');
    }
    const errText = errors.length > 0 ? ` (제외 ${errors.length}개)` : '';
    midiMsg.innerHTML = `<div class="success-box">준비 완료! ${validCount}개 MIDI 파일을 변환할 수 있어요${escapeHtml(errText)}.</div>`;
    midiSaveBtn.disabled = false;
  });

  midiSaveBtn.addEventListener('click', async () => {
    if (stagedFiles.length === 0) return;
    const uploadAlso = Boolean(
      (scroll.querySelector('#ms-midi-upload-drive') as HTMLInputElement | null)?.checked
    );
    const cfg = store.getDriveConfig();
    const errs: string[] = [];

    midiSaveBtn.disabled = true;
    for (const item of stagedFiles) {
      const title =
        stagedFiles.length === 1 && midiTitle.value.trim()
          ? midiTitle.value.trim()
          : item.name.replace(/\.(mid|midi)$/i, '').replace(/_/g, ' ');
      const res = parseMidiToSong(item.buffer, {
        title,
        splitMidi: Number(midiSplit.value),
      });
      if (!res.ok) {
        errs.push(`${item.name}: ${res.error}`);
        continue;
      }

      let songToSave: Song = {
        ...res.song,
        id: `custom-midi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };

      if (uploadAlso && cfg.endpointUrl.trim()) {
        const up = await uploadFileToGoogleDrive(cfg, {
          name: item.name,
          base64: arrayBufferToBase64(item.buffer),
          mimeType: 'audio/midi',
        });
        if (up.ok) {
          songToSave = {
            ...songToSave,
            id: `drive-${up.id}`,
            subtitle: '☁️ 구글 드라이브 동기화 MIDI',
            driveFileId: up.id,
            driveUpdatedAt: new Date().toISOString(),
          };
        } else {
          errs.push(`${item.name} 드라이브 업로드 실패: ${up.error}`);
        }
      }

      store.saveCustomSong(songToSave);
    }

    props.onSongsChanged();
    renderMySongsView(container, props);
    if (errs.length > 0) {
      const msgEl = container.querySelector('#ms-midi-msg') as HTMLElement | null;
      if (msgEl) msgEl.innerHTML = `<div class="error-box">${escapeHtml(errs.join(' / '))}</div>`;
    }
  });

  // --- 4. Solfege composer (+ optional Drive upload) ---
  const solTitle = scroll.querySelector('#ms-sol-title') as HTMLInputElement;
  const solRh = scroll.querySelector('#ms-sol-rh') as HTMLTextAreaElement;
  const solLh = scroll.querySelector('#ms-sol-lh') as HTMLInputElement;
  const solTime = scroll.querySelector('#ms-sol-time') as HTMLSelectElement;
  const solKey = scroll.querySelector('#ms-sol-key') as HTMLSelectElement;
  const solMsg = scroll.querySelector('#ms-sol-msg') as HTMLElement;

  scroll.querySelector('#ms-sol-save')?.addEventListener('click', async () => {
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

    let songToSave = res.song;
    const uploadAlso = Boolean(
      (scroll.querySelector('#ms-sol-upload-drive') as HTMLInputElement | null)?.checked
    );
    const cfg = store.getDriveConfig();
    if (uploadAlso && cfg.endpointUrl.trim()) {
      const jsonStr = exportSongsToJson([songToSave]);
      const encoded = new TextEncoder().encode(jsonStr);
      const safeName = `${songToSave.title.replace(/[^\w가-힣-]+/g, '_')}.pianotok.json`;
      const up = await uploadFileToGoogleDrive(cfg, {
        name: safeName,
        base64: arrayBufferToBase64(encoded.buffer),
        mimeType: 'application/json',
      });
      if (up.ok) {
        songToSave = {
          ...songToSave,
          id: `drive-${up.id}`,
          subtitle: '☁️ 구글 드라이브 동기화 곡',
          driveFileId: up.id,
          driveUpdatedAt: new Date().toISOString(),
        };
      }
    }

    store.saveCustomSong(songToSave);
    props.onSongsChanged();
    renderMySongsView(container, props);
  });

  // --- 5. Export / Import JSON ---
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
    try {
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
    } catch {
      backupMsg.innerHTML = `<div class="error-box">백업 파일을 읽는 중 오류가 났어요.</div>`;
    }
  });

  // --- 6. Search, filter, and list rendering ---
  const listEl = scroll.querySelector('#ms-list') as HTMLElement;
  const filterInput = scroll.querySelector('#ms-filter-query') as HTMLInputElement;

  const renderFilteredList = () => {
    const filtered = filterAndSearchSongs(store.getCustomSongs(), searchQueryState, sourceFilterState);
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      listEl.innerHTML = `<p style="color:var(--text-soft)">${
        store.getCustomSongs().length === 0
          ? '아직 저장된 노래가 없어요. 위에서 구글 드라이브를 동기화하거나 MIDI 파일을 추가해 보세요!'
          : '검색 조건에 맞는 노래가 없어요.'
      }</p>`;
      return;
    }

    for (const song of filtered) {
      const isDrive = Boolean(song.driveFileId);
      const card = document.createElement('article');
      card.className = 'song-card';
      card.innerHTML = `
        <div>
          <div class="song-meta">
            <span class="badge-soft">${isDrive ? '☁️ 드라이브' : '📱 이 기기'} · ${song.clefMode === 'grand' ? '양손' : '오른손'}</span>
            <span style="color:var(--text-soft);font-size:0.8rem">${song.notes.length}음</span>
          </div>
          <h4 style="margin-top:6px">${escapeHtml(song.title)}</h4>
          <p>${escapeHtml(song.subtitle)}</p>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:space-between;margin-top:6px">
          <div style="display:flex;gap:6px">
            <button class="btn-secondary" data-demo style="padding:6px 10px;font-size:0.82rem">▶ 듣기</button>
            <button class="btn-primary" data-play style="padding:6px 12px;font-size:0.86rem">🎹 따라치기</button>
          </div>
          <button class="btn-secondary" data-del style="padding:6px 10px;font-size:0.82rem;color:#B32D46">삭제</button>
        </div>
      `;

      card.querySelector('[data-demo]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        props.onPlaySong(song, 'listen');
      });
      card.querySelector('[data-play]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        props.onPlaySong(song, 'wait');
      });
      card.querySelector('[data-del]')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (isDrive && song.driveFileId && store.getDriveConfig().endpointUrl.trim()) {
          const delRemote = window.confirm(
            `"${song.title}"을(를) 구글 드라이브 폴더에서도 휴지통으로 삭제할까요?\n\n[확인] 구글 드라이브 + 이 기기 모두 삭제\n[취소] 삭제 취소`
          );
          if (!delRemote) return;
          const delRes = await deleteFileFromGoogleDrive(store.getDriveConfig(), song.driveFileId);
          if (!delRes.ok) {
            backupMsg.innerHTML = `<div class="error-box">${escapeHtml(delRes.error)}</div>`;
            return;
          }
          store.deleteCustomSong(song.id);
          props.onSongsChanged();
          renderFilteredList();
          backupMsg.innerHTML = `<div class="success-box">"${escapeHtml(song.title)}"을(를) 구글 드라이브 휴지통으로 옮겼어요.</div>`;
        } else {
          if (!window.confirm(`"${song.title}"을(를) 이 기기에서 삭제할까요?`)) return;
          store.deleteCustomSong(song.id);
          props.onSongsChanged();
          renderFilteredList();
        }
      });

      listEl.appendChild(card);
    }
  };

  filterInput.addEventListener('input', () => {
    searchQueryState = filterInput.value;
    renderFilteredList();
  });

  scroll.querySelectorAll('[data-src-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sourceFilterState = (btn as HTMLElement).dataset.srcFilter as SongSourceFilter;
      renderMySongsView(container, props);
    });
  });

  renderFilteredList();
  container.appendChild(scroll);
}
