import { parseMidiToSong } from '../parsers/midiParser';
import { importSongsFromJson } from '../parsers/songJson';
import type { Song } from '../types/music';
import type { DriveSyncConfig } from '../types/progress';

export const APP_VERSION = '2.1.0';

export interface DriveFileEntry {
  id: string;
  name: string;
  mimeType: string;
  updatedAt: string;
  size: number;
}

export interface DriveManifestResponse {
  ok: boolean;
  error?: string;
  version?: string;
  apkUrl?: string;
  windowsUrl?: string;
  files?: DriveFileEntry[];
}

export type DriveSyncResult =
  | {
      ok: true;
      songs: Song[];
      added: number;
      updated: number;
      removed: number;
      errors: string[];
      latestVersion: string;
      hasAppUpdate: boolean;
      apkUrl?: string;
      windowsUrl?: string;
    }
  | { ok: false; error: string };

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function validateEndpoint(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return '구글 드라이브 동기화 주소(Apps Script URL)를 입력해 주세요.';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') {
      return '동기화 주소는 https:// 로 시작해야 해요.';
    }
  } catch {
    return '올바른 URL 형식이 아니에요.';
  }
  return null;
}

function buildUrl(baseUrl: string, params: Record<string, string>): string {
  const u = new URL(baseUrl.trim());
  for (const [k, v] of Object.entries(params)) {
    u.searchParams.set(k, v);
  }
  return u.toString();
}

export async function syncFromGoogleDrive(
  config: DriveSyncConfig,
  existingCustomSongs: Song[],
  fetchImpl: typeof fetch = fetch
): Promise<DriveSyncResult> {
  const urlErr = validateEndpoint(config.endpointUrl);
  if (urlErr) return { ok: false, error: urlErr };

  try {
    const manifestUrl = buildUrl(config.endpointUrl, {
      action: 'manifest',
      secret: config.secret.trim(),
    });
    const resp = await fetchImpl(manifestUrl);
    if (!resp.ok) {
      return { ok: false, error: `구글 드라이브 연결 실패 (HTTP ${resp.status})` };
    }
    const manifest = (await resp.json()) as DriveManifestResponse;
    if (!manifest.ok) {
      return { ok: false, error: manifest.error || '우리 집 비밀코드가 맞지 않거나 접근이 거부되었어요.' };
    }

    const remoteFiles = (manifest.files ?? []).filter((f) => /\.(mid|midi|json)$/i.test(f.name));
    const remoteById = new Map(remoteFiles.map((f) => [f.id, f]));

    const localOnlySongs = existingCustomSongs.filter((s) => !s.driveFileId);
    const existingDriveById = new Map<string, Song[]>();
    for (const s of existingCustomSongs) {
      if (!s.driveFileId) continue;
      const arr = existingDriveById.get(s.driveFileId) ?? [];
      arr.push(s);
      existingDriveById.set(s.driveFileId, arr);
    }

    let added = 0;
    let updated = 0;
    let removed = 0;
    const errors: string[] = [];
    const nextDriveSongs: Song[] = [];

    // Count removed drive files
    for (const [oldId, oldSongs] of existingDriveById) {
      if (!remoteById.has(oldId)) {
        removed += oldSongs.length;
      }
    }

    for (const file of remoteFiles) {
      const prevSongs = existingDriveById.get(file.id);
      if (prevSongs && prevSongs.length > 0 && prevSongs[0].driveUpdatedAt === file.updatedAt) {
        nextDriveSongs.push(...prevSongs);
        continue;
      }

      const fileUrl = buildUrl(config.endpointUrl, {
        action: 'file',
        id: file.id,
        secret: config.secret.trim(),
      });
      const fResp = await fetchImpl(fileUrl);
      if (!fResp.ok) {
        errors.push(`${file.name}: 다운로드 실패 (HTTP ${fResp.status})`);
        if (prevSongs) nextDriveSongs.push(...prevSongs);
        continue;
      }
      const payload = (await fResp.json()) as { ok: boolean; error?: string; base64?: string };
      if (!payload.ok || !payload.base64) {
        errors.push(`${file.name}: ${payload.error || '파일 내용을 읽지 못했어요.'}`);
        if (prevSongs) nextDriveSongs.push(...prevSongs);
        continue;
      }

      const buf = base64ToArrayBuffer(payload.base64);
      if (/\.json$/i.test(file.name)) {
        const text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
        const parsed = importSongsFromJson(text);
        if (!parsed.ok) {
          errors.push(`${file.name}: ${parsed.error}`);
          continue;
        }
        const tagged = parsed.songs.map((song, idx) => ({
          ...song,
          id: parsed.songs.length === 1 ? `drive-${file.id}` : `drive-${file.id}-${idx + 1}`,
          subtitle: '☁️ 구글 드라이브 동기화 곡',
          driveFileId: file.id,
          driveUpdatedAt: file.updatedAt,
        }));
        nextDriveSongs.push(...tagged);
        if (prevSongs) updated += tagged.length;
        else added += tagged.length;
      } else {
        const cleanTitle = file.name.replace(/\.(mid|midi)$/i, '').replace(/_/g, ' ');
        const parsed = parseMidiToSong(buf, { title: cleanTitle, splitMidi: 60 });
        if (!parsed.ok) {
          errors.push(`${file.name}: ${parsed.error}`);
          continue;
        }
        const song: Song = {
          ...parsed.song,
          id: `drive-${file.id}`,
          subtitle: '☁️ 구글 드라이브 동기화 MIDI',
          driveFileId: file.id,
          driveUpdatedAt: file.updatedAt,
        };
        nextDriveSongs.push(song);
        if (prevSongs) updated += 1;
        else added += 1;
      }
    }

    const latestVersion = manifest.version || APP_VERSION;
    const hasAppUpdate = compareSemver(latestVersion, APP_VERSION) > 0;

    return {
      ok: true,
      songs: [...nextDriveSongs, ...localOnlySongs],
      added,
      updated,
      removed,
      errors,
      latestVersion,
      hasAppUpdate,
      apkUrl: manifest.apkUrl,
      windowsUrl: manifest.windowsUrl,
    };
  } catch {
    return { ok: false, error: '인터넷 연결이나 구글 드라이브 동기화 주소를 확인해 주세요.' };
  }
}

