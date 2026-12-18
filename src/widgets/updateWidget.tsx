import { AppState, Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { useWatchlist } from '@/store/watchlist';

import { NextReleaseWidget, WIDGET_NAME } from './NextReleaseWidget';
import { computeWidgetData } from './widgetData';

let timer: ReturnType<typeof setTimeout> | null = null;

/** Перемальовує всі екземпляри віджета з поточного стану стору (не чекаючи запису в AsyncStorage). */
export function refreshWidget(): void {
  if (Platform.OS !== 'android') return;
  if (timer) clearTimeout(timer);
  // debounce: синхронізація може змінити десяток тайтлів поспіль
  timer = setTimeout(() => {
    timer = null;
    const data = computeWidgetData(Object.values(useWatchlist.getState().items));
    requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => <NextReleaseWidget data={data} />,
    }).catch((error: unknown) => {
      if (__DEV__) console.warn('[widget] update failed', error);
    });
  }, 500);
}

let started = false;

/** Віджет оновлюється при кожній зміні списку і при поверненні застосунку з фону (новий день). */
export function startWidgetSync(): void {
  if (started || Platform.OS !== 'android') return;
  started = true;

  useWatchlist.subscribe((state, prev) => {
    if (state.items !== prev.items) refreshWidget();
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active') refreshWidget();
  });
  refreshWidget();
}
