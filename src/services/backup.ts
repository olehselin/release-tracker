import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { providerLogoUrl, RELEASE_KIND_LABEL } from '@/api/release';
import type {
  DigitalReleaseRegion,
  IsoDate,
  ReleaseInfo,
  ReleaseKind,
  StreamingAccessType,
  UaStreamingProvider,
} from '@/api/types';
import { todayIsoDate, toIsoDate } from '@/lib/date';
import { DEFAULT_REMINDER_DAYS, useWatchlist, inferReleaseType, watchlistKey, type WatchlistItem } from '@/store/watchlist';

import { cancelReminders } from './notifications';
import { syncReleases } from './releaseSync';
import { reconcileAllReminders } from './tracking';

export const BACKUP_FORMAT = 'release-tracker-backup';
export const BACKUP_VERSION = 1;

export class BackupError extends Error {
  override name = 'BackupError';
}

/**
 * Без notificationIds і calendarEventId: вони прив'язані до конкретного пристрою
 * і після відновлення на іншому телефоні були б невалідні.
 */
export type BackupItem = Omit<WatchlistItem, 'key' | 'notificationIds' | 'calendarEventId' | 'lastSyncedAt'>;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  items: BackupItem[];
}

export function buildBackup(items: readonly WatchlistItem[], now: Date = new Date()): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    items: items.map(
      ({ key: _key, notificationIds: _n, calendarEventId: _c, lastSyncedAt: _l, ...rest }): BackupItem => rest,
    ),
  };
}

// ───────────── Валідація (файл міг бути відредагований вручну) ─────────────

const RELEASE_KINDS = new Set(Object.keys(RELEASE_KIND_LABEL));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRelease(value: unknown): ReleaseInfo | null {
  if (!isRecord(value)) return null;
  const date = typeof value.date === 'string' ? toIsoDate(value.date) : null;
  if (!date || typeof value.kind !== 'string' || !RELEASE_KINDS.has(value.kind)) return null;

  const release: ReleaseInfo = { date, kind: value.kind as ReleaseKind };
  const ep = value.episode;
  if (isRecord(ep) && typeof ep.season === 'number' && typeof ep.episode === 'number') {
    release.episode = { season: ep.season, episode: ep.episode, name: typeof ep.name === 'string' ? ep.name : '' };
  }
  return release;
}

/** undefined — поля немає у файлі (старий бекап або серіал). */
function parseOptionalDate(value: unknown): IsoDate | null | undefined {
  if (value === null) return null;
  return typeof value === 'string' ? toIsoDate(value) : undefined;
}

function parseDigitalRegion(value: unknown): DigitalReleaseRegion | null | undefined {
  if (value === null) return null;
  if (value === 'UA' || value === 'US' || value === 'GLOBAL') return value;
  return undefined;
}

function parseOptionalString(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return undefined;
}

const STREAMING_ACCESS_TYPES = new Set<StreamingAccessType>(['flatrate', 'rent', 'buy', 'free']);

function parseUaProviders(value: unknown): UaStreamingProvider[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<number>();
  const out: UaStreamingProvider[] = [];

  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const { providerId, providerName, logoPath, accessType } = raw;
    if (typeof providerId !== 'number' || !Number.isInteger(providerId) || seen.has(providerId)) continue;
    if (typeof providerName !== 'string' || !providerName.trim()) continue;
    if (typeof accessType !== 'string' || !STREAMING_ACCESS_TYPES.has(accessType as StreamingAccessType)) continue;
    seen.add(providerId);
    out.push({
      providerId,
      providerName: providerName.trim(),
      logoPath: typeof logoPath === 'string' ? providerLogoUrl(logoPath) : null,
      accessType: accessType as StreamingAccessType,
    });
  }
  return out;
}

