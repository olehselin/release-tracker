import { parseIsoDate, todayIsoDate, toIsoDate } from '@/lib/date';

import {
  TmdbReleaseType,
  type DigitalReleaseRegion,
  type IsoDate,
  type MediaDetails,
  type MovieReleases,
  type NextSeason,
  type ReleaseInfo,
  type ReleaseKind,
  type StreamingAccessType,
  type TmdbMovieDetails,
  type TmdbReleaseDate,
  type TmdbTvDetails,
  type TmdbWatchProvider,
  type TmdbWatchProvidersResponse,
  type TrackedReleaseType,
  type UaStreamingProvider,
} from './types';

export const RELEASE_REGION = 'UA';
const FALLBACK_REGION = 'US';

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

/** Обмежений показ незадовго до широкого — та сама прем'єра, а не повторний показ. */
const SAME_RUN_DAYS = 30;
/** Перший показ в Україні через стільки днів після світового — класика, що повертається в кіно. */
const CLASSIC_AFTER_DAYS = 3 * 365;

function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000);
}

/** Найближчий майбутній показ в українських кінотеатрах: прем'єра або повторний. */
function nextUaTheatrical(ua: TmdbReleaseDate[], world: Candidate[], today: IsoDate): ReleaseInfo | null {
  const candidates = toCandidates(ua);
  const next = earliest(candidates.filter((c) => c.date >= today), THEATRICAL);
  if (!next) return null;

  const firstInUa = earliest(candidates, THEATRICAL) ?? next;
  const firstInWorld = earliest(world, [...THEATRICAL, ...DIGITAL]) ?? next;
  const markedInTmdb = ua.some((d) => toIsoDate(d.release_date) === next && /re-?release/i.test(d.note));

  const isRerelease =
    markedInTmdb ||
    daysBetween(firstInUa, next) > SAME_RUN_DAYS ||
    daysBetween(firstInWorld, next) > CLASSIC_AFTER_DAYS;
  return { date: next, kind: isRerelease ? 'rerelease_ua' : 'theatrical_ua' };
}

/** Фільм: реліз в Україні → світовий (найраніший по всіх регіонах) → primary release_date. */
export function resolveMovieRelease(
  movie: Pick<TmdbMovieDetails, 'release_date' | 'release_dates'>,
  today: IsoDate = todayIsoDate(),
): ReleaseInfo | null {
  const regions = movie.release_dates?.results ?? [];
  const world = toCandidates(regions.flatMap((r) => r.release_dates));

  const ua = regions.find((r) => r.iso_3166_1 === RELEASE_REGION);
  if (ua) {
    const theatrical = nextUaTheatrical(ua.release_dates, world, today);
    const fallback = pick(toCandidates(ua.release_dates), today, {
      theatrical: 'theatrical_ua',
      digital: 'digital_ua',
      premiere: 'premiere_ua',
    });
    // Цифровий реліз може бути раніше за повторний показ — тоді важливіший він
    if (theatrical && !(fallback && fallback.date >= today && fallback.date < theatrical.date)) return theatrical;
    if (fallback) return fallback;
  }

  const worldResult = pick(world, today, { theatrical: 'theatrical_world', digital: 'digital_world' });
  if (worldResult) return worldResult;

  const primary = toIsoDate(movie.release_date);
  return primary ? { date: primary, kind: 'primary' } : null;
}

export interface ResolvedMovieDigitalMeta {
  region: DigitalReleaseRegion | null;
  note: string | null;
}

/** Витягує примітку (наприклад, "Netflix", "MEGOGO") із українських Digital-записів (type === 4). */
function extractUaDigitalNote(uaDates: readonly TmdbReleaseDate[]): string | null {
  const notes = uaDates
    .filter((d) => d.type === TmdbReleaseType.Digital)
    .map((d) => d.note.trim())
    .filter((note) => note.length > 0);

  if (notes.length === 0) return null;
  return [...new Set(notes)].join(', ');
}

/** Визначає регіон походження цифрової дати за її ReleaseKind. */
export function digitalRegionFromRelease(digital: ReleaseInfo | null): DigitalReleaseRegion | null {
  if (!digital) return null;
  switch (digital.kind) {
    case 'digital_ua':
      return 'UA';
    case 'digital_us':
      return 'US';
    default:
      return 'GLOBAL';
  }
}

/**
 * Обидва релізи фільму окремо. Для кожного: Україна → США → найраніша дата у світі.
 * Для кіно в Україні майбутній показ (зокрема повторний) важливіший за минулий.
 */
export function resolveMovieReleases(
  movie: Pick<TmdbMovieDetails, 'release_date' | 'release_dates'>,
  today: IsoDate = todayIsoDate(),
): MovieReleases {
  const regions = movie.release_dates?.results ?? [];
  const datesIn = (region: string) => regions.find((r) => r.iso_3166_1 === region)?.release_dates ?? [];

  const uaDates = datesIn(RELEASE_REGION);
  const ua = toCandidates(uaDates);
  const us = toCandidates(datesIn(FALLBACK_REGION));
  const world = toCandidates(regions.flatMap((r) => r.release_dates));

  const info = (date: IsoDate | null, kind: ReleaseKind): ReleaseInfo | null => (date ? { date, kind } : null);

  const digital =
    info(earliest(ua, DIGITAL), 'digital_ua') ??
    info(earliest(us, DIGITAL), 'digital_us') ??
    info(earliest(world, DIGITAL), 'digital_world');

  const theatrical =
    nextUaTheatrical(uaDates, world, today) ??
    info(earliest(ua, THEATRICAL), 'theatrical_ua') ??
    info(earliest(us, THEATRICAL), 'theatrical_us') ??
    info(earliest(world, THEATRICAL), 'theatrical_world') ??
    // Загальна дата без типу. Якщо відома лише цифрова, то це вона ж, а не дата показу в кіно.
    (digital ? null : info(toIsoDate(movie.release_date), 'primary'));

  return { theatrical, digital };
}

