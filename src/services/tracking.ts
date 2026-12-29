import type { MediaDetails, TrackedReleaseType } from '@/api/types';
import { useWatchlist, watchlistKey, type ReleaseChange, type WatchlistKey } from '@/store/watchlist';

import { moveReleaseEvent } from './calendar';
import { cancelReminders, notifySeasonDate, rescheduleReminders, type PermissionResult } from './notifications';
import { onReleasesChanged } from './releaseSync';

/**
 * Оркестратор: тримає в узгодженому стані стор, сповіщення і подію в календарі.
 * Екрани викликають тільки ці функції, а не сервіси напряму.
 */

const reminderQueues = new Map<WatchlistKey, Promise<PermissionResult | null>>();

/**
 * Планування одного тайтла йде строго по черзі: інакше швидке перемикання або синхронізація
 * паралельно запланували б два набори нагадувань, і один із них уже не можна було б скасувати.
 */
function applyReminders(key: WatchlistKey, askPermission: boolean): Promise<PermissionResult | null> {
  const run = async () => {
    const item = useWatchlist.getState().items[key];
    if (!item) return null;
    const { ids, permission } = await rescheduleReminders(item, { askPermission });
    if (key in useWatchlist.getState().items) useWatchlist.getState().patch(key, { notificationIds: ids });
    else await cancelReminders(ids); // тайтл прибрали, поки планували
    return permission;
  };
  const next = (reminderQueues.get(key) ?? Promise.resolve(null)).then(run, run);
  reminderQueues.set(key, next);
  return next;
}

async function moveCalendarEvent(key: WatchlistKey): Promise<void> {
  const item = useWatchlist.getState().items[key];
  if (!item?.calendarEventId) return;
  const stillExists = await moveReleaseEvent(item.calendarEventId, item.title, item.release).catch(() => true);
  if (!stillExists) setCalendarEvent(key, null);
}

export async function trackTitle(
  details: MediaDetails,
  releaseType?: TrackedReleaseType,
): Promise<PermissionResult | null> {
  const item = useWatchlist.getState().add(details, releaseType);
  return applyReminders(item.key, true);
}

/** Кіно ↔ цифра: нова дата в сторі, нагадуваннях і події календаря. */
export async function changeReleaseType(
  details: MediaDetails,
  releaseType: TrackedReleaseType,
): Promise<PermissionResult | null> {
  const key = watchlistKey(details.mediaType, details.id);
  useWatchlist.getState().setReleaseType(details, releaseType);
  const [permission] = await Promise.all([applyReminders(key, true), moveCalendarEvent(key)]);
  return permission;
}

/** Подію в календарі не видаляємо: це вже дані користувача в його календарі. */
export async function untrackTitle(key: WatchlistKey): Promise<void> {
  const removed = useWatchlist.getState().remove(key);
  if (removed) await cancelReminders(removed.notificationIds);
}

export async function setReminderDays(key: WatchlistKey, reminderDays: number[]): Promise<PermissionResult | null> {
  useWatchlist.getState().patch(key, { reminderDays });
  return applyReminders(key, true);
}

export function setCalendarEvent(key: WatchlistKey, calendarEventId: string | null) {
  useWatchlist.getState().patch(key, { calendarEventId });
}

/** Свіжі деталі з екрана деталей → стор; якщо дата змінилась — переплановуємо. */
export async function refreshTrackedFromDetails(details: MediaDetails): Promise<void> {
  const change = useWatchlist.getState().applyDetails(details);
  if (change) await handleReleaseChanges([change]);
}

async function handleReleaseChange(change: ReleaseChange) {
  const item = useWatchlist.getState().items[change.key];
  if (!item) return;

  if (change.announcedSeason) await notifySeasonDate(item, change.announcedSeason);
  await applyReminders(item.key, false);
  await moveCalendarEvent(item.key);
}

export async function handleReleaseChanges(changes: ReleaseChange[]): Promise<void> {
  await Promise.all(
    changes.map((change) =>
      handleReleaseChange(change).catch((error) => {
        if (__DEV__) console.warn(`[tracking] ${change.key}:`, error);
      }),
    ),
  );
}

/**
 * Нагадування з днями «за N днів» могли не запланувати раніше (дата була далеко
 * або не було дозволу). Раз на старт переплановуємо все без запиту дозволу —
 * це дешево і самовиправляє розсинхрон після перевстановлення/відновлення бекапу.
 */
export async function reconcileAllReminders(): Promise<void> {
  const items = Object.values(useWatchlist.getState().items);
  for (const item of items) {
    try {
      await applyReminders(item.key, false);
    } catch (error) {
      if (__DEV__) console.warn(`[tracking] reconcile ${item.key}:`, error);
    }
  }
}

let subscribed = false;

/** Викликається один раз зі старту застосунку. */
export function startTrackingSync() {
  if (subscribed) return;
  subscribed = true;
  onReleasesChanged(handleReleaseChanges);
}
