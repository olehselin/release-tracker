import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar';

import type { ReleaseInfo } from '@/api/types';
import { parseIsoDate } from '@/lib/date';
import { describeRelease } from '@/lib/releaseLabel';

export class CalendarError extends Error {
  constructor(
    message: string,
    readonly reason: 'permission' | 'no-calendar' | 'no-date' | 'failed',
  ) {
    super(message);
    this.name = 'CalendarError';
  }
}

async function ensureCalendarPermission(): Promise<void> {
  const current = await Calendar.getCalendarPermissions();
  if (current.granted) return;
  if (!current.canAskAgain) {
    throw new CalendarError('Доступ до календаря заборонено. Увімкни його в налаштуваннях застосунку.', 'permission');
  }
  const requested = await Calendar.requestCalendarPermissions();
  if (!requested.granted) throw new CalendarError('Без доступу до календаря подію не додати.', 'permission');
}

/**
 * Android: основний календар Google-акаунта (`isPrimary`) — подія одразу
 * синхронізується з Google Календарем. Далі — будь-який основний календар,
 * далі — будь-який, у який можна писати.
 * iOS: системний календар за замовчуванням.
 */
async function pickTargetCalendar(): Promise<Calendar.ExpoCalendar> {
  const calendars = (await Calendar.getCalendars(Calendar.EntityTypes.EVENT)).filter(
    (calendar) => calendar.allowsModifications,
  );

  if (Platform.OS === 'ios') {
    try {
      const fallback = Calendar.getDefaultCalendarSync();
      if (fallback.allowsModifications) return fallback;
    } catch {
      // нема календаря за замовчуванням — шукаємо нижче
    }
  }

  const ownerLevel = (calendar: Calendar.ExpoCalendar) =>
    calendar.accessLevel === Calendar.CalendarAccessLevel.OWNER ||
    calendar.accessLevel === Calendar.CalendarAccessLevel.ROOT;

  const picked =
    calendars.find((c) => c.isPrimary && c.source.type === 'com.google') ??
    calendars.find((c) => c.isPrimary) ??
    calendars.find((c) => ownerLevel(c) && c.isVisible !== false) ??
    calendars[0];

  if (!picked) throw new CalendarError('На пристрої немає календаря, у який можна додати подію.', 'no-calendar');
  return picked;
}

/**
 * Подія на весь день. Android зберігає all-day події в UTC, тому межі —
 * північ UTC того ж календарного дня (інакше подія «з'їде» на день у часових поясах UTC+).
 */
function allDayRange(date: string) {
  const local = parseIsoDate(date);
  const start = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));
  const end = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate() + 1));
  return { startDate: start, endDate: end, allDay: true, timeZone: 'UTC' };
}

export interface CalendarEventResult {
  eventId: string;
  calendarTitle: string;
}

export async function addReleaseToCalendar(title: string, release: ReleaseInfo | null): Promise<CalendarEventResult> {
  if (!release) throw new CalendarError('Дата прем’єри ще невідома.', 'no-date');

  await ensureCalendarPermission();
  const calendar = await pickTargetCalendar();

  try {
    const event = await calendar.createEvent({
      title: `🎬 ${title}`,
      notes: `${describeRelease(release)}\n\nДодано з Release Tracker`,
      ...allDayRange(release.date),
    });
    return { eventId: event.id, calendarTitle: calendar.title };
  } catch (error) {
    throw new CalendarError(error instanceof Error ? error.message : 'Не вдалося створити подію', 'failed');
  }
}

async function getEvent(eventId: string): Promise<Calendar.ExpoCalendarEvent | null> {
  try {
    return await Calendar.ExpoCalendarEvent.get(eventId);
  } catch {
    return null; // подію видалили вручну або календар відключено
  }
}

/**
 * Переносить подію на нову дату. Без запиту дозволів — викликається з тихої синхронізації.
 * @returns false, якщо події більше немає (тоді варто забути її id).
 */
export async function moveReleaseEvent(eventId: string, title: string, release: ReleaseInfo | null): Promise<boolean> {
  if (!release) return true; // дату прибрали з TMDB — подію лишаємо як є
  const permission = await Calendar.getCalendarPermissions();
  if (!permission.granted) return true;

  const event = await getEvent(eventId);
  if (!event) return false;

  await event.update({
    title: `🎬 ${title}`,
    notes: `${describeRelease(release)}\n\nДодано з Release Tracker`,
    ...allDayRange(release.date),
  });
  return true;
}

export async function removeReleaseEvent(eventId: string): Promise<void> {
  const permission = await Calendar.getCalendarPermissions();
  if (!permission.granted) return;
  const event = await getEvent(eventId);
  await event?.delete();
}

/** Чи подія ще існує в календарі (користувач міг видалити її вручну). */
export async function calendarEventExists(eventId: string): Promise<boolean> {
  const permission = await Calendar.getCalendarPermissions();
  if (!permission.granted) return true; // не можемо перевірити — не губимо id
  return (await getEvent(eventId)) !== null;
}