/** Метадані цифрового релізу фільму: чесний регіон дати (UA / US / GLOBAL) і примітка платформи для UA. */
export function resolveMovieDigitalMeta(
  movie: Pick<TmdbMovieDetails, 'release_dates'>,
  digital: ReleaseInfo | null,
): ResolvedMovieDigitalMeta {
  const uaDates = movie.release_dates?.results.find((r) => r.iso_3166_1 === RELEASE_REGION)?.release_dates ?? [];
  return {
    region: digitalRegionFromRelease(digital),
    note: extractUaDigitalNote(uaDates),
  };
}

const PROVIDER_LOGO_BASE_URL = 'https://image.tmdb.org/t/p/w92';

export function providerLogoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${PROVIDER_LOGO_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export interface ResolvedUaWatchProviders {
  providers: UaStreamingProvider[];
  link: string | null;
}

/**
 * Збирає українські стрімінгові платформи з блоку watch/providers.results.UA
 * у порядку пріоритету доступу (підписка → безкоштовно → оренда → купівля) без дублікатів за provider_id.
 */
export function resolveUaWatchProviders(response?: TmdbWatchProvidersResponse): ResolvedUaWatchProviders {
  const ua = response?.results?.[RELEASE_REGION];
  if (!ua) return { providers: [], link: null };

  const buckets: readonly { accessType: StreamingAccessType; list: readonly TmdbWatchProvider[] | undefined }[] = [
    { accessType: 'flatrate', list: ua.flatrate },
    { accessType: 'free', list: ua.free },
    { accessType: 'free', list: ua.ads },
    { accessType: 'rent', list: ua.rent },
    { accessType: 'buy', list: ua.buy },
  ];

  const seen = new Set<number>();
  const providers: UaStreamingProvider[] = [];

  for (const bucket of buckets) {
    if (!bucket.list || bucket.list.length === 0) continue;
    const sorted = [...bucket.list].sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999));

    for (const raw of sorted) {
      const name = raw.provider_name.trim();
      if (!name || seen.has(raw.provider_id)) continue;
      seen.add(raw.provider_id);
      providers.push({
        providerId: raw.provider_id,
        providerName: name,
        logoPath: providerLogoUrl(raw.logo_path),
        accessType: bucket.accessType,
      });
    }
  }

  const link = typeof ua.link === 'string' && ua.link.trim() ? ua.link.trim() : null;
  return { providers, link };
}

/** Реліз, від якого рахуємо таймер і нагадування. Для серіалів обраний тип не має значення. */
export function trackedRelease(
  details: Pick<MediaDetails, 'release' | 'movieReleases'>,
  type: TrackedReleaseType,
): ReleaseInfo | null {
  return details.movieReleases ? details.movieReleases[type] : details.release;
}

/**
 * Що відстежувати, поки користувач не обрав сам: кіно, а якщо показ уже минув
 * або його немає — цифровий реліз, який ще попереду (чи єдиний відомий).
 */
export function defaultReleaseType(
  { movieReleases }: Pick<MediaDetails, 'movieReleases'>,
  today: IsoDate = todayIsoDate(),
): TrackedReleaseType {
  if (!movieReleases?.digital) return 'theatrical';
  const { theatrical, digital } = movieReleases;
  if (!theatrical) return 'digital';
  return theatrical.date < today && digital.date >= today ? 'digital' : 'theatrical';
}

/** Найближчий ще не розпочатий сезон після `current`. Сезон 0 (спецвипуски) не враховується. */
function findSeasonAfter(show: TmdbTvDetails, current: number, today: IsoDate): NextSeason | null {
  if (show.status === 'Ended' || show.status === 'Canceled') return null;

  const upcoming = (show.seasons ?? [])
    .map((s) => ({ number: s.season_number, date: toIsoDate(s.air_date) }))
    .filter((s) => s.number > current && (s.date === null || s.date >= today))
    .sort((a, b) => a.number - b.number);
  return upcoming[0] ?? null;
}

/** Сезон, анонсований після того, до якого належить найближча серія. */
export function resolveNextSeason(
  show: TmdbTvDetails,
  release: ReleaseInfo | null,
  today: IsoDate = todayIsoDate(),
): NextSeason | null {
  const current = release?.episode?.season ?? show.last_episode_to_air?.season_number ?? 1;
  return findSeasonAfter(show, current, today);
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

  // Серій у розкладі ще немає, але дату нового сезону вже оголошено.
  const season = findSeasonAfter(show, show.last_episode_to_air?.season_number ?? 0, today);
  if (season?.date && season.number > 1) {
    return { date: season.date, kind: 'new_season', episode: { season: season.number, episode: 1, name: '' } };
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
  rerelease_ua: 'Повторний показ в Україні',
  theatrical_us: 'У кіно у США',
  digital_us: 'Цифровий реліз у США',
  theatrical_world: 'Світова прем’єра в кіно',
  digital_world: 'Цифровий реліз у світі',
  primary: 'Дата релізу',
  next_episode: 'Наступна серія',
  new_season: 'Новий сезон',
  series_premiere: 'Прем’єра серіалу',
};
