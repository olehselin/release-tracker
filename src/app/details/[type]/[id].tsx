import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';

import { useMediaDetails } from '@/api/queries';
import { defaultReleaseType, digitalRegionFromRelease, trackedRelease } from '@/api/release';
import { backdropUrl, posterUrl } from '@/api/tmdb';
import type {
  DigitalReleaseRegion,
  MediaDetails,
  MediaType,
  MovieReleases,
  ReleaseInfo,
  TrackedReleaseType,
} from '@/api/types';
import { ActionButton } from '@/components/ActionButton';
import { Countdown } from '@/components/Countdown';
import { InfoLine } from '@/components/InfoLine';
import { ReminderPicker } from '@/components/ReminderPicker';
import { SegmentedControl, type Segment } from '@/components/SegmentedControl';
import { StateView } from '@/components/StateView';
import { UaWhereToWatch } from '@/components/UaWhereToWatch';
import { alertIfNotificationsBlocked, useWatchlistToggle } from '@/hooks/useWatchlistToggle';
import { formatDateUk, todayIsoDate, yearOf } from '@/lib/date';
import { describeNextSeason, describeRelease, describeReleaseDate } from '@/lib/releaseLabel';
import { addReleaseToCalendar, calendarEventExists, CalendarError, moveReleaseEvent, removeReleaseEvent } from '@/services/calendar';
import { getNotificationPermission, type PermissionResult } from '@/services/notifications';
import { changeReleaseType, refreshTrackedFromDetails, setCalendarEvent, setReminderDays } from '@/services/tracking';
import { useWatchlist, watchlistKey } from '@/store/watchlist';
import { colors, radius, spacing } from '@/theme/colors';

const RELEASE_TYPE_SEGMENTS: readonly Segment<TrackedReleaseType>[] = [
  { value: 'theatrical', label: 'Кіно' },
  { value: 'digital', label: 'Цифровий' },
];

export default function DetailsScreen() {
  const params = useLocalSearchParams<{ type: string; id: string }>();
  const mediaType: MediaType = params.type === 'tv' ? 'tv' : 'movie';
  const id = Number(params.id);

  const query = useMediaDetails(mediaType, id);
  const details = query.data;

  // Свіжі дані з TMDB одразу потрапляють у стор (і переплановують нагадування, якщо дата змінилась).
  // Читаємо стор через getState, щоб оновлення стору не зациклювало ефект.
  useEffect(() => {
    if (details && watchlistKey(details.mediaType, details.id) in useWatchlist.getState().items) {
      void refreshTrackedFromDetails(details);
    }
  }, [details]);

  return (
    <>
      <Stack.Screen options={{ title: details?.title ?? '' }} />
      {query.isPending ? (
        <StateView kind="loading" />
      ) : query.isError ? (
        <StateView kind="error" message={query.error.message} onRetry={() => void query.refetch()} />
      ) : (
        <DetailsContent details={query.data} />
      )}
    </>
  );
}