export async function uploadFileToGoogleDrive(
  config: DriveSyncConfig,
  file: { name: string; base64: string; mimeType: string },
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  const urlErr = validateEndpoint(config.endpointUrl);
  if (urlErr) return { ok: false, error: urlErr };

  try {
    // text/plain avoids CORS preflight on Google Apps Script web apps
    const resp = await fetchImpl(config.endpointUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'upload',
        secret: config.secret.trim(),
        name: file.name,
        mimeType: file.mimeType,
        base64: file.base64,
      }),
    });
    if (!resp.ok) {
      return { ok: false, error: `드라이브 업로드 실패 (HTTP ${resp.status})` };
    }
    const data = (await resp.json()) as { ok: boolean; id?: string; name?: string; error?: string };
    if (!data.ok || !data.id) {
      return { ok: false, error: data.error || '구글 드라이브에 파일을 올리지 못했어요.' };
    }
    return { ok: true, id: data.id, name: data.name ?? file.name };
  } catch {
    return { ok: false, error: '구글 드라이브 업로드 중 네트워크 오류가 났어요.' };
  }
}

export async function deleteFileFromGoogleDrive(
  config: DriveSyncConfig,
  fileId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true } | { ok: false; error: string }> {
  const urlErr = validateEndpoint(config.endpointUrl);
  if (urlErr) return { ok: false, error: urlErr };

  try {
    const resp = await fetchImpl(config.endpointUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete',
        secret: config.secret.trim(),
        id: fileId,
      }),
    });
    if (!resp.ok) {
      return { ok: false, error: `드라이브 삭제 실패 (HTTP ${resp.status})` };
    }
    const data = (await resp.json()) as { ok: boolean; error?: string };
    if (!data.ok) {
      return { ok: false, error: data.error || '구글 드라이브에서 파일을 삭제하지 못했어요.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: '구글 드라이브 삭제 중 네트워크 오류가 났어요.' };
  }
}

export type SongSourceFilter = 'all' | 'drive' | 'local';

export function filterAndSearchSongs(
  songs: Song[],
  query: string,
  sourceFilter: SongSourceFilter
): Song[] {
  const q = query.trim().toLowerCase();
  return songs.filter((song) => {
    if (sourceFilter === 'drive' && !song.driveFileId) return false;
    if (sourceFilter === 'local' && song.driveFileId) return false;
    if (!q) return true;
    const hay = `${song.title} ${song.subtitle ?? ''} ${song.composer ?? ''}`.toLowerCase();
    return hay.includes(q);
  });
}
