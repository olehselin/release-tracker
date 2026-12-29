import { StyleSheet, Text, View } from 'react-native';

import type { IsoDate } from '@/api/types';
import { useNow } from '@/lib/clock';
import { getCountdown, pluralUk } from '@/lib/countdown';
import { colors, radius, spacing } from '@/theme/colors';

interface Props {
  date: IsoDate;
  size?: 'sm' | 'lg';
}

const pad = (n: number) => String(n).padStart(2, '0');

export function Countdown({ date, size = 'sm' }: Props) {
  const now = useNow();
  const state = getCountdown(date, now);
  const lg = size === 'lg';

  if (state.status === 'today') {
    return (
      <View style={[styles.banner, styles.todayBanner, lg && styles.bannerLg]}>
        <Text style={[styles.bannerText, lg && styles.bannerTextLg]}>🎬 Уже сьогодні!</Text>
      </View>
    );
  }

  if (state.status === 'released') {
    const label =
      state.daysAgo === 1
        ? 'Вийшло вчора'
        : `Вийшло ${state.daysAgo} ${pluralUk(state.daysAgo, 'день', 'дні', 'днів')} тому`;
    return <Text style={[styles.released, lg && styles.releasedLg]}>{label}</Text>;
  }

  const units = [
    { value: String(state.days), label: pluralUk(state.days, 'день', 'дні', 'днів') },
    { value: pad(state.hours), label: 'год' },
    { value: pad(state.minutes), label: 'хв' },
    { value: pad(state.seconds), label: 'с' },
  ];

  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Залишилося ${state.days} ${pluralUk(state.days, 'день', 'дні', 'днів')}, ${state.hours} ${pluralUk(state.hours, 'година', 'години', 'годин')}, ${state.minutes} ${pluralUk(state.minutes, 'хвилина', 'хвилини', 'хвилин')}`}
    >
      {units.map((unit, index) => (
        <View key={unit.label + index} style={styles.row}>
          {index > 0 && <Text maxFontSizeMultiplier={1.1} style={[styles.separator, lg && styles.separatorLg]}>:</Text>}
          <View style={[styles.cell, lg && styles.cellLg]}>
            <Text maxFontSizeMultiplier={1.1} style={[styles.value, lg && styles.valueLg]}>{unit.value}</Text>
            <Text maxFontSizeMultiplier={1.1} style={[styles.unit, lg && styles.unitLg]}>{unit.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  cell: {
    minWidth: 40,
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  cellLg: { minWidth: 64, paddingVertical: spacing.md, borderRadius: radius.md },
  value: { color: colors.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  valueLg: { fontSize: 28 },
  unit: { color: colors.textMuted, fontSize: 10 },
  unitLg: { fontSize: 12, marginTop: 2 },
  separator: { color: colors.textMuted, fontSize: 16, fontWeight: '700', marginHorizontal: 2 },
  separatorLg: { fontSize: 24, marginHorizontal: 3 },
  banner: { alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.sm },
  bannerLg: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: spacing.lg, borderRadius: radius.md },
  todayBanner: { backgroundColor: colors.accent },
  bannerText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  bannerTextLg: { fontSize: 20 },
  released: { color: colors.success, fontSize: 14, fontWeight: '600' },
  releasedLg: { fontSize: 18 },
});
