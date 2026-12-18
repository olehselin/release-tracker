import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { MediaType } from '@/api/types';
import { useWatchlistToggle } from '@/hooks/useWatchlistToggle';
import { colors } from '@/theme/colors';

interface Props {
  mediaType: MediaType;
  id: number;
  title: string;
}

/** Компактна кнопка-закладка для карток пошуку. */
export function TrackButton({ mediaType, id, title }: Props) {
  const { isTracked, pending, toggle } = useWatchlistToggle(mediaType, id);

  return (
    <Pressable
      onPress={() => void toggle()}
      disabled={pending}
      hitSlop={12}
      style={styles.button}
      accessibilityRole="button"
      accessibilityState={{ selected: isTracked, busy: pending }}
      accessibilityLabel={isTracked ? `Прибрати «${title}» з відстежуваних` : `Відстежувати «${title}»`}
    >
      {pending ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <Ionicons name={isTracked ? 'bookmark' : 'bookmark-outline'} size={22} color={isTracked ? colors.accent : colors.textMuted} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
