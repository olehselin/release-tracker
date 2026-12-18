import { useSyncExternalStore } from 'react';
import { AppState, type NativeEventSubscription } from 'react-native';

/**
 * Один спільний «годинник» на весь застосунок замість setInterval у кожній картці.
 * Тікає рівно на межі хвилини (таймер показує Дні : Години : Хвилини) і одразу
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

function scheduleNextMinute() {
  const delay = 60_000 - (Date.now() % 60_000) + 20;
  timer = setTimeout(() => {
    emit();
    scheduleNextMinute();
  }, delay);
}

function start() {
  emit();
  scheduleNextMinute();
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

/** Поточний час у мс, оновлюється щохвилини. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
