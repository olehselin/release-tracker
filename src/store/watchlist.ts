import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { defaultReleaseType, digitalRegionFromRelease, trackedRelease } from '@/api/release';
import type {
  DigitalReleaseRegion,
  IsoDate,
  MediaDetails,
  MediaType,
  NextSeason,
  ReleaseInfo,
  TrackedReleaseType,
  UaStreamingProvider,
} from '@/api/types';

import { WATCHLIST_STORAGE_KEY, WATCHLIST_STORAGE_VERSION } from './keys';

export { WATCHLIST_STORAGE_KEY, WATCHLIST_STORAGE_VERSION };

export type WatchlistKey = `${MediaType}:${number}`;

export function watchlistKey(mediaType: MediaType, id: number): WatchlistKey {
  return `${mediaType}:${id}`;
}

/** За замовчуванням: за тиждень, за день і в день прем'єри. Налаштовується на етапі 4. */
export const DEFAULT_REMINDER_DAYS: readonly number[] = [7, 1, 0];

export interface WatchlistItem {
  key: WatchlistKey;
  id: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string;
  posterPath: string | null;
  /**
   * Реліз, який відстежуємо: для фільму — кіно або цифра (див. trackedReleaseType), для серіалу —
   * наступна серія чи сезон. Сортування, таймер, нагадування, календар і віджет читають лише його.
   */
  release: ReleaseInfo | null;
  /** Що обрав користувач. Для серіалів не використовується. */
  trackedReleaseType: TrackedReleaseType;
  /** Обидві дати фільму. undefined — серіал або запис, ще не звірений із TMDB. */
  theatricalReleaseDate?: IsoDate | null;
  digitalReleaseDate?: IsoDate | null;
  /** Регіон походження цифрової дати (UA / US / GLOBAL). */
  digitalReleaseRegion?: DigitalReleaseRegion | null;
  /** Примітка з TMDB для цифрового релізу в Україні (наприклад, платформа "Netflix", "MEGOGO"). */
  digitalReleaseNote?: string | null;
  /** Українські стрімінгові платформи з TMDB watch/providers (регіон UA). */
  uaStreamingProviders?: UaStreamingProvider[];
  /** Посилання на сторінку JustWatch / TMDB для України. */
  uaWatchLink?: string | null;
  /** Немає в записах, збережених до появи цього поля, — з'явиться після синхронізації. */
  nextSeason?: NextSeason | null;
  /**
   * Найновіший сезон, дата якого вже була відома (0 — жодного). Новіший номер означає,
   * що дату щойно оголосили. undefined — запис зі старої версії, ще не звірений.
   */
  announcedSeason?: number;
  /** Попередня дата, якщо реліз перенесли під час останньої синхронізації. */
  previousReleaseDate: IsoDate | null;
  addedAt: number;
  lastSyncedAt: number;
  /** За скільки днів до прем'єри нагадувати (0 — у день прем'єри). */
  reminderDays: number[];
  /** Ідентифікатори запланованих локальних сповіщень (етап 4). */
  notificationIds: string[];
  /** Подія в системному календарі (етап 4). */
  calendarEventId: string | null;
}

export interface ReleaseChange {
  key: WatchlistKey;
  title: string;
  previous: ReleaseInfo | null;
  next: ReleaseInfo | null;
  /** Новий сезон, дата якого щойно стала відомою. */
  announcedSeason: NextSeason | null;
}

interface WatchlistState {
  items: Record<WatchlistKey, WatchlistItem>;
  hydrated: boolean;

  add: (details: MediaDetails, releaseType?: TrackedReleaseType) => WatchlistItem;
  remove: (key: WatchlistKey) => WatchlistItem | undefined;
  /** Оновлює дані з TMDB; повертає зміну, якщо дата/тип релізу інші. */
  applyDetails: (details: MediaDetails) => ReleaseChange | null;
  /** Перемикає фільм між кінопрокатом і цифровим релізом. */
  setReleaseType: (details: MediaDetails, releaseType: TrackedReleaseType) => void;
  patch: (key: WatchlistKey, patch: Partial<Pick<WatchlistItem, 'reminderDays' | 'notificationIds' | 'calendarEventId'>>) => void;
  /** Повна заміна (імпорт з бекапу, етап 5). */
  replaceAll: (items: WatchlistItem[]) => void;
}

