import { useEffect } from 'react';
import { AppState } from 'react-native';

import { registerBackgroundSync } from '@/services/backgroundSync';
import { ensureNotificationChannel } from '@/services/notifications';
import { syncReleases } from '@/services/releaseSync';
import { reconcileAllReminders, startTrackingSync } from '@/services/tracking';
import { useWatchlist } from '@/store/watchlist';
import { startWidgetSync } from '@/widgets/updateWidget';

/**
 * Після відновлення стору: створює канал сповіщень, підписує перепланування
 * на зміни дат, звіряє нагадування і запускає тиху синхронізацію.
 * Синхронізація повторюється щоразу, коли застосунок стає активним.
 */
export function useReleaseSync() {
  const hydrated = useWatchlist((state) => state.hydrated);

  useEffect(() => {
    if (!hydrated) return;

    startTrackingSync();
    startWidgetSync();
    void registerBackgroundSync();
    void ensureNotificationChannel()
      .then(reconcileAllReminders)
      .then(() => syncReleases());

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncReleases();
    });
    return () => sub.remove();
  }, [hydrated]);
}
