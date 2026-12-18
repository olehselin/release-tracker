import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { getMediaDetails, getUpcoming, searchMedia, type SearchFilter, type UpcomingPageParam } from './tmdb';
import type { MediaSummary, MediaType } from './types';

export const queryKeys = {
  search: (query: string, filter: SearchFilter) => ['tmdb', 'search', filter, query] as const,
  upcoming: (mediaType: MediaType) => ['tmdb', 'upcoming', mediaType] as const,
  details: (mediaType: MediaType, id: number) => ['tmdb', 'details', mediaType, id] as const,
};

/** TMDB віддає максимум 500 сторінок; і повторювані id між сторінками трапляються. */
const MAX_PAGES = 500;

function dedupe(pages: { items: MediaSummary[] }[]): MediaSummary[] {
  const seen = new Set<string>();
  const out: MediaSummary[] = [];
  for (const page of pages) {
    for (const item of page.items) {
      const key = `${item.mediaType}:${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
  }
  return out;
}

export function useSearchMedia(query: string, filter: SearchFilter) {
  const trimmed = query.trim();
  return useInfiniteQuery({
    queryKey: queryKeys.search(trimmed, filter),
    queryFn: ({ pageParam, signal }) => searchMedia(trimmed, filter, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < Math.min(last.totalPages, MAX_PAGES) ? last.page + 1 : undefined),
    enabled: trimmed.length >= 2,
    placeholderData: keepPreviousData, // старі результати не блимають, поки друкуєш
    select: (data) => ({ items: dedupe(data.pages), total: data.pages[0]?.totalResults ?? 0 }),
  });
}

export function useUpcoming(mediaType: MediaType) {
  return useInfiniteQuery({
    queryKey: queryKeys.upcoming(mediaType),
    queryFn: ({ pageParam, signal }) => getUpcoming(mediaType, pageParam, signal),
    initialPageParam: { page: 1, regional: true } as UpcomingPageParam,
    getNextPageParam: (last): UpcomingPageParam | undefined =>
      last.page < Math.min(last.totalPages, MAX_PAGES) ? { page: last.page + 1, regional: last.regional } : undefined,
    select: (data) => ({
      items: dedupe(data.pages),
      regional: data.pages[0]?.regional ?? false,
    }),
  });
}

export function useMediaDetails(mediaType: MediaType, id: number) {
  return useQuery({
    queryKey: queryKeys.details(mediaType, id),
    queryFn: ({ signal }) => getMediaDetails(mediaType, id, signal),
    enabled: Number.isFinite(id) && id > 0,
  });
}
