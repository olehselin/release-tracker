import { useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { StateView } from '@/components/StateView';
import { WatchlistCard } from '@/components/WatchlistCard';
import { useNow } from '@/lib/clock';
import { todayIsoDate } from '@/lib/date';
import { syncReleases } from '@/services/releaseSync';
import { groupWatchlist, useWatchlist, type WatchlistItem } from '@/store/watchlist';
import { colors, spacing } from '@/theme/colors';

interface Section {
  key: string;
  title: string;
  data: WatchlistItem[];
}

export default function WatchlistScreen() {
  const { items, hydrated } = useWatchlist(useShallow((state) => ({ items: state.items, hydrated: state.hydrated })));
  const now = useNow();
  const today = todayIsoDate(new Date(now)); // перегрупування опівночі
  const [refreshing, setRefreshing] = useState(false);

  const sections = useMemo<Section[]>(() => {
    const groups = groupWatchlist(Object.values(items), today);
    const all: Section[] = [
      { key: 'upcoming', title: 'Скоро', data: groups.upcoming },
      { key: 'unknown', title: 'Дата невідома', data: groups.unknown },
      { key: 'released', title: 'Вже вийшло', data: groups.released },
    ];
    return all.filter((section) => section.data.length > 0);
  }, [items, today]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await syncReleases({ force: true });
    } finally {
      setRefreshing(false);
    }
  };

  if (!hydrated) return <StateView kind="loading" />;

  return (
    <SectionList
      style={styles.list}
      contentContainerStyle={sections.length === 0 ? styles.emptyContainer : styles.content}
      sections={sections}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => <WatchlistCard item={item} />}
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle}>
          {section.title} · {section.data.length}
        </Text>
      )}
      stickySectionHeadersEnabled={false}
      ListEmptyComponent={
        <StateView
          kind="empty"
          icon="bookmark-outline"
          title="Список порожній"
          hint="Натисни на закладку біля фільму чи серіалу на вкладці «Пошук»"
        />
      }
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.surface}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl },
  emptyContainer: { flexGrow: 1, justifyContent: 'center' },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
