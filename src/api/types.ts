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

export interface TmdbMovieDetails extends TmdbMovieListItem {
  runtime: number | null;
  status: string;
  genres: TmdbGenre[];
  tagline: string;
  release_dates?: TmdbReleaseDatesResponse;
}

export interface TmdbEpisodeToAir {
  air_date: string | null;
  episode_number: number;
  season_number: number;
  name: string;
}

export interface TmdbTvDetails extends TmdbTvListItem {
  status: string; // "Returning Series" | "Ended" | "Canceled" | "In Production" | "Planned" ...
  in_production: boolean;
  genres: TmdbGenre[];
  tagline: string;
  number_of_seasons: number;
  next_episode_to_air: TmdbEpisodeToAir | null;
  last_episode_to_air: TmdbEpisodeToAir | null;
}

// ───────────── Доменні моделі застосунку ─────────────

/** Дата без часу у форматі "YYYY-MM-DD" (локальний календарний день). */
export type IsoDate = string;

export interface MediaSummary {
  id: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  /** Світова дата з TMDB-списку; точна дата для UA рахується в деталях. */
  date: IsoDate | null;
  /** Підказка замість дати, коли точна регіональна дата ще невідома у списку. */
  dateHint?: string;
  voteAverage: number;
}

export type ReleaseKind =
  | 'theatrical_ua'
  | 'digital_ua'
  | 'premiere_ua'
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

export interface MediaDetails extends MediaSummary {
  tagline: string;
  genres: string[];
  status: string;
  runtime: number | null;
  /** Найближча релевантна прем'єра; null — дата невідома / вже вийшло і продовження не анонсовано. */
  release: ReleaseInfo | null;
}
