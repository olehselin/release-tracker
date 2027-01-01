import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { providerLogoUrl } from '@/api/release';
import type { StreamingAccessType, UaStreamingProvider } from '@/api/types';
import { colors, radius, spacing } from '@/theme/colors';

interface Props {
  providers: readonly UaStreamingProvider[];
  digitalReleaseNote?: string | null;
  watchLink?: string | null;
}

const ACCESS_LABEL: Record<StreamingAccessType, string> = {
  flatrate: 'Підписка',
  free: 'Безкоштовно',
  rent: 'Оренда',
  buy: 'Купівля',
};

export function UaWhereToWatch({ providers, digitalReleaseNote, watchLink }: Props) {
  if (providers.length === 0) {
    if (digitalReleaseNote) {
      return (
        <View style={styles.infoBox}>
          <Ionicons name="tv-outline" size={18} color={colors.success} />
          <Text style={styles.expectedText}>
            Очікується на: <Text style={styles.expectedHighlight}>{digitalReleaseNote}</Text>
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.infoBox}>
        <Ionicons name="time-outline" size={18} color={colors.textMuted} />
        <Text style={styles.emptyText}>Українські платформи ще не оголошені</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.grid}>
        {providers.map((provider) => {
          const logoUri = providerLogoUrl(provider.logoPath);
          return (
            <View key={provider.providerId} style={styles.chip}>
              {logoUri ? (
                <Image source={{ uri: logoUri }} style={styles.logo} contentFit="cover" transition={120} />
              ) : (
                <View style={[styles.logo, styles.logoPlaceholder]}>
                  <Ionicons name="play-circle-outline" size={18} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.chipBody}>
                <Text style={styles.providerName} numberOfLines={1}>
                  {provider.providerName}
                </Text>
                <View style={[styles.badge, badgeStyleFor(provider.accessType)]}>
                  <Text style={[styles.badgeText, badgeTextStyleFor(provider.accessType)]}>
                    {ACCESS_LABEL[provider.accessType]}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {watchLink && (
        <Pressable
          onPress={() => void Linking.openURL(watchLink).catch(() => undefined)}
          style={({ pressed }) => [styles.watchLink, pressed && styles.watchLinkPressed]}
          accessibilityRole="link"
        >
          <Text style={styles.watchLinkText}>Переглянути всі опції для України (TMDB)</Text>
          <Ionicons name="open-outline" size={14} color={colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

function badgeStyleFor(type: StreamingAccessType) {
  switch (type) {
    case 'flatrate':
    case 'free':
      return styles.badgeSubscription;
    case 'rent':
      return styles.badgeRent;
    case 'buy':
      return styles.badgeBuy;
  }
}

function badgeTextStyleFor(type: StreamingAccessType) {
  switch (type) {
    case 'flatrate':
    case 'free':
      return styles.badgeTextSubscription;
    case 'rent':
      return styles.badgeTextRent;
    case 'buy':
      return styles.badgeTextBuy;
  }
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    maxWidth: '100%',
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  logoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBody: {
    gap: 3,
    flexShrink: 1,
  },
  providerName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  badgeSubscription: {
    backgroundColor: 'rgba(46, 204, 113, 0.16)',
  },
  badgeRent: {
    backgroundColor: '#1D3A5F',
  },
  badgeBuy: {
    backgroundColor: colors.surfaceElevated,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  badgeTextSubscription: {
    color: colors.success,
  },
  badgeTextRent: {
    color: colors.text,
  },
  badgeTextBuy: {
    color: colors.textMuted,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  expectedText: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  expectedHighlight: {
    fontWeight: '700',
    color: colors.success,
  },
  emptyText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 14,
  },
  watchLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 2,
  },
  watchLinkPressed: {
    opacity: 0.7,
  },
  watchLinkText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
