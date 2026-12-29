import { RELEASE_KIND_LABEL } from '@/api/release';
import type { NextSeason, ReleaseInfo, ReleaseKind } from '@/api/types';

import { formatDateUk } from './date';

/** Порядковий номер жіночого роду для серій: 1-ша, 2-га, 3-тя, 5-та, 7-ма, 40-ва. */
export function ordinalFeminineUk(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  let ending = 'та';
  if (n > 0 && n % 1000 === 0) ending = 'на';
  else if (mod100 === 40) ending = 'ва';
  else if (mod100 < 11 || mod100 > 19) {
    if (mod10 === 1) ending = 'ша';
    else if (mod10 === 2) ending = 'га';
    else if (mod10 === 3) ending = 'тя';
    else if (mod10 === 7 || mod10 === 8) ending = 'ма';
  }
  return `${n}-${ending}`;
}

/** "Вийде 5-та серія 2-го сезону" / "Починається 3-й сезон" / "У кіно в Україні" */
export function releaseTitle(release: ReleaseInfo): string {
  const { kind, episode } = release;
  if (episode && kind === 'next_episode') {
    return `Вийде ${ordinalFeminineUk(episode.episode)} серія ${episode.season}-го сезону`;
  }
  if (episode && kind === 'new_season') return `Починається ${episode.season}-й сезон`;
  return RELEASE_KIND_LABEL[kind];
}

/** "Вийде 5-та серія 2-го сезону · 20 січня 2027" */
export function describeRelease(release: ReleaseInfo | null): string {
  if (!release) return 'Дату ще не анонсовано';
  return `${releaseTitle(release)} · ${formatDateUk(release.date)}`;
}

/** Уточнення до дати, якщо вона не звичайна прем'єра в Україні. */
const RELEASE_NOTE: Partial<Record<ReleaseKind, string>> = {
  rerelease_ua: 'повторний показ',
  theatrical_us: 'США',
  digital_us: 'США',
  theatrical_world: 'у світі',
  digital_world: 'у світі',
};

/** "20 січня 2027" / "20 січня 2027 · США" / "Ще не оголошено" */
export function describeReleaseDate(release: ReleaseInfo | null): string {
  if (!release) return 'Ще не оголошено';
  const note = RELEASE_NOTE[release.kind];
  return note ? `${formatDateUk(release.date)} · ${note}` : formatDateUk(release.date);
}

/** "3-й сезон почнеться 20 січня 2027" / "Буде 3-й сезон, дата ще невідома" */
export function describeNextSeason(season: NextSeason): string {
  return season.date
    ? `${season.number}-й сезон почнеться ${formatDateUk(season.date)}`
    : `Буде ${season.number}-й сезон, дата ще невідома`;
}
