import { memo } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { providerLogoUrl } from '@/api/release';
import { posterUrl } from '@/api/tmdb';
import type { UaStreamingProvider } from '@/api/types';
import { formatDateUk } from '@/lib/date';
import { describeNextSeason, describeRelease } from '@/lib/releaseLabel';
import { untrackTitle } from '@/services/tracking';
import { resolveTrackedReleaseType, type WatchlistItem } from '@/store/watchlist';
import { colors, radius, spacing } from '@/theme/colors';

import { Countdown } from './Countdown';
import { InfoLine } from './InfoLine';

interface Props {
  item: WatchlistItem;
}

function confirmRemove(item: WatchlistItem) {
  Alert.alert('Прибрати з відстежуваних?', item.title, [
    { text: 'Скасувати', style: 'cancel' },
    { text: 'Прибрати', style: 'destructive', onPress: () => void untrackTitle(item.key) },
  ]);
}

const MAX_CARD_PROVIDER_NAMES = 2;
const MAX_CARD_PROVIDER_ICONS = 3;

function formatProvidersSummary(providers: readonly UaStreamingProvider[]): string {
  const visible = providers.slice(0, MAX_CARD_PROVIDER_NAMES).map((p) => p.providerName);
  const extra = providers.length - visible.length;
  return extra > 0 ? `${visible.join(' • ')} +${extra}` : visible.join(' • ');
}

function WatchlistCardComponent({ item }: Props) {
  const uri = posterUrl(item.posterPath, 'w185');
  const isTv = item.mediaType === 'tv';
  const isDigital = resolveTrackedReleaseType(item) === 'digital';
  const uaProviders = !isTv && isDigital ? (item.uaStreamingProviders ?? []) : [];
  const digitalNote = !isTv && isDigital && uaProviders.length === 0 ? item.digitalReleaseNote : null;
  const providerLogos = uaProviders
    .slice(0, MAX_CARD_PROVIDER_ICONS)
    .map((p) => ({ id: p.providerId, uri: providerLogoUrl(p.logoPath) }))
    .filter((entry): entry is { id: number; uri: string } => entry.uri !== null);

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/details/[type]/[id]', params: { type: item.mediaType, id: String(item.id) } })
      }
      onLongPress={() => confirmRemove(item)}
      delayLongPress={350}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="Утримуй, щоб прибрати зі списку"
    >
      {uri ? (
        <Image source={{ uri }} style={styles.poster} contentFit="cover" transition={150} recyclingKey={uri} />
      ) : (
        <View style={[styles.poster, styles.posterPlaceholder]}>
          <Ionicons name={isTv ? 'tv-outline' : 'film-outline'} size={24} color={colors.textMuted} />
        </View>
      )}

      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        {!isTv && (
          <View style={[styles.typeBadge, isDigital ? styles.typeDigital : styles.typeTheatrical]}>
            <Text style={styles.typeText}>{isDigital ? 'Digital' : 'Кіно'}</Text>
          </View>
        )}
        <Text style={styles.release} numberOfLines={2}>
          {describeRelease(item.release)}
        </Text>

        {uaProviders.length > 0 && (
          <View style={styles.providersRow}>
            {providerLogos.length > 0 ? (
              <View style={styles.providerIcons}>
                {providerLogos.map((logo) => (
                  <Image key={logo.id} source={{ uri: logo.uri }} style={styles.providerIcon} contentFit="cover" />
                ))}
              </View>
            ) : (
              <Ionicons name="tv-outline" size={13} color={colors.textMuted} />
            )}
            <Text style={styles.providersText} numberOfLines={1}>
              {formatProvidersSummary(uaProviders)}
            </Text>
          </View>
        )}

        {digitalNote && (
          <View style={styles.providersRow}>
            <Ionicons name="tv-outline" size={13} color={colors.success} />
            <Text style={styles.providersText} numberOfLines={1}>
              Очікується на: {digitalNote}
            </Text>
          </View>
        )}

        {item.nextSeason && (
          <InfoLine icon="sparkles" text={describeNextSeason(item.nextSeason)} color={colors.success} />
        )}

        {item.previousReleaseDate && (
          <View style={styles.movedBadge}>
            <Ionicons name="swap-horizontal" size={12} color={colors.warning} />
            <Text style={styles.movedText}>Перенесено з {formatDateUk(item.previousReleaseDate, false)}</Text>
          </View>
        )}

        {item.release && (
          <View style={styles.countdown}>
            <Countdown date={item.release.date} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

export const WatchlistCard = memo(WatchlistCardComponent);

const styles = StyleSheet.create({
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
  poster: { width: 80, height: 120, borderRadius: radius.sm, backgroundColor: colors.surfaceElevated },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  release: { color: colors.textMuted, fontSize: 13 },
  typeBadge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  typeTheatrical: { backgroundColor: colors.accentMuted },
  typeDigital: { backgroundColor: '#1D3A5F' },
  typeText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  providersRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  providerIcons: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  providerIcon: { width: 16, height: 16, borderRadius: 4, backgroundColor: colors.surfaceElevated },
  providersText: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '500' },
  movedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  movedText: { color: colors.warning, fontSize: 12, fontWeight: '500' },
  countdown: { marginTop: 'auto', paddingTop: spacing.sm },
});
