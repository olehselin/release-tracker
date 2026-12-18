import type { IsoDate, MediaType, ReleaseInfo } from '@/api/types';
import { parseIsoDate, todayIsoDate } from '@/lib/date';
import { describeRelease } from '@/lib/releaseLabel';
import type { WatchlistItem } from '@/store/watchlist';

/**
 * Тут немає імпорту Zustand-стору: віджет рендериться в headless JS,
 * коли застосунок закритий, тож читаємо сирий JSON з AsyncStorage самі.
 */

export interface WidgetData {
  next: {
    id: number;
    mediaType: MediaType;
    title: string;
    posterUrl: string | null;
    releaseLabel: string;
    daysLeft: number;
  } | null;
  /** Скільки ще майбутніх прем'єр у списку, крім найближчої. */
  moreCount: number;
  totalTracked: number;
}

const EMPTY: WidgetData = { next: null, moreCount: 0, totalTracked: 0 };

type MinimalItem = Pick<WatchlistItem, 'id' | 'mediaType' | 'title' | 'posterPath'> & { release: ReleaseInfo | null };

function isMinimalItem(value: unknown): value is MinimalItem {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const release = v.release as Record<string, unknown> | null | undefined;
  return (
    typeof v.id === 'number' &&
    (v.mediaType === 'movie' || v.mediaType === 'tv') &&
    typeof v.title === 'string' &&
    (release === null || (typeof release === 'object' && typeof release?.date === 'string'))
  );
}

/** Розбирає те, що zustand/persist записав в AsyncStorage: `{ state: { items }, version }`. */
export function parsePersistedItems(raw: string | null): MinimalItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { state?: { items?: Record<string, unknown> } };
    return Object.values(parsed.state?.items ?? {}).filter(isMinimalItem);
  } catch {
    return [];
  }
}

function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000);
}

export function computeWidgetData(items: readonly MinimalItem[], now: Date = new Date()): WidgetData {
  if (items.length === 0) return EMPTY;
  const today = todayIsoDate(now);

  const upcoming = items
    .filter((item): item is MinimalItem & { release: ReleaseInfo } => item.release !== null && item.release.date >= today)
    .sort((a, b) => a.release.date.localeCompare(b.release.date));

  const first = upcoming[0];
  if (!first) return { next: null, moreCount: 0, totalTracked: items.length };

  return {
    next: {
      id: first.id,
      mediaType: first.mediaType,
      title: first.title,
      posterUrl: first.posterPath ? `https://image.tmdb.org/t/p/w185${first.posterPath}` : null,
      releaseLabel: describeRelease(first.release),
      daysLeft: daysBetween(today, first.release.date),
    },
    moreCount: upcoming.length - 1,
    totalTracked: items.length,
  };
}
