import type { MediaDetails } from '@/api/types';
import { useWatchlist, type ReleaseChange, type WatchlistItem, type WatchlistKey } from '@/store/watchlist';

import { moveReleaseEvent } from './calendar';
import { cancelReminders, rescheduleReminders, type PermissionResult } from './notifications';
import { onReleasesChanged } from './releaseSync';

/**
 * Оркестратор: тримає в узгодженому стані стор, сповіщення і подію в календарі.
 * Екрани викликають тільки ці функції, а не сервіси напряму.
 */

async function applyReminders(item: WatchlistItem, askPermission: boolean): Promise<PermissionResult | null> {
  const { ids, permission } = await rescheduleReminders(item, { askPermission });
  useWatchlist.getState().patch(item.key, { notificationIds: ids });
  return permission;
}

export async function trackTitle(details: MediaDetails): Promise<PermissionResult | null> {
  const item = useWatchlist.getState().add(details);
  return applyReminders(item, true);
}

/** Подію в календарі не видаляємо: це вже дані користувача в його календарі. */
export async function untrackTitle(key: WatchlistKey): Promise<void> {
  const removed = useWatchlist.getState().remove(key);
  if (removed) await cancelReminders(removed.notificationIds);
}

export async function setReminderDays(key: WatchlistKey, reminderDays: number[]): Promise<PermissionResult | null> {
  useWatchlist.getState().patch(key, { reminderDays });
  const item = useWatchlist.getState().items[key];
  return item ? applyReminders(item, true) : null;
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

  await applyReminders(item, false);

  if (item.calendarEventId) {
    const stillExists = await moveReleaseEvent(item.calendarEventId, item.title, item.release).catch(() => true);
    if (!stillExists) setCalendarEvent(item.key, null);
  }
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
      await applyReminders(item, false);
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
  onReleasesChanged((changes) => void handleReleaseChanges(changes));
}
