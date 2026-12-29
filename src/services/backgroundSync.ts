import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { WATCHLIST_STORAGE_KEY } from '@/store/keys';
import { useWatchlist } from '@/store/watchlist';

import { syncReleases } from './releaseSync';
import { startTrackingSync } from './tracking';

const TASK_NAME = 'release-sync';
/** Мінімум між запусками. Точний час обирає система залежно від батареї та мережі. */
const INTERVAL_MINUTES = 8 * 60;

/**
 * У збірках, зроблених до додавання expo-background-task, нативного модуля немає,
 * а звичайний import у такому разі кидає помилку на старті. Тому require — лише за наявності.
 */
const isSupported =
  Platform.OS !== 'web' &&
  requireOptionalNativeModule('ExpoBackgroundTask') !== null &&
  requireOptionalNativeModule('ExpoTaskManager') !== null;

const loadBackgroundTask = () => require('expo-background-task') as typeof import('expo-background-task');
const loadTaskManager = () => require('expo-task-manager') as typeof import('expo-task-manager');

function waitForHydration(): Promise<void> {
  if (useWatchlist.getState().hydrated) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = useWatchlist.subscribe((state) => {
      if (!state.hydrated) return;
      unsubscribe();
      resolve();
    });
  });
}

/** Має викликатися на верхньому рівні index.ts: у фоні React-компоненти не монтуються. */
export function defineBackgroundSync(): void {
  if (!isSupported) return;
  const { BackgroundTaskResult } = loadBackgroundTask();

  loadTaskManager().defineTask(TASK_NAME, async () => {
    try {
      await waitForHydration();
      startTrackingSync();
      await syncReleases();
      // Запити до AsyncStorage йдуть по черзі: читання гарантує, що стор уже записано,
      // перш ніж система зупинить процес. Інакше сповіщення могло б прийти двічі.
      await AsyncStorage.getItem(WATCHLIST_STORAGE_KEY);
      return BackgroundTaskResult.Success;
    } catch (error) {
      if (__DEV__) console.warn('[backgroundSync]', error);
      return BackgroundTaskResult.Failed;
    }
  });
}

export async function registerBackgroundSync(): Promise<void> {
  if (!isSupported) return;
  try {
    await loadBackgroundTask().registerTaskAsync(TASK_NAME, { minimumInterval: INTERVAL_MINUTES });
  } catch (error) {
    if (__DEV__) console.warn('[backgroundSync] register failed', error);
  }
}