function DetailsContent({ details }: { details: MediaDetails }) {
  const key = watchlistKey(details.mediaType, details.id);
  const tracked = useWatchlist((state) => state.items[key]);
  const { isTracked, pending, toggle } = useWatchlistToggle(details.mediaType, details.id);

  const backdrop = backdropUrl(details.backdropPath, 'w780');
  const poster = posterUrl(details.posterPath, 'w342');
  // Поки фільм не у списку, вибір живе на екрані й передається під час додавання.
  const [draftType, setDraftType] = useState<TrackedReleaseType | null>(null);
  const releaseType = tracked?.trackedReleaseType ?? draftType ?? defaultReleaseType(details);
  const release = trackedRelease(details, releaseType);
  const isUpcoming = release !== null && release.date >= todayIsoDate();

  const selectReleaseType = (type: TrackedReleaseType) => {
    if (type === releaseType) return;
    setDraftType(type);
    if (tracked) void changeReleaseType(details, type).then(alertIfNotificationsBlocked);
  };

  const meta = [
    details.mediaType === 'tv' ? 'Серіал' : 'Фільм',
    yearOf(details.date),
    details.runtime ? `${details.runtime} хв` : null,
    details.genres.slice(0, 3).join(', ') || null,
  ].filter(Boolean);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {backdrop && <Image source={{ uri: backdrop }} style={styles.backdrop} contentFit="cover" transition={200} />}

      <View style={[styles.hero, !backdrop && styles.heroNoBackdrop]}>
        {poster ? (
          <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" transition={200} />
        ) : (
          <View style={[styles.poster, styles.posterPlaceholder]}>
            <Ionicons name="film-outline" size={32} color={colors.textMuted} />
          </View>
        )}
        <View style={styles.heroText}>
          <Text style={styles.title}>{details.title}</Text>
          {details.originalTitle !== details.title && <Text style={styles.original}>{details.originalTitle}</Text>}
          <Text style={styles.meta}>{meta.join(' · ')}</Text>
        </View>
      </View>

      <Section>
        {details.movieReleases ? (
          <MovieReleaseDates
            releases={details.movieReleases}
            digitalRegion={details.digitalReleaseRegion ?? digitalRegionFromRelease(details.movieReleases.digital)}
            selected={releaseType}
            onSelect={selectReleaseType}
          />
        ) : (
          <Text style={styles.releaseLabel}>{describeRelease(release)}</Text>
        )}
        {details.nextSeason && (
          <InfoLine icon="sparkles" text={describeNextSeason(details.nextSeason)} color={colors.success} />
        )}
        {tracked?.previousReleaseDate && (
          <Text style={styles.moved}>⚠ Прем’єру перенесли з {formatDateUk(tracked.previousReleaseDate)}</Text>
        )}
        {release && (
          <View style={styles.countdown}>
            <Countdown date={release.date} size="lg" />
          </View>
        )}
      </Section>

      {details.mediaType === 'movie' && (
        <Section title="Де дивитися в Україні">
          <UaWhereToWatch
            providers={details.uaStreamingProviders ?? tracked?.uaStreamingProviders ?? []}
            digitalReleaseNote={details.digitalReleaseNote ?? tracked?.digitalReleaseNote}
            watchLink={details.uaWatchLink ?? tracked?.uaWatchLink}
          />
        </Section>
      )}

      <View style={styles.actions}>
        <ActionButton
          label={isTracked ? 'Відстежується' : 'Відстежувати'}
          icon={isTracked ? 'bookmark' : 'bookmark-outline'}
          variant={isTracked ? 'active' : 'primary'}
          loading={pending}
          onPress={() => void toggle(releaseType)}
        />
        <CalendarAction details={details} release={release} />
      </View>

      {tracked && isUpcoming && <RemindersSection itemKey={key} selected={tracked.reminderDays} scheduled={tracked.notificationIds.length} />}

      {(details.tagline || details.overview) && (
        <Section title="Опис">
          {details.tagline ? <Text style={styles.tagline}>«{details.tagline}»</Text> : null}
          <Text style={styles.overview}>{details.overview || 'Опису поки немає.'}</Text>
        </Section>
      )}
    </ScrollView>
  );
}

// ───────────── Дати фільму ─────────────

interface MovieReleaseDatesProps {
  releases: MovieReleases;
  digitalRegion: DigitalReleaseRegion | null;
  selected: TrackedReleaseType;
  onSelect: (type: TrackedReleaseType) => void;
}

function digitalRowLabels(release: ReleaseInfo | null, region: DigitalReleaseRegion | null) {
  if (!release) {
    return { label: 'Цифровий реліз', value: 'Ще не оголошено', sublabel: undefined };
  }
  switch (region) {
    case 'UA':
      return { label: 'Цифровий реліз (UA)', value: formatDateUk(release.date), sublabel: undefined };
    case 'US':
      return {
        label: 'Цифровий реліз (US)',
        value: formatDateUk(release.date),
        sublabel: 'Дата для США — в Україні ще не підтверджено',
      };
    case 'GLOBAL':
    case null:
      return {
        label: 'Цифровий реліз (світ)',
        value: formatDateUk(release.date),
        sublabel: 'Світова дата — в Україні ще не підтверджено',
      };
  }
}

