import type { IsoDate } from '@/api/types';

import { parseIsoDate, todayIsoDate } from './date';

const DAY_SECONDS = 24 * 60 * 60;

export type CountdownState =
  | { status: 'upcoming'; days: number; hours: number; minutes: number; seconds: number }
  | { status: 'today' }
  | { status: 'released'; daysAgo: number };

/**
 * Відлік до локальної півночі дня прем'єри (TMDB не дає часу виходу для більшості регіонів).
 * Секунди округлюємо вгору, щоб 0:0:0:0 не з'являлося до самої півночі.
 */
export function getCountdown(date: IsoDate, nowMs: number): CountdownState {
  const today = todayIsoDate(new Date(nowMs));
  if (date === today) return { status: 'today' };

  const target = parseIsoDate(date).getTime();
  if (date < today) {
    const daysAgo = Math.round((parseIsoDate(today).getTime() - target) / (DAY_SECONDS * 1000));
    return { status: 'released', daysAgo };
  }

  const totalSeconds = Math.ceil((target - nowMs) / 1000);
  return {
    status: 'upcoming',
    days: Math.floor(totalSeconds / DAY_SECONDS),
    hours: Math.floor((totalSeconds % DAY_SECONDS) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

/** Українська множина: 1 день, 2 дні, 5 днів. */
export function pluralUk(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
