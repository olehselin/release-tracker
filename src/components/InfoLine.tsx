import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  icon: ComponentProps<typeof Ionicons>['name'];
  text: string;
  color: string;
}

/** Короткий рядок з іконкою: повторний показ, наступна серія, новий сезон. */
export function InfoLine({ icon, text, color }: Props) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={14} color={color} />
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { flexShrink: 1, fontSize: 12, fontWeight: '600' },
});
