import { env } from '@/config/env';
import { todayIsoDate, toIsoDate } from '@/lib/date';
import { runPool } from '@/lib/pool';

import {
  RELEASE_REGION,
  resolveMovieDigitalMeta,
  resolveMovieRelease,
  resolveMovieReleases,
  resolveNextSeason,
  resolveTvRelease,
  resolveUaWatchProviders,
} from './release';
import type {
  IsoDate,
  MediaDetails,
  MediaSummary,
  MediaType,
  TmdbMovieDetails,
  TmdbMovieListItem,
  TmdbMultiItem,
  TmdbPage,
  TmdbReleaseDatesResponse,
  TmdbTvDetails,
  TmdbTvListItem,
} from './types';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';

export const PRIMARY_LANGUAGE = 'uk-UA';
export const FALLBACK_LANGUAGE = 'en-US';

type Params = Record<string, string | number | boolean | undefined>;

export class TmdbError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'TmdbError';
  }
}

async function tmdbFetch<T>(path: string, params: Params = {}, signal?: AbortSignal): Promise<T> {
  if (!env.tmdbApiKey) {
    throw new TmdbError('Не задано EXPO_PUBLIC_TMDB_API_KEY у файлі .env', null);
  }

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.append(key, String(value));
  }
  if (env.tmdbAuthMode === 'query') query.append('api_key', env.tmdbApiKey);

  const headers: Record<string, string> = { accept: 'application/json' };
  if (env.tmdbAuthMode === 'bearer') headers.Authorization = `Bearer ${env.tmdbApiKey}`;

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}?${query.toString()}`, { headers, signal });
  } catch (error) {
    if (signal?.aborted) throw error; // React Query сам обробляє скасування
    throw new TmdbError('Немає з’єднання з TMDB. Перевір інтернет.', null);
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { status_message?: string } | null;
    const message =
      response.status === 401
        ? 'Невалідний TMDB API ключ'
        : response.status === 429
          ? 'Забагато запитів до TMDB, спробуй за хвилину'
          : (body?.status_message ?? `TMDB повернув помилку ${response.status}`);
    throw new TmdbError(message, response.status);
  }

  return (await response.json()) as T;
}

// ───────────── Мапери ─────────────

function fromMovie(m: TmdbMovieListItem): MediaSummary {
  return {
    id: m.id,
    mediaType: 'movie',
    title: m.title || m.original_title,
    originalTitle: m.original_title,
    overview: m.overview,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
    date: toIsoDate(m.release_date),
    voteAverage: m.vote_average,
  };
}

function fromTv(t: TmdbTvListItem): MediaSummary {
  return {
    id: t.id,
    mediaType: 'tv',
    title: t.name || t.original_name,
    originalTitle: t.original_name,
    overview: t.overview,
    posterPath: t.poster_path,
    backdropPath: t.backdrop_path,
    date: toIsoDate(t.first_air_date),
    voteAverage: t.vote_average,
  };
}

export interface MediaPage {
  page: number;
  totalPages: number;
  totalResults: number;
  items: MediaSummary[];
}

function toMediaPage<T>(raw: TmdbPage<T>, map: (item: T) => MediaSummary[]): MediaPage {
  return {
    page: raw.page,
    totalPages: raw.total_pages,
    totalResults: raw.total_results,
    items: raw.results.flatMap(map),
  };
}

/**
 * Українських описів у TMDB часто немає. Якщо на сторінці є порожні overview —
 * робимо один додатковий запит тієї ж сторінки англійською і доповнюємо за id.
 * Сортування списків TMDB не залежить від мови, тож сторінки збігаються.
 */
async function withOverviewFallback(load: (language: string) => Promise<MediaPage>): Promise<MediaPage> {
  const primary = await load(PRIMARY_LANGUAGE);
  if (primary.items.every((item) => item.overview.trim())) return primary;

  try {
    const fallback = await load(FALLBACK_LANGUAGE);
    const byKey = new Map(fallback.items.map((item) => [`${item.mediaType}:${item.id}`, item.overview]));
    return {
      ...primary,
      items: primary.items.map((item) =>
        item.overview.trim() ? item : { ...item, overview: byKey.get(`${item.mediaType}:${item.id}`) ?? '' },
      ),
    };
  } catch {
    return primary; // fallback не критичний
  }
}

// ───────────── Пошук ─────────────

export type SearchFilter = 'all' | MediaType;

export function searchMedia(
  query: string,
  filter: SearchFilter,
  page: number,
  signal?: AbortSignal,
): Promise<MediaPage> {
  const base = { query, page, include_adult: false };

  return withOverviewFallback(async (language) => {
    switch (filter) {
      case 'movie': {
        const raw = await tmdbFetch<TmdbPage<TmdbMovieListItem>>('/search/movie', { ...base, language }, signal);
        return toMediaPage(raw, (m) => [fromMovie(m)]);
      }
      case 'tv': {
        const raw = await tmdbFetch<TmdbPage<TmdbTvListItem>>('/search/tv', { ...base, language }, signal);
        return toMediaPage(raw, (t) => [fromTv(t)]);
      }
      case 'all': {
        const raw = await tmdbFetch<TmdbPage<TmdbMultiItem>>('/search/multi', { ...base, language }, signal);
        return toMediaPage(raw, (item) => {
          if (item.media_type === 'movie') return [fromMovie(item)];
          if (item.media_type === 'tv') return [fromTv(item)];
          return []; // людей відкидаємо
        });
      }
    }
  });
}

// ───────────── «Скоро вийде» ─────────────

export interface UpcomingFeed {
  /** Відсортовано від найближчої прем'єри до найдальшої. */
  items: MediaSummary[];
  /** true — дати для України, false — світові (для UA в TMDB порожньо). */
  regional: boolean;
}

/** Скільки сторінок (по 20) збираємо, перш ніж сортувати за датою. */
const MOVIE_PAGES = 10;
const TV_PAGES = 3;
const REQUEST_CONCURRENCY = 8;

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

async function discoverMovies(page: number, regional: boolean, language: string, signal?: AbortSignal) {
  const now = new Date();
  const from = todayIsoDate(now);
  const to = todayIsoDate(addDays(now, 365));
  const params: Params = regional
    ? {
        region: RELEASE_REGION,
        'release_date.gte': from,
        'release_date.lte': to,
        with_release_type: '2|3|4', // кіно (обмежений/широкий) + цифровий
      }
    : { 'primary_release_date.gte': from, 'primary_release_date.lte': to };

  const raw = await tmdbFetch<TmdbPage<TmdbMovieListItem>>(
    '/discover/movie',
    { ...params, page, language, sort_by: 'popularity.desc', include_adult: false },
    signal,
  );
  return toMediaPage(raw, (m) => [fromMovie(m)]);
}

async function discoverTv(page: number, language: string, signal?: AbortSignal) {
  const now = new Date();
  // air_date — будь-яка серія в діапазоні: ловить і нові шоу, і нові сезони.
  const raw = await tmdbFetch<TmdbPage<TmdbTvListItem>>(
    '/discover/tv',
    {
      'air_date.gte': todayIsoDate(now),
      'air_date.lte': todayIsoDate(addDays(now, 60)),
      sort_by: 'popularity.desc',
      include_adult: false,
      page,
      language,
    },
    signal,
  );
  return toMediaPage(raw, (t) => [fromTv(t)]);
}

/** TMDB віддає сторінки за популярністю, тому для хронології спершу збираємо їх усі. */
async function collectPages(load: (page: number) => Promise<MediaPage>, maxPages: number): Promise<MediaSummary[]> {
  const first = await load(1);
  const pageCount = Math.min(first.totalPages, maxPages);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => load(i + 2)));

  // Той самий тайтл може трапитися на двох сторінках
  return [...new Map([first, ...rest].flatMap((p) => p.items).map((item) => [item.id, item])).values()];
}

function upcomingByDate(items: MediaSummary[], today: IsoDate): MediaSummary[] {
  return items
    .filter((item): item is MediaSummary & { date: IsoDate } => item.date !== null && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'uk'));
}

/** У списку TMDB є лише дата першої серії шоу, тож дату наступної беремо з деталей. */
async function withNextEpisode(shows: MediaSummary[], signal?: AbortSignal): Promise<MediaSummary[]> {
  const result: MediaSummary[] = [];
  let lastError: unknown = null;

  await runPool(shows, REQUEST_CONCURRENCY, async (show) => {
    try {
      const details = await tmdbFetch<TmdbTvDetails>(`/tv/${show.id}`, { language: PRIMARY_LANGUAGE }, signal);
      const release = resolveTvRelease(details);
      if (release) {
        result.push({ ...show, date: release.date, release, nextSeason: resolveNextSeason(details, release) });
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      lastError = error; // один збій не має ховати всю стрічку
    }
  });

  if (result.length === 0 && lastError) throw lastError;
  return result;
}

/** Уточнює дату в Україні й відрізняє прем'єру від повторного показу. */
async function withUaRelease(movies: MediaSummary[], signal?: AbortSignal): Promise<MediaSummary[]> {
  const result: MediaSummary[] = [];
  await runPool(movies, REQUEST_CONCURRENCY, async (movie) => {
    try {
      const releaseDates = await tmdbFetch<TmdbReleaseDatesResponse>(`/movie/${movie.id}/release_dates`, {}, signal);
      const release = resolveMovieRelease({ release_date: movie.date ?? '', release_dates: releaseDates });
      result.push(release ? { ...movie, date: release.date, release } : movie);
    } catch (error) {
      if (signal?.aborted) throw error;
      result.push(movie); // лишаємо дату зі списку
    }
  });
  return result;
}

export async function getUpcoming(mediaType: MediaType, signal?: AbortSignal): Promise<UpcomingFeed> {
  const today = todayIsoDate();

  if (mediaType === 'tv') {
    const shows = await collectPages(
      (page) => withOverviewFallback((language) => discoverTv(page, language, signal)),
      TV_PAGES,
    );
    return { items: upcomingByDate(await withNextEpisode(shows, signal), today), regional: false };
  }

  const loadMovies = (regional: boolean) =>
    collectPages(
      (page) => withOverviewFallback((language) => discoverMovies(page, regional, language, signal)),
      MOVIE_PAGES,
    );

  const local = upcomingByDate(await withUaRelease(await loadMovies(true), signal), today);
  if (local.length > 0) return { items: local, regional: true };
  return { items: upcomingByDate(await loadMovies(false), today), regional: false };
}

// ───────────── Деталі ─────────────

export async function getMediaDetails(mediaType: MediaType, id: number, signal?: AbortSignal): Promise<MediaDetails> {
  if (mediaType === 'movie') {
    const params = { append_to_response: 'release_dates,watch/providers' };
    const movie = await tmdbFetch<TmdbMovieDetails>(`/movie/${id}`, { ...params, language: PRIMARY_LANGUAGE }, signal);
    const fallback = movie.overview.trim()
      ? null
      : await tmdbFetch<TmdbMovieDetails>(`/movie/${id}`, { language: FALLBACK_LANGUAGE }, signal).catch(() => null);

    const movieReleases = resolveMovieReleases(movie);
    const digitalMeta = resolveMovieDigitalMeta(movie, movieReleases.digital);
    const uaWatch = resolveUaWatchProviders(movie['watch/providers']);

    return {
      ...fromMovie(movie),
      overview: movie.overview.trim() || fallback?.overview || '',
      tagline: movie.tagline || fallback?.tagline || '',
      genres: movie.genres.map((g) => g.name),
      status: movie.status,
      runtime: movie.runtime,
      release: resolveMovieRelease(movie),
      movieReleases,
      digitalReleaseRegion: digitalMeta.region,
      digitalReleaseNote: digitalMeta.note,
      uaStreamingProviders: uaWatch.providers,
      uaWatchLink: uaWatch.link,
    };
  }

  const show = await tmdbFetch<TmdbTvDetails>(`/tv/${id}`, { language: PRIMARY_LANGUAGE }, signal);
  const fallback = show.overview.trim()
    ? null
    : await tmdbFetch<TmdbTvDetails>(`/tv/${id}`, { language: FALLBACK_LANGUAGE }, signal).catch(() => null);

  const release = resolveTvRelease(show);
  return {
    ...fromTv(show),
    overview: show.overview.trim() || fallback?.overview || '',
    tagline: show.tagline || fallback?.tagline || '',
    genres: show.genres.map((g) => g.name),
    status: show.status,
    runtime: null,
    release,
    nextSeason: resolveNextSeason(show, release),
  };
}

// ───────────── Зображення ─────────────

export type PosterSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'original';
export type BackdropSize = 'w300' | 'w780' | 'w1280' | 'original';

export function posterUrl(path: string | null, size: PosterSize = 'w342'): string | null {
  return path ? `${IMAGE_BASE_URL}/${size}${path}` : null;
}

export function backdropUrl(path: string | null, size: BackdropSize = 'w780'): string | null {
  return path ? `${IMAGE_BASE_URL}/${size}${path}` : null;
}
