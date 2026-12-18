import { todayIsoDate, toIsoDate } from '@/lib/date';

import {
  TmdbReleaseType,
  type IsoDate,
  type ReleaseInfo,
  type ReleaseKind,
  type TmdbMovieDetails,
  type TmdbReleaseDate,
  type TmdbTvDetails,
} from './types';

export const RELEASE_REGION = 'UA';

interface Candidate {
  date: IsoDate;
  type: TmdbReleaseType;
}

function toCandidates(dates: TmdbReleaseDate[]): Candidate[] {
  return dates.flatMap((d) => {
    const date = toIsoDate(d.release_date);
    return date ? [{ date, type: d.type }] : [];
  });
}

function earliest(candidates: Candidate[], types: readonly TmdbReleaseType[]): IsoDate | null {
  let min: IsoDate | null = null;
  for (const c of candidates) {
    if (types.includes(c.type) && (min === null || c.date < min)) min = c.date;
  }
  return min;
}

const THEATRICAL = [TmdbReleaseType.Theatrical, TmdbReleaseType.TheatricalLimited] as const;
const DIGITAL = [TmdbReleaseType.Digital] as const;
const PREMIERE = [TmdbReleaseType.Premiere] as const;

/**
 * Пріоритет усередині набору дат:
 *   1) майбутній кінотеатральний → 2) майбутній цифровий (якщо в кіно вже вийшов)
 *   → 3) минулий кінотеатральний → 4) минулий цифровий → 5) фестивальна прем'єра (тільки UA).
 * Рядки "YYYY-MM-DD" коректно порівнюються лексикографічно.
 */
function pick(
  candidates: Candidate[],
  today: IsoDate,
  kinds: { theatrical: ReleaseKind; digital: ReleaseKind; premiere?: ReleaseKind },
): ReleaseInfo | null {
  const theatrical = earliest(candidates, THEATRICAL);
  const digital = earliest(candidates, DIGITAL);

  if (theatrical && theatrical >= today) return { date: theatrical, kind: kinds.theatrical };
  if (digital && digital >= today) return { date: digital, kind: kinds.digital };
  if (theatrical) return { date: theatrical, kind: kinds.theatrical };
  if (digital) return { date: digital, kind: kinds.digital };

  if (kinds.premiere) {
    const premiere = earliest(candidates, PREMIERE);
    if (premiere) return { date: premiere, kind: kinds.premiere };
  }
  return null;
}

/** Фільм: реліз в Україні → світовий (найраніший по всіх регіонах) → primary release_date. */
export function resolveMovieRelease(movie: TmdbMovieDetails, today: IsoDate = todayIsoDate()): ReleaseInfo | null {
  const regions = movie.release_dates?.results ?? [];

  const ua = regions.find((r) => r.iso_3166_1 === RELEASE_REGION);
  if (ua) {
    const result = pick(toCandidates(ua.release_dates), today, {
      theatrical: 'theatrical_ua',
      digital: 'digital_ua',
      premiere: 'premiere_ua',
    });
    if (result) return result;
  }

  const world = toCandidates(regions.flatMap((r) => r.release_dates));
  const worldResult = pick(world, today, { theatrical: 'theatrical_world', digital: 'digital_world' });
  if (worldResult) return worldResult;

  const primary = toIsoDate(movie.release_date);
  return primary ? { date: primary, kind: 'primary' } : null;
}

/** Серіал: наступна анонсована серія (нова серія / новий сезон / прем'єра шоу). */
export function resolveTvRelease(show: TmdbTvDetails, today: IsoDate = todayIsoDate()): ReleaseInfo | null {
  const next = show.next_episode_to_air;
  const nextDate = toIsoDate(next?.air_date);

  if (next && nextDate) {
    let kind: ReleaseKind = 'next_episode';
    if (next.episode_number === 1) kind = next.season_number <= 1 ? 'series_premiere' : 'new_season';
    return {
      date: nextDate,
      kind,
      episode: { season: next.season_number, episode: next.episode_number, name: next.name },
    };
  }

  // Шоу, у якого ще немає жодної серії в базі, але є дата старту.
  const firstAir = toIsoDate(show.first_air_date);
  if (firstAir && firstAir >= today) return { date: firstAir, kind: 'series_premiere' };

  return null;
}

export const RELEASE_KIND_LABEL: Record<ReleaseKind, string> = {
  theatrical_ua: 'У кіно в Україні',
  digital_ua: 'Цифровий реліз в Україні',
  premiere_ua: 'Прем’єра в Україні',
  theatrical_world: 'Світова прем’єра в кіно',
  digital_world: 'Цифровий реліз',
  primary: 'Дата релізу',
  next_episode: 'Наступна серія',
  new_season: 'Новий сезон',
  series_premiere: 'Прем’єра серіалу',
};
