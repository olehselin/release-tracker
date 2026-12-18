import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './src/widgets/widget-task-handler';

// Обробник віджета має бути зареєстрований до старту JS-застосунку:
// Android викликає його в headless-режимі, навіть коли додаток закритий.
if (Platform.OS === 'android') {
  registerWidgetTaskHandler(widgetTaskHandler);
}

// expo-router/entry — обов'язково останнім імпортом.
import 'expo-router/entry';
