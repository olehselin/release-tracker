import { useCallback, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { queryKeys } from '@/api/queries';
import { getMediaDetails } from '@/api/tmdb';
import type { MediaType, TrackedReleaseType } from '@/api/types';
import { queryClient } from '@/lib/queryClient';
import type { PermissionResult } from '@/services/notifications';
import { trackTitle, untrackTitle } from '@/services/tracking';
import { useWatchlist, watchlistKey } from '@/store/watchlist';

export function alertIfNotificationsBlocked(permission: PermissionResult | null) {
  if (permission !== 'blocked') return;
  Alert.alert(
    'Сповіщення вимкнені',
    'Тайтл додано, але нагадування не прийдуть, доки ти не дозволиш сповіщення в налаштуваннях.',
    [
      { text: 'Пізніше', style: 'cancel' },
      { text: 'Налаштування', onPress: () => void Linking.openSettings() },
    ],
  );
}

/**
 * Додавання/видалення з відстежуваних. Для додавання потрібні деталі
 * (точна дата релізу для UA / наступна серія), тому спершу беремо їх із кешу або TMDB.
 */
export function useWatchlistToggle(mediaType: MediaType, id: number) {
  const key = watchlistKey(mediaType, id);
  const isTracked = useWatchlist((state) => key in state.items);
  const [pending, setPending] = useState(false);

  const toggle = useCallback(async (releaseType?: TrackedReleaseType) => {
    if (key in useWatchlist.getState().items) {
      await untrackTitle(key);
      return;
    }

    setPending(true);
    try {
      const details = await queryClient.fetchQuery({
        queryKey: queryKeys.details(mediaType, id),
        queryFn: ({ signal }) => getMediaDetails(mediaType, id, signal),
      });
      const permission = await trackTitle(details, releaseType);
      alertIfNotificationsBlocked(permission);
    } catch (error) {
      Alert.alert('Не вдалося додати', error instanceof Error ? error.message : 'Спробуй ще раз');
    } finally {
      setPending(false);
    }
  }, [key, mediaType, id]);

  return { isTracked, pending, toggle };
}
