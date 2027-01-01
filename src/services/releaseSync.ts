import { queryKeys } from '@/api/queries';
import { getMediaDetails } from '@/api/tmdb';
import type { IsoDate } from '@/api/types';
import { todayIsoDate } from '@/lib/date';
import { runPool } from '@/lib/pool';
import { queryClient } from '@/lib/queryClient';
import { useWatchlist, type ReleaseChange, type WatchlistItem } from '@/store/watchlist';

/** Не смикаємо TMDB частіше, ніж раз на 6 годин для одного тайтла. */
const SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** Фільми, які вже вийшли або відстежуються в цифрі й ще не мають UA-платформ, перевіряємо частіше. */
const STREAMING_RETRY_INTERVAL_MS = 30 * 60 * 1000;
const CONCURRENCY = 4;

function isItemDueForSync(item: WatchlistItem, now: number, today: IsoDate): boolean {
  const elapsed = now - item.lastSyncedAt;
  if (elapsed >= SYNC_INTERVAL_MS) return true;

  if (item.mediaType === 'movie') {
    // Старі записи з AsyncStorage до появи підтримки українських стрімінгів — довантажуємо одразу.
    if (item.uaStreamingProviders === undefined) return true;

    const awaitingProviders =
      item.uaStreamingProviders.length === 0 &&
      (item.trackedReleaseType === 'digital' ||
        (item.release !== null && item.release.date <= today) ||
        (item.digitalReleaseDate != null && item.digitalReleaseDate <= today));

    if (awaitingProviders && elapsed >= STREAMING_RETRY_INTERVAL_MS) return true;
  }

  return false;
}

type ChangeListener = (changes: ReleaseChange[]) => void | Promise<void>;
const listeners = new Set<ChangeListener>();

/** Підписка на перенесення/оновлення дат (етап 4: перепланування сповіщень і календаря). */
export function onReleasesChanged(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function syncItem(item: WatchlistItem): Promise<ReleaseChange | null> {
  // fetchQuery з staleTime: 0 — завжди свіжі дані, але результат одразу потрапляє
  // в кеш React Query і екран деталей відкриється миттєво.
  const details = await queryClient.fetchQuery({
    queryKey: queryKeys.details(item.mediaType, item.id),
    queryFn: ({ signal }) => getMediaDetails(item.mediaType, item.id, signal),
    staleTime: 0,
    // У фоні React Query ставить повтори на паузу, і синхронізація зависла б.
    // Невдалий тайтл перевіриться наступного разу.
    retry: false,
  });
  return useWatchlist.getState().applyDetails(details);
}

let inFlight: Promise<ReleaseChange[]> | null = null;

/**
 * Тихо перевіряє дати релізів усіх відстежуваних тайтлів.
 * Помилки окремих тайтлів (немає мережі, 404) ігноруються — лишаються старі дані.
 */
export function syncReleases({ force = false }: { force?: boolean } = {}): Promise<ReleaseChange[]> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const now = Date.now();
    const today = todayIsoDate();
    const due = Object.values(useWatchlist.getState().items).filter(
      (item) => force || isItemDueForSync(item, now, today),
    );

    const changes: ReleaseChange[] = [];
    await runPool(due, CONCURRENCY, async (item) => {
      try {
        const change = await syncItem(item);
        if (change) changes.push(change);
      } catch (error) {
        if (__DEV__) console.warn(`[releaseSync] ${item.key}:`, error);
      }
    });

    if (changes.length > 0) await Promise.all([...listeners].map((listener) => listener(changes)));
    return changes;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}
