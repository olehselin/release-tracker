import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';

import { ActionButton } from '@/components/ActionButton';
import { applyImport, exportBackup, pickBackup, type ImportMode } from '@/services/backup';
import { ensureNotificationPermission, getNotificationPermission, type PermissionResult } from '@/services/notifications';
import { reconcileAllReminders } from '@/services/tracking';
import { useWatchlist } from '@/store/watchlist';
import { colors, radius, spacing } from '@/theme/colors';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Невідома помилка';
}

function askImportMode(importedCount: number, currentCount: number): Promise<ImportMode | null> {
  if (currentCount === 0) return Promise.resolve('replace');
  return new Promise((resolve) => {
    Alert.alert(
      'Імпорт списку',
      `У файлі: ${importedCount}. Зараз у списку: ${currentCount}.`,
      [
        { text: 'Скасувати', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Замінити', style: 'destructive', onPress: () => resolve('replace') },
        { text: 'Об’єднати', onPress: () => resolve('merge') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

export default function SettingsScreen() {
  const count = useWatchlist((state) => Object.keys(state.items).length);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [permission, setPermission] = useState<PermissionResult | null>(null);

  const refreshPermission = useCallback(() => void getNotificationPermission().then(setPermission), []);
  useEffect(() => {
    refreshPermission();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refreshPermission());
    return () => sub.remove();
  }, [refreshPermission]);

  const onExport = async () => {
    setBusy('export');
    try {
      await exportBackup();
    } catch (error) {
      Alert.alert('Експорт не вдався', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const onImport = async () => {
    setBusy('import');
    try {
      const items = await pickBackup();
      if (!items) return;
      const mode = await askImportMode(items.length, Object.keys(useWatchlist.getState().items).length);
      if (!mode) return;
      const total = await applyImport(items, mode);
      Alert.alert('Готово', `У списку тепер ${total}. Дати релізів оновлюються у фоні.`);
    } catch (error) {
      Alert.alert('Імпорт не вдався', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const onNotifications = async () => {
    if (permission === 'blocked') {
      void Linking.openSettings();
      return;
    }
    const result = await ensureNotificationPermission(true);
    setPermission(result);
    if (result === 'granted') await reconcileAllReminders();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Card title="Бекап" hint={`Відстежую: ${count}. Файл JSON можна зберегти на Google Диск або в Telegram.`}>
        <ActionButton
          label="Експортувати в JSON"
          icon="share-outline"
          loading={busy === 'export'}
          disabled={busy !== null || count === 0}
          onPress={() => void onExport()}
        />
        <ActionButton
          label="Імпортувати з JSON"
          icon="download-outline"
          loading={busy === 'import'}
          disabled={busy !== null}
          onPress={() => void onImport()}
        />
      </Card>

      <Card
        title="Сповіщення"
        hint={
          permission === 'granted'
            ? 'Дозволено. Нагадування приходять о 10:00.'
            : 'Без дозволу нагадування про прем’єри не прийдуть.'
        }
      >
        {permission !== 'granted' && permission !== null && (
          <ActionButton
            label={permission === 'blocked' ? 'Відкрити налаштування' : 'Дозволити сповіщення'}
            icon="notifications-outline"
            variant="primary"
            onPress={() => void onNotifications()}
          />
        )}
      </Card>

      <Card
        title="Віджет"
        hint="Утримуй порожнє місце на головному екрані → Віджети → Release Tracker → «Найближча прем’єра». Оновлюється при змінах у списку і кожні 30 хвилин."
      />

      <Text style={styles.footer}>
        Release Tracker {Constants.expoConfig?.version ?? ''}
        {'\n'}Дані про фільми та серіали надає TMDB. Цей продукт використовує TMDB API, але не схвалений і не
        сертифікований TMDB.
      </Text>
    </ScrollView>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {hint && <Text style={styles.hint}>{hint}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  footer: { color: colors.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: spacing.md },
});
