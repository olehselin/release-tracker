import { RELEASE_KIND_LABEL } from '@/api/release';
import type { ReleaseInfo } from '@/api/types';

import { formatDateUk } from './date';

/** "S03E01" */
export function episodeCode(release: ReleaseInfo): string | null {
  if (!release.episode) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `S${pad(release.episode.season)}E${pad(release.episode.episode)}`;
}

/** "Новий сезон · S03E01 · 20 січня 2027" */
export function describeRelease(release: ReleaseInfo | null): string {
  if (!release) return 'Дату ще не анонсовано';
  return [RELEASE_KIND_LABEL[release.kind], episodeCode(release), formatDateUk(release.date)]
    .filter(Boolean)
    .join(' · ');
}