function parseItem(value: unknown): WatchlistItem | null {
  if (!isRecord(value)) return null;
  const { id, mediaType, title } = value;
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null;
  if (mediaType !== 'movie' && mediaType !== 'tv') return null;
  if (typeof title !== 'string' || !title.trim()) return null;

  const reminderDays = Array.isArray(value.reminderDays)
    ? [...new Set(value.reminderDays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 365))]
    : [...DEFAULT_REMINDER_DAYS];

  const release = parseRelease(value.release);
  const type = value.trackedReleaseType;

  return {
    key: watchlistKey(mediaType, id),
    id,
    mediaType,
    title,
    originalTitle: typeof value.originalTitle === 'string' ? value.originalTitle : title,
    posterPath: typeof value.posterPath === 'string' ? value.posterPath : null,
    release,
    trackedReleaseType: type === 'theatrical' || type === 'digital' ? type : inferReleaseType(release),
    theatricalReleaseDate: parseOptionalDate(value.theatricalReleaseDate),
    digitalReleaseDate: parseOptionalDate(value.digitalReleaseDate),
    ...(mediaType === 'movie'
      ? {
          digitalReleaseRegion: parseDigitalRegion(value.digitalReleaseRegion),
          digitalReleaseNote: parseOptionalString(value.digitalReleaseNote),
          uaStreamingProviders: parseUaProviders(value.uaStreamingProviders),
          uaWatchLink: parseOptionalString(value.uaWatchLink),
        }
      : {}),
    announcedSeason:
      typeof value.announcedSeason === 'number' && value.announcedSeason >= 0 ? value.announcedSeason : undefined,
    previousReleaseDate: typeof value.previousReleaseDate === 'string' ? toIsoDate(value.previousReleaseDate) : null,
    addedAt: typeof value.addedAt === 'number' ? value.addedAt : Date.now(),
    lastSyncedAt: 0, // одразу перевірити дати в TMDB
    reminderDays,
    notificationIds: [],
    calendarEventId: null,
  };
}

export function parseBackup(text: string): WatchlistItem[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError('Файл не є коректним JSON.');
  }
  if (!isRecord(json) || json.format !== BACKUP_FORMAT) {
    throw new BackupError('Це не файл бекапу Release Tracker.');
  }
  if (typeof json.version !== 'number' || json.version > BACKUP_VERSION) {
    throw new BackupError('Бекап створено новішою версією застосунку. Онови застосунок.');
  }
  if (!Array.isArray(json.items)) throw new BackupError('У файлі немає списку тайтлів.');

  const byKey = new Map<string, WatchlistItem>();
  for (const raw of json.items) {
    const item = parseItem(raw);
    if (item) byKey.set(item.key, item);
  }
  if (byKey.size === 0 && json.items.length > 0) throw new BackupError('Жоден запис у файлі не вдалося прочитати.');
  return [...byKey.values()];
}

export type ImportMode = 'merge' | 'replace';

/** merge: наявні записи пріоритетніші (зберігають свої нагадування й подію в календарі). */
export function combineItems(
  existing: readonly WatchlistItem[],
  imported: readonly WatchlistItem[],
  mode: ImportMode,
): WatchlistItem[] {
  if (mode === 'replace') return [...imported];
  const result = new Map(existing.map((item) => [item.key, item]));
  for (const item of imported) if (!result.has(item.key)) result.set(item.key, item);
  return [...result.values()];
}

// ───────────── Файли ─────────────

export async function exportBackup(): Promise<void> {
  const items = Object.values(useWatchlist.getState().items);
  if (items.length === 0) throw new BackupError('Список порожній — нічого експортувати.');

  const file = new File(Paths.cache, `release-tracker-${todayIsoDate()}.json`);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(buildBackup(items), null, 2));

  if (!(await Sharing.isAvailableAsync())) throw new BackupError('Надсилання файлів недоступне на цьому пристрої.');
  // Системне меню: Google Диск, Telegram, «Зберегти у Файли» тощо.
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Зберегти бекап списку',
    UTI: 'public.json',
  });
}

/** @returns розібрані записи або null, якщо користувач закрив вибір файлу. */
export async function pickBackup(): Promise<WatchlistItem[] | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // Android часто віддає .json як octet-stream, тож не звужуємо тип
    type: ['application/json', 'application/octet-stream', 'text/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  if (!asset) return null;
  return parseBackup(await new File(asset.uri).text());
}

export async function applyImport(imported: WatchlistItem[], mode: ImportMode): Promise<number> {
  const store = useWatchlist.getState();
  const existing = Object.values(store.items);
  const next = combineItems(existing, imported, mode);

  // Нагадування записів, яких більше немає в списку, треба скасувати.
  const nextKeys = new Set(next.map((item) => item.key));
  await cancelReminders(existing.filter((item) => !nextKeys.has(item.key)).flatMap((item) => item.notificationIds));

  store.replaceAll(next);
  await reconcileAllReminders();
  void syncReleases(); // імпортовані мають lastSyncedAt = 0 — оновляться одразу
  return next.length;
}
