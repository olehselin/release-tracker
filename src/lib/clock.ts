import { useSyncExternalStore } from 'react';
import { AppState, type NativeEventSubscription } from 'react-native';

import type { IsoDate } from '@/api/types';

import { todayIsoDate } from './date';

/**
 * Один спільний «годинник» на весь застосунок замість setInterval у кожній картці.
 * Тікає на межі кожної секунди (таймер показує Дні : Години : Хвилини : Секунди) і одразу
 * при поверненні застосунку з фону — JS-таймери в бекграунді на Android заморожуються.
 */
let now = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: NativeEventSubscription | null = null;

function emit() {
  now = Date.now();
  listeners.forEach((listener) => listener());
}

function scheduleNextSecond() {
  const delay = 1000 - (Date.now() % 1000) + 5;
  timer = setTimeout(() => {
    emit();
    scheduleNextSecond();
  }, delay);
}

function start() {
  emit();
  scheduleNextSecond();
  appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'active') emit();
  });
}

function stop() {
  if (timer) clearTimeout(timer);
  timer = null;
  appStateSub?.remove();
  appStateSub = null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

const getSnapshot = () => now;

/** Поточний час у мс, оновлюється щосекунди. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const getToday = () => todayIsoDate(new Date(now));

/** Сьогоднішня дата. На відміну від useNow, перемальовує компонент лише опівночі. */
export function useToday(): IsoDate {
  return useSyncExternalStore(subscribe, getToday, getToday);
}
