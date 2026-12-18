import type { IsoDate } from '@/api/types';

import { parseIsoDate, todayIsoDate } from './date';

const MINUTE = 60_000;
const DAY_MINUTES = 24 * 60;

export type CountdownState =
  | { status: 'upcoming'; days: number; hours: number; minutes: number }
  | { status: 'today' }
  | { status: 'released'; daysAgo: number };

/**
 * Відлік до локальної півночі дня прем'єри (TMDB не дає часу виходу для більшості регіонів).
 * Хвилини округлюємо вгору: за 30 секунд до півночі показуємо 0:0:1, а не 0:0:0.
 */
export function getCountdown(date: IsoDate, nowMs: number): CountdownState {
  const today = todayIsoDate(new Date(nowMs));
  if (date === today) return { status: 'today' };

  const target = parseIsoDate(date).getTime();
  if (date < today) {
    const daysAgo = Math.round((parseIsoDate(today).getTime() - target) / (DAY_MINUTES * MINUTE));
    return { status: 'released', daysAgo };
  }

  const totalMinutes = Math.ceil((target - nowMs) / MINUTE);
  return {
    status: 'upcoming',
    days: Math.floor(totalMinutes / DAY_MINUTES),
    hours: Math.floor((totalMinutes % DAY_MINUTES) / 60),
    minutes: totalMinutes % 60,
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
