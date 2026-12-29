import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

export const VIRTUAL_PRIVATE_SONGS_ID = 'virtual:pianotok-private-songs';
const RESOLVED_ID = '\0' + VIRTUAL_PRIVATE_SONGS_ID;

export function buildPrivateSongsModuleCode(privateDir: string, includePrivate: boolean): string {
  if (!includePrivate || !fs.existsSync(privateDir)) {
    return 'export default [];';
  }

  const files = fs
    .readdirSync(privateDir)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const songs: unknown[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(privateDir, file), 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        songs.push(...parsed);
      } else if (parsed && typeof parsed === 'object') {
        songs.push(parsed);
      }
    } catch {
      // Ignore malformed JSON files in private-songs
    }
  }

  return `export default ${JSON.stringify(songs)};`;
}

export function createPrivateSongsVitePlugin(privateDir: string): Plugin {
  return {
    name: 'pianotok-private-songs',
    resolveId(id) {
      if (id === VIRTUAL_PRIVATE_SONGS_ID) {
        return RESOLVED_ID;
      }
      return null;
    },
    load(id) {
      if (id === RESOLVED_ID) {
        const include = process.env.PIANOTOK_INCLUDE_PRIVATE === '1';
        return buildPrivateSongsModuleCode(privateDir, include);
      }
      return null;
    },
  };
}
