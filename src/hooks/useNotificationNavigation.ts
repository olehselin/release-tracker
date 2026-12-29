import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';

import { isReleaseNotificationData } from '@/services/notifications';
import { Platform } from 'react-native';

function openFromResponse(response: Notifications.NotificationResponse | null) {
  const data = response?.notification.request.content.data;
  if (!isReleaseNotificationData(data)) return;
  router.push({ pathname: '/details/[type]/[id]', params: { type: data.mediaType, id: String(data.id) } });
}

/** Тап по сповіщенню відкриває екран деталей — і з фону, і з холодного старту. */
export function useNotificationNavigation() {
  useEffect(() => {
if (Platform.OS === 'web') return;

    openFromResponse(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(openFromResponse);
    return () => sub.remove();
  }, []);
}
