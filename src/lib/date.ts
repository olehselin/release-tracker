import type { IsoDate } from '@/api/types';

const MONTHS_GENITIVE = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня',
] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** Бере перші 10 символів з "YYYY-MM-DD" або ISO datetime; повертає null для порожніх/битих значень. */
export function toIsoDate(value: string | null | undefined): IsoDate | null {
  if (!value) return null;
  const match = ISO_DATE_RE.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/** Локальна північ указаного дня — прем'єра «настає» з початку доби в часовому поясі користувача. */
export function parseIsoDate(date: IsoDate): Date {
  const match = ISO_DATE_RE.exec(date);
  if (!match) throw new Error(`Invalid ISO date: ${date}`);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function todayIsoDate(now: Date = new Date()): IsoDate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Ручне форматування замість Intl: Hermes на частині Android-збірок
 * має урізаний ICU і віддає англійські назви місяців.
 */
export function formatDateUk(date: IsoDate, withYear = true): string {
  const d = parseIsoDate(date);
  const base = `${d.getDate()} ${MONTHS_GENITIVE[d.getMonth()]}`;
  return withYear ? `${base} ${d.getFullYear()}` : base;
}

export function yearOf(date: IsoDate | null): string | null {
  return date ? date.slice(0, 4) : null;
}
