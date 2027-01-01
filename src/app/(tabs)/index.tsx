import type { ComponentProps } from 'react';
import { useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';

import type { MediaType } from '@/api/types';
import { FilterChips, type FilterChipOption } from '@/components/FilterChips';
import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { StateView } from '@/components/StateView';
import { WatchlistCard } from '@/components/WatchlistCard';
import { useToday } from '@/lib/clock';
import { syncReleases } from '@/services/releaseSync';
import {
  groupWatchlist,
  resolveTrackedReleaseType,
  useWatchlist,
  useWatchlistFilters,
  type MovieReleaseFilter,
  type WatchlistItem,
} from '@/store/watchlist';
import { colors, spacing } from '@/theme/colors';

interface Section {
  key: string;
  title: string;
  data: WatchlistItem[];
}

interface EmptyStateCopy {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  hint: string;
}

export default function WatchlistScreen() {
  const { items, hydrated } = useWatchlist(
    useShallow((state) => ({ items: state.items, hydrated: state.hydrated })),
  );
  const { category, movieFilter, setCategory, setMovieFilter } = useWatchlistFilters(
    useShallow((state) => ({
      category: state.category,
      movieFilter: state.movieFilter,
      setCategory: state.setCategory,
      setMovieFilter: state.setMovieFilter,
    })),
  );
  const today = useToday(); // перегрупування опівночі
  const [refreshing, setRefreshing] = useState(false);

  const { movies, series, theatricalMovies, digitalMovies } = useMemo(() => {
    const moviesList: WatchlistItem[] = [];
    const seriesList: WatchlistItem[] = [];
    const theatricalList: WatchlistItem[] = [];
    const digitalList: WatchlistItem[] = [];

    for (const item of Object.values(items)) {
      if (item.mediaType === 'tv') {
        seriesList.push(item);
      } else {
        moviesList.push(item);
        if (resolveTrackedReleaseType(item) === 'digital') {
          digitalList.push(item);
        } else {
          theatricalList.push(item);
        }
      }
    }

    return {
      movies: moviesList,
      series: seriesList,
      theatricalMovies: theatricalList,
      digitalMovies: digitalList,
    };
  }, [items]);

  const categorySegments = useMemo<readonly Segment<MediaType>[]>(
    () => [
      { value: 'movie', label: `Фільми (${movies.length})` },
      { value: 'tv', label: `Серіали (${series.length})` },
    ],
    [movies.length, series.length],
  );

  const movieFilterOptions = useMemo<readonly FilterChipOption<MovieReleaseFilter>[]>(
    () => [
      { value: 'all', label: 'Усі', count: movies.length },
      { value: 'theatrical', label: 'У кіно', count: theatricalMovies.length },
      { value: 'digital', label: 'Електронно', count: digitalMovies.length },
    ],
    [movies.length, theatricalMovies.length, digitalMovies.length],
  );

  const filteredItems = useMemo<readonly WatchlistItem[]>(() => {
    if (category === 'tv') return series;
    switch (movieFilter) {
      case 'theatrical':
        return theatricalMovies;
      case 'digital':
        return digitalMovies;
      case 'all':
        return movies;
    }
  }, [category, movieFilter, movies, theatricalMovies, digitalMovies, series]);

  const sections = useMemo<Section[]>(() => {
    const groups = groupWatchlist(filteredItems, today);
    const all: Section[] = [
      { key: 'upcoming', title: 'Скоро', data: groups.upcoming },
      { key: 'released', title: 'Вже вийшло', data: groups.released },
      { key: 'unknown', title: 'Дата невідома', data: groups.unknown },
    ];
    return all.filter((section) => section.data.length > 0);
  }, [filteredItems, today]);

  const emptyState = useMemo<EmptyStateCopy>(() => {
    if (category === 'tv') {
      return {
        icon: 'tv-outline',
        title: 'Ви ще не відстежуєте серіали',
        hint: 'Додайте серіал на вкладці «Пошук», щоб бачити відлік до нової серії чи сезону',
      };
    }
    switch (movieFilter) {
      case 'theatrical':
        return {
          icon: 'film-outline',
          title: 'Немає фільмів у кіно',
          hint:
            movies.length > 0
              ? 'Серед відстежуваних фільмів немає кінотеатральних прем’єр'
              : 'Додайте фільми на вкладці «Пошук», щоб відстежувати прем’єри в кіно',
        };
      case 'digital':
        return {
          icon: 'play-circle-outline',
          title: 'Немає фільмів із цифровим релізом',
          hint:
            movies.length > 0
              ? 'Перемкніть тип релізу на екрані деталей фільму або додайте нові тайтли в пошуку'
              : 'Додайте фільми на вкладці «Пошук», щоб відстежувати цифровий реліз',
        };
      case 'all':
        return {
          icon: 'film-outline',
          title: 'Ви ще не відстежуєте фільми',
          hint: 'Натисніть на закладку біля фільму на вкладці «Пошук»',
        };
    }
  }, [category, movieFilter, movies.length]);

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
    <View style={styles.screen}>
      <View style={styles.header}>
        <SegmentedControl segments={categorySegments} value={category} onChange={setCategory} />
        {category === 'movie' && (
          <FilterChips options={movieFilterOptions} value={movieFilter} onChange={setMovieFilter} />
        )}
      </View>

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
            icon={emptyState.icon}
            title={emptyState.title}
            hint={emptyState.hint}
            actionLabel="Перейти до пошуку"
            onAction={() => router.navigate('/search')}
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  list: { flex: 1 },
  content: { paddingBottom: spacing.xl },
  emptyContainer: { flexGrow: 1, justifyContent: 'center' },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
});
