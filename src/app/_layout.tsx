import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useNotificationNavigation } from '@/hooks/useNotificationNavigation';
import { useReleaseSync } from '@/hooks/useReleaseSync';
import { queryClient } from '@/lib/queryClient';
import { colors } from '@/theme/colors';

// React Query на RN не знає про "фокус вікна" — прив'язуємо до AppState.
function onAppStateChange(status: AppStateStatus) {
  focusManager.setFocused(status === 'active');
}

export default function RootLayout() {
  useReleaseSync();
  useNotificationNavigation();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
    const sub = AppState.addEventListener('change', onAppStateChange);
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '600' },
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="details/[type]/[id]" options={{ title: '' }} />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
