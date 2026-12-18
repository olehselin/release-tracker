import { queryKeys } from '@/api/queries';
import { getMediaDetails } from '@/api/tmdb';
import { queryClient } from '@/lib/queryClient';
import { useWatchlist, type ReleaseChange, type WatchlistItem } from '@/store/watchlist';

/** Не смикаємо TMDB частіше, ніж раз на 6 годин для одного тайтла. */
const SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
const CONCURRENCY = 4;

type ChangeListener = (changes: ReleaseChange[]) => void;
const listeners = new Set<ChangeListener>();

/** Підписка на перенесення/оновлення дат (етап 4: перепланування сповіщень і календаря). */
export function onReleasesChanged(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const item = items[cursor++]!;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

async function syncItem(item: WatchlistItem): Promise<ReleaseChange | null> {
  // fetchQuery з staleTime: 0 — завжди свіжі дані, але результат одразу потрапляє
  // в кеш React Query і екран деталей відкриється миттєво.
  const details = await queryClient.fetchQuery({
    queryKey: queryKeys.details(item.mediaType, item.id),
    queryFn: ({ signal }) => getMediaDetails(item.mediaType, item.id, signal),
    staleTime: 0,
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
    const due = Object.values(useWatchlist.getState().items).filter(
      (item) => force || now - item.lastSyncedAt >= SYNC_INTERVAL_MS,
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

    if (changes.length > 0) listeners.forEach((listener) => listener(changes));
    return changes;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}
