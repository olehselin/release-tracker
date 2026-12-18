import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { REMINDER_PRESETS } from '@/services/notifications';
import { colors, radius, spacing } from '@/theme/colors';

interface Props {
  selected: readonly number[];
  onChange: (days: number[]) => void;
  disabled?: boolean;
}

export function ReminderPicker({ selected, onChange, disabled = false }: Props) {
  const toggle = (days: number) => {
    const next = selected.includes(days) ? selected.filter((d) => d !== days) : [...selected, days];
    onChange(next.sort((a, b) => b - a));
  };

  return (
    <View style={styles.wrap}>
      {REMINDER_PRESETS.map((preset) => {
        const active = selected.includes(preset.days);
        return (
          <Pressable
            key={preset.days}
            onPress={() => toggle(preset.days)}
            disabled={disabled}
            style={[styles.chip, active && styles.chipActive, disabled && styles.disabled]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active, disabled }}
          >
            {active && <Ionicons name="checkmark" size={14} color={colors.text} />}
            <Text style={[styles.label, active && styles.labelActive]}>{preset.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.accentMuted, borderColor: colors.accent },
  disabled: { opacity: 0.5 },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },
  labelActive: { color: colors.text },
});
