import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { IsoDate, MediaDetails, MediaType, ReleaseInfo } from '@/api/types';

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
  release: ReleaseInfo | null;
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
}

interface WatchlistState {
  items: Record<WatchlistKey, WatchlistItem>;
  hydrated: boolean;

  add: (details: MediaDetails) => WatchlistItem;
  remove: (key: WatchlistKey) => WatchlistItem | undefined;
  /** Оновлює дані з TMDB; повертає зміну, якщо дата/тип релізу інші. */
  applyDetails: (details: MediaDetails) => ReleaseChange | null;
  patch: (key: WatchlistKey, patch: Partial<Pick<WatchlistItem, 'reminderDays' | 'notificationIds' | 'calendarEventId'>>) => void;
  /** Повна заміна (імпорт з бекапу, етап 5). */
  replaceAll: (items: WatchlistItem[]) => void;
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

      add: (details) => {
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
          release: details.release,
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

        const changed = !sameRelease(current.release, details.release);
        // Для серіалу перехід на наступну серію — не «перенесення», а нормальний хід подій.
        const postponed =
          changed &&
          current.release !== null &&
          details.release !== null &&
          details.release.date > current.release.date &&
          details.release.kind === current.release.kind &&
          details.release.episode?.episode === current.release.episode?.episode &&
          details.release.episode?.season === current.release.episode?.season;

        const next: WatchlistItem = {
          ...current,
          title: details.title,
          originalTitle: details.originalTitle,
          posterPath: details.posterPath ?? current.posterPath,
          release: details.release,
          previousReleaseDate: changed ? (postponed ? current.release!.date : null) : current.previousReleaseDate,
          lastSyncedAt: Date.now(),
        };
        set((state) => ({ items: { ...state.items, [key]: next } }));

        return changed ? { key, title: next.title, previous: current.release, next: details.release } : null;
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
