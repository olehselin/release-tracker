import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import type { MediaType, NextSeason } from '@/api/types';
import { parseIsoDate } from '@/lib/date';
import { pluralUk } from '@/lib/countdown';
import { describeNextSeason, describeRelease } from '@/lib/releaseLabel';
import type { WatchlistItem } from '@/store/watchlist';

/** Має збігатися з `defaultChannel` плагіна expo-notifications в app.config.ts. */
export const RELEASES_CHANNEL_ID = 'releases';

/** О котрій годині надсилати нагадування (локальний час). */
export const REMINDER_HOUR = 10;

export interface ReminderPreset {
  days: number;
  label: string;
}

export const REMINDER_PRESETS: readonly ReminderPreset[] = [
  { days: 30, label: 'За 30 днів' },
  { days: 14, label: 'За 2 тижні' },
  { days: 7, label: 'За 7 днів' },
  { days: 3, label: 'За 3 дні' },
  { days: 1, label: 'За 1 день' },
  { days: 0, label: 'У день прем’єри' },
];

export interface ReleaseNotificationData extends Record<string, unknown> {
  mediaType: MediaType;
  id: number;
}

// Показувати сповіщення, навіть якщо застосунок відкритий.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let channelReady: Promise<void> | null = null;

/**
 * Android 8+: сповіщення без каналу не показуються, а на Android 13+ системний
 * запит POST_NOTIFICATIONS з'являється лише після створення хоча б одного каналу.
 */
export function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  channelReady ??= Notifications.setNotificationChannelAsync(RELEASES_CHANNEL_ID, {
    name: 'Прем’єри',
    description: 'Нагадування про вихід фільмів і серіалів',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#E50914',
  }).then(() => undefined);
  return channelReady;
}

export type PermissionResult = 'granted' | 'denied' | 'blocked';

/**
 * @param ask — показувати системний діалог. Під час тихої синхронізації — false,
 *              щоб не смикати користувача без його дії.
 */
export async function ensureNotificationPermission(ask: boolean): Promise<PermissionResult> {
  await ensureNotificationChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!ask) return 'denied';
  if (!current.canAskAgain) return 'blocked';

  const requested = await Notifications.requestPermissionsAsync();
  if (requested.granted) return 'granted';
  return requested.canAskAgain ? 'denied' : 'blocked';
}

export async function getNotificationPermission(): Promise<PermissionResult> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  return current.canAskAgain ? 'denied' : 'blocked';
}

export interface PlannedReminder {
  days: number;
  fireAt: Date;
  title: string;
  body: string;
}

/** Чиста функція: які нагадування треба запланувати (минулі відкидаються). */
export function planReminders(item: WatchlistItem, now: Date = new Date()): PlannedReminder[] {
  const release = item.release;
  if (!release) return [];

  const releaseDay = parseIsoDate(release.date);
  const description = describeRelease(release);
  const uniqueDays = [...new Set(item.reminderDays)].sort((a, b) => b - a);

  return uniqueDays.flatMap((days) => {
    const fireAt = new Date(releaseDay);
    fireAt.setDate(fireAt.getDate() - days);
    fireAt.setHours(REMINDER_HOUR, 0, 0, 0);
    if (fireAt.getTime() <= now.getTime()) return [];

    const title =
      days === 0
        ? `🎬 «${item.title}» — уже сьогодні!`
        : `«${item.title}» — через ${days} ${pluralUk(days, 'день', 'дні', 'днів')}`;
    return [{ days, fireAt, title, body: description }];
  });
}

export async function cancelReminders(notificationIds: readonly string[]): Promise<void> {
  await Promise.all(
    notificationIds.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)),
  );
}

/**
 * Скасовує старі нагадування тайтла і планує нові. Повертає нові id
 * (порожній масив, якщо дозволу немає, дати немає або всі дати в минулому).
 */
export async function rescheduleReminders(item: WatchlistItem, { askPermission }: { askPermission: boolean }) {
  await cancelReminders(item.notificationIds);

  const planned = planReminders(item);
  if (planned.length === 0) {
    // Дати ще немає: дозвіл просимо зараз, бо коли її оголосять, застосунок може бути закритий.
    const waiting = askPermission && !item.release && item.reminderDays.length > 0;
    return { ids: [] as string[], permission: waiting ? await ensureNotificationPermission(true) : null };
  }

  const permission = await ensureNotificationPermission(askPermission);
  if (permission !== 'granted') return { ids: [] as string[], permission };

  const data: ReleaseNotificationData = { mediaType: item.mediaType, id: item.id };
  const ids = await Promise.all(
    planned.map((reminder) =>
      Notifications.scheduleNotificationAsync({
        content: { title: reminder.title, body: reminder.body, data },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.fireAt,
          channelId: RELEASES_CHANNEL_ID,
        },
      }),
    ),
  );
  return { ids, permission };
}

/** Одразу повідомляє, що стала відома дата нового сезону. Дозвіл тут не запитуємо. */
export async function notifySeasonDate(item: WatchlistItem, season: NextSeason): Promise<void> {
  if ((await ensureNotificationPermission(false)) !== 'granted') return;

  const data: ReleaseNotificationData = { mediaType: item.mediaType, id: item.id };
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `«${item.title}»: відома дата нового сезону`,
      body: describeNextSeason(season),
      data,
    },
    trigger: { channelId: RELEASES_CHANNEL_ID },
  });
}

export function isReleaseNotificationData(value: unknown): value is ReleaseNotificationData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return (data.mediaType === 'movie' || data.mediaType === 'tv') && typeof data.id === 'number';
}