/** Найновіший сезон, що ще не почався і вже має дату. */
function datedSeason({ release, nextSeason }: Pick<MediaDetails, 'release' | 'nextSeason'>): NextSeason | null {
  if (nextSeason?.date) return nextSeason;
  if (release?.kind === 'new_season' && release.episode) {
    return { number: release.episode.season, date: release.date };
  }
  return null;
}

function movieDates(details: MediaDetails) {
  if (!details.movieReleases) return {};
  return {
    theatricalReleaseDate: details.movieReleases.theatrical?.date ?? null,
    digitalReleaseDate: details.movieReleases.digital?.date ?? null,
    digitalReleaseRegion: details.digitalReleaseRegion ?? digitalRegionFromRelease(details.movieReleases.digital),
    digitalReleaseNote: details.digitalReleaseNote ?? null,
    uaStreamingProviders: details.uaStreamingProviders ?? [],
    uaWatchLink: details.uaWatchLink ?? null,
  };
}

/** Тип для записів без цього поля: лишаємо той реліз, дату якого вони вже показують. */
export function inferReleaseType(release: ReleaseInfo | null): TrackedReleaseType {
  return release?.kind.startsWith('digital') ? 'digital' : 'theatrical';
}

/** Повертає обраний тип релізу фільму з fallback для старих записів, де поле ще не задано. */
export function resolveTrackedReleaseType(
  item: Pick<WatchlistItem, 'release'> & Partial<Pick<WatchlistItem, 'trackedReleaseType'>>,
): TrackedReleaseType {
  return item.trackedReleaseType === 'digital' || item.trackedReleaseType === 'theatrical'
    ? item.trackedReleaseType
    : inferReleaseType(item.release);
}

type StoredItem = Omit<WatchlistItem, 'trackedReleaseType'> & Partial<Pick<WatchlistItem, 'trackedReleaseType'>>;

/**
 * Доповнює записи, збережені до появи вибору релізу. Версію сховища навмисно не підвищуємо:
 * попередня збірка застосунку не змогла б прочитати новішу і почала б із порожнього списку.
 */
function upgradeItems(items: Record<WatchlistKey, StoredItem>): Record<WatchlistKey, WatchlistItem> {
  return Object.fromEntries(
    Object.entries(items).map(([key, item]) => [
      key,
      { ...item, trackedReleaseType: resolveTrackedReleaseType(item) },
    ]),
  ) as Record<WatchlistKey, WatchlistItem>;
}

export function sameRelease(a: ReleaseInfo | null, b: ReleaseInfo | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.date === b.date &&
    a.kind === b.kind &&
    a.episode?.season === b.episode?.season &&
    a.episode?.episode === b.episode?.episode
  );
}

