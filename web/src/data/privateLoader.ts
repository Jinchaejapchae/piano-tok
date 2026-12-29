import bundledPrivateSongs from 'virtual:pianotok-private-songs';
import { normalizeImportedSong } from '../parsers/songJson';
import type { Song } from '../types/music';

export function loadBundledPrivateSongs(): Song[] {
  if (!Array.isArray(bundledPrivateSongs)) return [];
  return bundledPrivateSongs
    .map(normalizeImportedSong)
    .filter((s): s is Song => s !== null);
}
