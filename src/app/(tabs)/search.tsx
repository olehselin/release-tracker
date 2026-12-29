import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useSearchMedia, useUpcoming } from '@/api/queries';
import type { SearchFilter } from '@/api/tmdb';
import type { MediaSummary, MediaType } from '@/api/types';
import { MediaCard } from '@/components/MediaCard';
import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { StateView } from '@/components/StateView';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { colors, radius, spacing } from '@/theme/colors';

const SEARCH_SEGMENTS: readonly Segment<SearchFilter>[] = [
  { value: 'all', label: 'Усе' },
  { value: 'movie', label: 'Фільми' },
  { value: 'tv', label: 'Серіали' },
];

const UPCOMING_SEGMENTS: readonly Segment<MediaType>[] = [
  { value: 'movie', label: 'Фільми' },
  { value: 'tv', label: 'Серіали' },
];

const MIN_QUERY_LENGTH = 2;

const keyExtractor = (item: MediaSummary) => `${item.mediaType}:${item.id}`;
const renderItem = ({ item }: { item: MediaSummary }) => <MediaCard item={item} />;

export default function SearchScreen() {
  const [input, setInput] = useState('');
  const [searchFilter, setSearchFilter] = useState<SearchFilter>('all');
  const [upcomingType, setUpcomingType] = useState<MediaType>('movie');

  const query = useDebouncedValue(input.trim(), 400);
  const isSearching = query.length >= MIN_QUERY_LENGTH;

  const search = useSearchMedia(query, searchFilter);
  const upcoming = useUpcoming(upcomingType);
  const active = isSearching ? search : upcoming;

  const items = active.data?.items ?? [];

  // Стрічка «Скоро вийде» завантажується цілком, посторінково — лише пошук.
  const { hasNextPage, isFetchingNextPage, isError: searchFailed, fetchNextPage } = search;
  const loadingMore = isSearching && isFetchingNextPage;
  const onEndReached = useCallback(() => {
    if (isSearching && hasNextPage && !isFetchingNextPage && !searchFailed) void fetchNextPage();
  }, [isSearching, hasNextPage, isFetchingNextPage, searchFailed, fetchNextPage]);

  const sectionTitle = isSearching
    ? `Результати${search.data ? ` · ${search.data.total}` : ''}`
    : upcomingType === 'movie'
      ? upcoming.data && !upcoming.data.regional
        ? 'Скоро вийде у світі'
        : 'Скоро вийде в Україні'
      : 'Нові серії та сезони найближчим часом';

  const renderEmpty = () => {
    if (active.isPending) return <StateView kind="loading" />;
    if (active.isError) return <StateView kind="error" message={active.error.message} onRetry={() => void active.refetch()} />;
    if (isSearching) return <StateView kind="empty" title="Нічого не знайдено" hint="Спробуй іншу назву або оригінальну назву англійською" />;
    return <StateView kind="empty" title="Поки нічого не анонсовано" icon="calendar-outline" />;
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.inputWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Фільм або серіал…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="never"
            accessibilityLabel="Пошук фільмів і серіалів"
          />
          {input.length > 0 && (
            <Pressable onPress={() => setInput('')} hitSlop={10} accessibilityLabel="Очистити пошук">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        {isSearching ? (
          <SegmentedControl segments={SEARCH_SEGMENTS} value={searchFilter} onChange={setSearchFilter} />
        ) : (
          <SegmentedControl segments={UPCOMING_SEGMENTS} value={upcomingType} onChange={setUpcomingType} />
        )}
      </View>

      <FlatList
        data={items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.6}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        windowSize={11}
        ListHeaderComponent={items.length > 0 ? <Text style={styles.sectionTitle}>{sectionTitle}</Text> : undefined}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator style={styles.footer} color={colors.accent} /> : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={active.isRefetching && !loadingMore}
            onRefresh={() => void active.refetch()}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.md },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: spacing.md },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  listContent: { paddingBottom: spacing.xl },
  footer: { paddingVertical: spacing.xl },
});
