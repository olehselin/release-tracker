import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { posterUrl } from '@/api/tmdb';
import type { MediaSummary } from '@/api/types';
import { formatDateUk } from '@/lib/date';
import { describeNextSeason, releaseTitle } from '@/lib/releaseLabel';
import { colors, radius, spacing } from '@/theme/colors';

import { InfoLine } from './InfoLine';
import { TrackButton } from './TrackButton';

const POSTER_WIDTH = 72;
const POSTER_HEIGHT = 108;

interface Props {
  item: MediaSummary;
}

function MediaCardComponent({ item }: Props) {
  const uri = posterUrl(item.posterPath, 'w185');
  const isTv = item.mediaType === 'tv';
  const { release, nextSeason } = item;

  const openDetails = () =>
    router.push({ pathname: '/details/[type]/[id]', params: { type: item.mediaType, id: String(item.id) } });

  return (
    <Pressable
      onPress={openDetails}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${isTv ? 'серіал' : 'фільм'}`}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.poster} contentFit="cover" transition={150} recyclingKey={uri} />
      ) : (
        <View style={[styles.poster, styles.posterPlaceholder]}>
          <Ionicons name={isTv ? 'tv-outline' : 'film-outline'} size={28} color={colors.textMuted} />
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <TrackButton mediaType={item.mediaType} id={item.id} title={item.title} />
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.badge, isTv ? styles.badgeTv : styles.badgeMovie]}>
            <Text style={styles.badgeText}>{isTv ? 'Серіал' : 'Фільм'}</Text>
          </View>
          <Text style={styles.meta} numberOfLines={1}>
            {item.date ? formatDateUk(item.date) : 'Дата невідома'}
          </Text>
        </View>

        {release?.kind === 'rerelease_ua' && <InfoLine icon="repeat" text="Повторний показ" color={colors.warning} />}
        {isTv && release && (
          <InfoLine
            icon={release.kind === 'next_episode' ? 'play-circle-outline' : 'sparkles'}
            text={releaseTitle(release)}
            color={release.kind === 'next_episode' ? colors.text : colors.success}
          />
        )}
        {nextSeason && <InfoLine icon="sparkles" text={describeNextSeason(nextSeason)} color={colors.success} />}

        {item.overview ? (
          <Text style={styles.overview} numberOfLines={3}>
            {item.overview}
          </Text>
        ) : (
          <Text style={[styles.overview, styles.overviewEmpty]}>Опису поки немає</Text>
        )}
      </View>
    </Pressable>
  );
}

export const MediaCard = memo(MediaCardComponent);

const styles = StyleSheet.create({
  // Без фіксованої висоти: картка росте разом із текстом (довга назва, великий шрифт у системі)
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
  },
  pressed: { backgroundColor: colors.surfaceElevated },
  poster: {
    width: POSTER_WIDTH,
    height: POSTER_HEIGHT,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  badgeMovie: { backgroundColor: colors.accentMuted },
  badgeTv: { backgroundColor: '#1D3A5F' },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: 13, flexShrink: 1 },
  overview: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  overviewEmpty: { fontStyle: 'italic' },
});
