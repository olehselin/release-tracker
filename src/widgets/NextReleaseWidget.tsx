import { FlexWidget, ImageWidget, TextWidget } from 'react-native-android-widget';

import { pluralUk } from '@/lib/countdown';

import type { WidgetData } from './widgetData';

export const WIDGET_NAME = 'NextRelease';

/** Має збігатися зі `scheme` в app.config.ts — expo-router відкриє екран деталей. */
const APP_SCHEME = 'releasetracker';

const C = {
  bg: '#16161D',
  text: '#F5F5F7',
  muted: '#9A9AA8',
  accent: '#E50914',
  poster: '#1F1F29',
} as const;

function daysLabel(daysLeft: number): string {
  if (daysLeft <= 0) return 'Сьогодні!';
  if (daysLeft === 1) return 'Завтра';
  return `через ${daysLeft} ${pluralUk(daysLeft, 'день', 'дні', 'днів')}`;
}

export function NextReleaseWidget({ data }: { data: WidgetData }) {
  const { next } = data;

  if (!next) {
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: C.bg,
          borderRadius: 16,
          padding: 16,
          justifyContent: 'center',
        }}
      >
        <TextWidget text="Найближча прем’єра" style={{ fontSize: 12, color: C.muted }} />
        <TextWidget
          text={data.totalTracked === 0 ? 'Список порожній' : 'Нових дат поки немає'}
          style={{ fontSize: 17, color: C.text, fontWeight: '600', marginTop: 4 }}
        />
        <TextWidget
          text={data.totalTracked === 0 ? 'Додай фільм або серіал у застосунку' : `Відстежую: ${data.totalTracked}`}
          style={{ fontSize: 12, color: C.muted, marginTop: 4 }}
        />
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `${APP_SCHEME}://details/${next.mediaType}/${next.id}` }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: C.bg,
        borderRadius: 16,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {next.posterUrl ? (
        <ImageWidget
          image={next.posterUrl as `https:${string}`}
          imageWidth={60}
          imageHeight={90}
          radius={8}
          style={{ marginRight: 12 }}
        />
      ) : (
        <FlexWidget
          style={{
            width: 60,
            height: 90,
            borderRadius: 8,
            backgroundColor: C.poster,
            marginRight: 12,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget text="🎬" style={{ fontSize: 24 }} />
        </FlexWidget>
      )}

      <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
        <TextWidget text={daysLabel(next.daysLeft)} style={{ fontSize: 20, color: C.accent, fontWeight: '700' }} />
        <TextWidget
          text={next.title}
          maxLines={2}
          truncate="END"
          style={{ fontSize: 15, color: C.text, fontWeight: '600', marginTop: 2 }}
        />
        <TextWidget text={next.releaseLabel} maxLines={1} truncate="END" style={{ fontSize: 11, color: C.muted, marginTop: 2 }} />
        {data.moreCount > 0 && (
          <TextWidget
            text={`+ ще ${data.moreCount} ${pluralUk(data.moreCount, 'прем’єра', 'прем’єри', 'прем’єр')}`}
            style={{ fontSize: 11, color: C.muted, marginTop: 4 }}
          />
        )}
      </FlexWidget>
    </FlexWidget>
  );
}
