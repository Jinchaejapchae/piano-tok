import bundledPrivateSongs from 'virtual:pianotok-private-songs';
import type { Song } from '../types/music';

export function loadBundledPrivateSongs(): Song[] {
  if (!Array.isArray(bundledPrivateSongs)) return [];
  return bundledPrivateSongs.filter(
    (s): s is Song => Boolean(s && typeof s === 'object' && 'id' in s && 'notes' in s)
  );
}