export const useWatchlist = create<WatchlistState>()(
  persist(
    (set, get) => ({
      items: {},
      hydrated: false,

      add: (details, releaseType = defaultReleaseType(details)) => {
        const key = watchlistKey(details.mediaType, details.id);
        const existing = get().items[key];
        if (existing) return existing;

        const now = Date.now();
        const item: WatchlistItem = {
          key,
          id: details.id,
          mediaType: details.mediaType,
          title: details.title,
          originalTitle: details.originalTitle,
          posterPath: details.posterPath,
          release: trackedRelease(details, releaseType),
          trackedReleaseType: releaseType,
          ...movieDates(details),
          nextSeason: details.nextSeason ?? null,
          announcedSeason: datedSeason(details)?.number ?? 0,
          previousReleaseDate: null,
          addedAt: now,
          lastSyncedAt: now,
          reminderDays: [...DEFAULT_REMINDER_DAYS],
          notificationIds: [],
          calendarEventId: null,
        };
        set((state) => ({ items: { ...state.items, [key]: item } }));
        return item;
      },

      remove: (key) => {
        const removed = get().items[key];
        if (!removed) return undefined;
        set((state) => {
          const { [key]: _removed, ...rest } = state.items;
          return { items: rest };
        });
        return removed;
      },

      applyDetails: (details) => {
        const key = watchlistKey(details.mediaType, details.id);
        const current = get().items[key];
        if (!current) return null;

        const release = trackedRelease(details, current.trackedReleaseType);
        const changed = !sameRelease(current.release, release);
        // Для серіалу перехід на наступну серію — не «перенесення», а нормальний хід подій.
        const postponed =
          changed &&
          current.release !== null &&
          release !== null &&
          release.date > current.release.date &&
          release.kind === current.release.kind &&
          release.episode?.episode === current.release.episode?.episode &&
          release.episode?.season === current.release.episode?.season;

        const season = datedSeason(details);
        const known = current.announcedSeason;
        const announcedSeason = season && known !== undefined && season.number > known ? season : null;

        const next: WatchlistItem = {
          ...current,
          title: details.title,
          originalTitle: details.originalTitle,
          posterPath: details.posterPath ?? current.posterPath,
          release,
          ...movieDates(details),
          nextSeason: details.nextSeason ?? null,
          announcedSeason: Math.max(known ?? 0, season?.number ?? 0),
          previousReleaseDate: changed ? (postponed ? current.release!.date : null) : current.previousReleaseDate,
          lastSyncedAt: Date.now(),
        };
        set((state) => ({ items: { ...state.items, [key]: next } }));

        return changed || announcedSeason
          ? { key, title: next.title, previous: current.release, next: release, announcedSeason }
          : null;
      },

      setReleaseType: (details, releaseType) => {
        const key = watchlistKey(details.mediaType, details.id);
        const current = get().items[key];
        if (!current) return;
        const next: WatchlistItem = {
          ...current,
          trackedReleaseType: releaseType,
          release: trackedRelease(details, releaseType),
          ...movieDates(details),
          previousReleaseDate: null, // «перенесено» стосувалося іншого релізу
        };
        set((state) => ({ items: { ...state.items, [key]: next } }));
      },

      patch: (key, patch) => {
        const current = get().items[key];
        if (!current) return;
        set((state) => ({ items: { ...state.items, [key]: { ...current, ...patch } } }));
      },

      replaceAll: (items) => {
        set({ items: Object.fromEntries(items.map((item) => [item.key, item])) as Record<WatchlistKey, WatchlistItem> });
      },
    }),
    {
      name: WATCHLIST_STORAGE_KEY,
      version: WATCHLIST_STORAGE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ items: state.items }),
      merge: (persisted, current) => {
        const stored = persisted as { items?: Record<WatchlistKey, StoredItem> } | undefined;
        return { ...current, items: upgradeItems(stored?.items ?? {}) };
      },
      onRehydrateStorage: () => () => {
        useWatchlist.setState({ hydrated: true });
      },
    },
  ),
);

// ───────────── Селектори та сортування ─────────────

export interface WatchlistSections {
  upcoming: WatchlistItem[];
  unknown: WatchlistItem[];
  released: WatchlistItem[];
}

/**
 * Майбутні — від найближчої до найдальшої (сьогоднішні першими),
 * без дати — за алфавітом, ті, що вже вийшли — від найсвіжіших.
 */
export function groupWatchlist(items: Iterable<WatchlistItem>, today: IsoDate): WatchlistSections {
  const sections: WatchlistSections = { upcoming: [], unknown: [], released: [] };
  for (const item of items) {
    const date = item.release?.date;
    if (!date) sections.unknown.push(item);
    else if (date >= today) sections.upcoming.push(item);
    else sections.released.push(item);
  }
  sections.upcoming.sort((a, b) => a.release!.date.localeCompare(b.release!.date) || a.title.localeCompare(b.title));
  sections.unknown.sort((a, b) => a.title.localeCompare(b.title, 'uk'));
  sections.released.sort((a, b) => b.release!.date.localeCompare(a.release!.date));
  return sections;
}

/** Найближча майбутня прем'єра — для віджета й сповіщень. */
export function nextUpcoming(items: Iterable<WatchlistItem>, today: IsoDate): WatchlistItem | null {
  return groupWatchlist(items, today).upcoming[0] ?? null;
}

// ───────────── Стан фільтрів екрана «Відстежую» ─────────────

export type MovieReleaseFilter = 'all' | TrackedReleaseType;

interface WatchlistFilterState {
  category: MediaType;
  movieFilter: MovieReleaseFilter;
  setCategory: (category: MediaType) => void;
  setMovieFilter: (movieFilter: MovieReleaseFilter) => void;
}

/** Зберігає активну вкладку та підфільтр між переходами на екран деталей та іншими вкладками. */
export const useWatchlistFilters = create<WatchlistFilterState>((set) => ({
  category: 'movie',
  movieFilter: 'all',
  setCategory: (category) => set({ category }),
  setMovieFilter: (movieFilter) => set({ movieFilter }),
}));