function MovieReleaseDates({ releases, digitalRegion, selected, onSelect }: MovieReleaseDatesProps) {
  const digital = digitalRowLabels(releases.digital, digitalRegion);

  return (
    <>
      <View style={styles.dates}>
        <ReleaseDateRow
          icon="film-outline"
          label="У кіно"
          value={describeReleaseDate(releases.theatrical)}
          isUnknown={!releases.theatrical}
        />
        <ReleaseDateRow
          icon="tv-outline"
          label={digital.label}
          sublabel={digital.sublabel}
          value={digital.value}
          isUnknown={!releases.digital}
        />
      </View>
      <View style={styles.releaseType}>
        <Text style={styles.releaseTypeLabel}>Відстежувати:</Text>
        <View style={styles.releaseTypeControl}>
          <SegmentedControl segments={RELEASE_TYPE_SEGMENTS} value={selected} onChange={onSelect} />
        </View>
      </View>
    </>
  );
}

function ReleaseDateRow({
  icon,
  label,
  sublabel,
  value,
  isUnknown = false,
}: {
  icon: 'film-outline' | 'tv-outline';
  label: string;
  sublabel?: string;
  value: string;
  isUnknown?: boolean;
}) {
  return (
    <View style={styles.dateBlock}>
      <View style={styles.dateRow}>
        <Ionicons name={icon} size={16} color={colors.textMuted} />
        <Text style={styles.dateLabel}>{label}</Text>
        <Text style={[styles.dateValue, isUnknown && styles.dateUnknown]}>{value}</Text>
      </View>
      {sublabel && <Text style={styles.dateSublabel}>{sublabel}</Text>}
    </View>
  );
}

// ───────────── Календар ─────────────

function CalendarAction({ details, release }: { details: MediaDetails; release: ReleaseInfo | null }) {
  const key = watchlistKey(details.mediaType, details.id);
  const trackedEventId = useWatchlist((state) => state.items[key]?.calendarEventId ?? null);
  const isTracked = useWatchlist((state) => key in state.items);
  // Для тайтлів поза списком id події живе тільки до закриття екрана.
  const [localEventId, setLocalEventId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const eventId = isTracked ? trackedEventId : localEventId;

  // Користувач міг видалити подію вручну в Google Календарі.
  useEffect(() => {
    if (!trackedEventId) return;
    void calendarEventExists(trackedEventId).then((exists) => {
      if (!exists) setCalendarEvent(key, null);
    });
  }, [trackedEventId, key]);

  // Для тайтлів зі списку подію переносить changeReleaseType, для решти — цей ефект.
  useEffect(() => {
    if (localEventId && !isTracked) void moveReleaseEvent(localEventId, details.title, release).catch(() => undefined);
  }, [localEventId, isTracked, details.title, release]);

  const add = async () => {
    setBusy(true);
    try {
      const result = await addReleaseToCalendar(details.title, release);
      if (key in useWatchlist.getState().items) setCalendarEvent(key, result.eventId);
      else setLocalEventId(result.eventId);
      Alert.alert('Додано в календар', `Подія створена в календарі «${result.calendarTitle}».`);
    } catch (error) {
      const blocked = error instanceof CalendarError && error.reason === 'permission';
      Alert.alert(
        'Не вдалося додати в календар',
        error instanceof Error ? error.message : 'Невідома помилка',
        blocked
          ? [
              { text: 'Закрити', style: 'cancel' },
              { text: 'Налаштування', onPress: () => void Linking.openSettings() },
            ]
          : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!eventId) return;
    Alert.alert('Прибрати подію з календаря?', details.title, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Прибрати',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await removeReleaseEvent(eventId);
          } finally {
            if (key in useWatchlist.getState().items) setCalendarEvent(key, null);
            setLocalEventId(null);
            setBusy(false);
          }
        },
      },
    ]);
  };

  if (eventId) {
    return <ActionButton label="У календарі · прибрати" icon="calendar" variant="active" loading={busy} onPress={remove} />;
  }

  return (
    <ActionButton
      label={release ? 'Додати в календар' : 'Дата ще невідома'}
      icon="calendar-outline"
      disabled={!release}
      loading={busy}
      onPress={() => void add()}
    />
  );
}

