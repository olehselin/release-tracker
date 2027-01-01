// ───────────── Сирі відповіді TMDB (тільки поля, які ми використовуємо) ─────────────

export type MediaType = 'movie' | 'tv';

export interface TmdbPage<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

export interface TmdbMovieListItem {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string; // "YYYY-MM-DD" або ""
  popularity: number;
  vote_average: number;
}

export interface TmdbTvListItem {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date?: string;
  popularity: number;
  vote_average: number;
}

export type TmdbMultiItem =
  | (TmdbMovieListItem & { media_type: 'movie' })
  | (TmdbTvListItem & { media_type: 'tv' })
  | { media_type: 'person'; id: number };

/** https://developer.themoviedb.org/reference/movie-release-dates */
export enum TmdbReleaseType {
  Premiere = 1,
  TheatricalLimited = 2,
  Theatrical = 3,
  Digital = 4,
  Physical = 5,
  TV = 6,
}

export interface TmdbReleaseDate {
  release_date: string; // ISO 8601 з часом
  type: TmdbReleaseType;
  certification: string;
  note: string;
}

export interface TmdbReleaseDatesResponse {
  results: { iso_3166_1: string; release_dates: TmdbReleaseDate[] }[];
}

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  display_priority?: number;
}

export interface TmdbCountryWatchProviders {
  link?: string;
  flatrate?: TmdbWatchProvider[];
  rent?: TmdbWatchProvider[];
  buy?: TmdbWatchProvider[];
  free?: TmdbWatchProvider[];
  ads?: TmdbWatchProvider[];
}

export interface TmdbWatchProvidersResponse {
  results?: Record<string, TmdbCountryWatchProviders | undefined>;
}

export interface TmdbMovieDetails extends TmdbMovieListItem {
  runtime: number | null;
  status: string;
  genres: TmdbGenre[];
  tagline: string;
  release_dates?: TmdbReleaseDatesResponse;
  'watch/providers'?: TmdbWatchProvidersResponse;
}

export interface TmdbEpisodeToAir {
  air_date: string | null;
  episode_number: number;
  season_number: number;
  name: string;
}

export interface TmdbSeason {
  season_number: number; // 0 — спецвипуски
  air_date: string | null;
  episode_count: number;
}

export interface TmdbTvDetails extends TmdbTvListItem {
  status: string; // "Returning Series" | "Ended" | "Canceled" | "In Production" | "Planned" ...
  in_production: boolean;
  genres: TmdbGenre[];
  tagline: string;
  number_of_seasons: number;
  next_episode_to_air: TmdbEpisodeToAir | null;
  last_episode_to_air: TmdbEpisodeToAir | null;
  seasons?: TmdbSeason[];
}

// ───────────── Доменні моделі застосунку ─────────────

/** Дата без часу у форматі "YYYY-MM-DD" (локальний календарний день). */
export type IsoDate = string;

/** Анонсований сезон після того, що виходить зараз. */
export interface NextSeason {
  number: number;
  /** null — сезон анонсовано, але дати ще немає. */
  date: IsoDate | null;
}

export interface MediaSummary {
  id: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  /** Дата для показу: у стрічці «Скоро вийде» — найближчий реліз, у пошуку — дата з TMDB-списку. */
  date: IsoDate | null;
  /** Подробиці найближчого релізу — лише у стрічці «Скоро вийде». */
  release?: ReleaseInfo;
  nextSeason?: NextSeason | null;
  voteAverage: number;
}

export type ReleaseKind =
  | 'theatrical_ua'
  | 'digital_ua'
  | 'premiere_ua'
  | 'rerelease_ua'
  | 'theatrical_us'
  | 'digital_us'
  | 'theatrical_world'
  | 'digital_world'
  | 'primary'
  | 'next_episode'
  | 'new_season'
  | 'series_premiere';

export interface ReleaseInfo {
  date: IsoDate;
  kind: ReleaseKind;
  /** Для серіалів: S02E01 тощо. */
  episode?: { season: number; episode: number; name: string };
}

/** Який реліз фільму відстежує користувач. */
export type TrackedReleaseType = 'theatrical' | 'digital';

/** З якого регіону взято дату цифрового релізу (чесна індикація, якщо дати для UA ще немає). */
export type DigitalReleaseRegion = 'UA' | 'US' | 'GLOBAL';

/** Тип доступу до фільму на стрімінговій платформі. */
export type StreamingAccessType = 'flatrate' | 'rent' | 'buy' | 'free';

/** Українська стрімінгова платформа з TMDB watch/providers (регіон UA). */
export interface UaStreamingProvider {
  providerId: number;
  providerName: string;
  logoPath: string | null;
  accessType: StreamingAccessType;
}

/** Обидва релізи фільму; null — дату ще не оголошено. */
export type MovieReleases = Record<TrackedReleaseType, ReleaseInfo | null>;

export interface MediaDetails extends Omit<MediaSummary, 'release'> {
  tagline: string;
  genres: string[];
  status: string;
  runtime: number | null;
  /** Найближча релевантна прем'єра; null — дата невідома / вже вийшло і продовження не анонсовано. */
  release: ReleaseInfo | null;
  /** Лише для фільмів: кіно й цифра окремо, щоб користувач обрав, що відстежувати. */
  movieReleases?: MovieReleases;
  /** Лише для фільмів: регіон походження дати цифрового релізу. */
  digitalReleaseRegion?: DigitalReleaseRegion | null;
  /** Лише для фільмів: примітка TMDB до цифрового релізу в Україні (наприклад, назва платформи). */
  digitalReleaseNote?: string | null;
  /** Лише для фільмів: список українських стрімінгів із watch/providers (UA). */
  uaStreamingProviders?: UaStreamingProvider[];
  /** Лише для фільмів: посилання на сторінку JustWatch / TMDB для України. */
  uaWatchLink?: string | null;
}
