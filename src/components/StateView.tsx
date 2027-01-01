import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colors, radius, spacing } from '@/theme/colors';

type Props =
  | { kind: 'loading' }
  | {
      kind: 'empty';
      title: string;
      hint?: string;
      icon?: ComponentProps<typeof Ionicons>['name'];
      actionLabel?: string;
      onAction?: () => void;
    }
  | { kind: 'error'; message: string; onRetry?: () => void };

export function StateView(props: Props) {
  if (props.kind === 'loading') {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (props.kind === 'error') {
    return (
      <View style={styles.container}>
        <Ionicons name="cloud-offline-outline" size={40} color={colors.textMuted} />
        <Text style={styles.title}>{props.message}</Text>
        {props.onRetry && (
          <Pressable onPress={props.onRetry} style={styles.button} accessibilityRole="button">
            <Text style={styles.buttonText}>Спробувати ще</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Ionicons name={props.icon ?? 'search-outline'} size={40} color={colors.textMuted} />
      <Text style={styles.title}>{props.title}</Text>
      {props.hint && <Text style={styles.hint}>{props.hint}</Text>}
      {props.actionLabel && props.onAction && (
        <Pressable
          onPress={props.onAction}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{props.actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl * 2,
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  button: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: colors.text, fontWeight: '600' },
});