// ───────────── Нагадування ─────────────

function RemindersSection({ itemKey, selected, scheduled }: { itemKey: ReturnType<typeof watchlistKey>; selected: number[]; scheduled: number }) {
  const [permission, setPermission] = useState<PermissionResult | null>(null);
  const [saving, setSaving] = useState(false);

  const refreshPermission = useCallback(() => void getNotificationPermission().then(setPermission), []);

  useEffect(() => {
    refreshPermission();
    // Повернулися з системних налаштувань — перевіряємо знову і доплановуємо.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const apply = async (days: number[]) => {
    setSaving(true);
    try {
      const result = await setReminderDays(itemKey, days);
      alertIfNotificationsBlocked(result);
      refreshPermission();
    } finally {
      setSaving(false);
    }
  };

  const status =
    selected.length === 0
      ? 'Нагадування вимкнені'
      : permission === 'granted'
        ? scheduled > 0
          ? `Заплановано нагадувань: ${scheduled}`
          : 'Обрані дати вже минули'
        : 'Потрібен дозвіл на сповіщення';

  return (
    <Section title="Нагадування">
      <ReminderPicker selected={selected} onChange={(days) => void apply(days)} disabled={saving} />
      <View style={styles.reminderFooter}>
        <Text style={styles.reminderStatus}>{status} · о 10:00</Text>
        {selected.length > 0 && permission !== 'granted' && permission !== null && (
          <Text
            style={styles.link}
            onPress={() => (permission === 'blocked' ? void Linking.openSettings() : void apply(selected))}
          >
            {permission === 'blocked' ? 'Відкрити налаштування' : 'Дозволити'}
          </Text>
        )}
        {selected.length > 0 && permission === 'granted' && (
          <Text style={styles.link} onPress={() => void apply([])}>
            Вимкнути всі
          </Text>
        )}
      </View>
    </Section>
  );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      {title && <Text style={styles.sectionTitle}>{title}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xxl },
  backdrop: { width: '100%', aspectRatio: 16 / 9, opacity: 0.55 },
  hero: { flexDirection: 'row', gap: spacing.lg, paddingHorizontal: spacing.lg, marginTop: -56 },
  heroNoBackdrop: { marginTop: spacing.lg },
  poster: { width: 110, height: 165, borderRadius: radius.md, backgroundColor: colors.surfaceElevated },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  heroText: { flex: 1, justifyContent: 'flex-end', gap: spacing.xs },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  original: { color: colors.textMuted, fontSize: 14 },
  meta: { color: colors.textMuted, fontSize: 13 },
  section: { marginHorizontal: spacing.lg, marginTop: spacing.xl, gap: spacing.md },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  releaseLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  dates: { gap: spacing.sm },
  dateBlock: { gap: 2 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateLabel: { color: colors.textMuted, fontSize: 14 },
  dateSublabel: { color: colors.warning, fontSize: 12, marginLeft: 16 + spacing.sm },
  dateValue: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  dateUnknown: { color: colors.textMuted, fontWeight: '400' },
  releaseType: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  releaseTypeLabel: { color: colors.text, fontSize: 14 },
  releaseTypeControl: { flex: 1 },
  moved: { color: colors.warning, fontSize: 13 },
  countdown: { alignItems: 'center' },
  actions: { marginHorizontal: spacing.lg, marginTop: spacing.xl, gap: spacing.sm },
  reminderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  reminderStatus: { color: colors.textMuted, fontSize: 13, flexShrink: 1 },
  link: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  tagline: { color: colors.textMuted, fontStyle: 'italic' },
  overview: { color: colors.text, fontSize: 15, lineHeight: 22 },
});
