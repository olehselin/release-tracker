import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { WATCHLIST_STORAGE_KEY } from '@/store/keys';

import { NextReleaseWidget, WIDGET_NAME } from './NextReleaseWidget';
import { computeWidgetData, parsePersistedItems } from './widgetData';

/**
 * Викликається Android-ом у headless-режимі: при додаванні віджета, раз на 30 хв
 * (updatePeriodMillis) і при зміні розміру. Застосунок у цей момент може бути закритий,
 * тому дані беремо прямо з AsyncStorage.
 */
export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetInfo.widgetName !== WIDGET_NAME) return;

  switch (widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const raw = await AsyncStorage.getItem(WATCHLIST_STORAGE_KEY);
      renderWidget(<NextReleaseWidget data={computeWidgetData(parsePersistedItems(raw))} />);
      break;
    }
    default:
      // WIDGET_CLICK обробляється через OPEN_APP / OPEN_URI без JS
      break;
  }
}
