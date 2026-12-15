import { useRef } from 'react';
import {
  ScrollView,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { FieldCropsCard } from '@/components/FieldCropsCard';
import FieldVisualization from '@/field-visualization/FieldVisualization';
import { useCurrentField } from '@/hooks/use-current-field';
import { useCachedQuery } from '@/hooks/use-cached-query';
import { useInfiniteFieldCrops } from '@/hooks/use-infinite-field-crops';
import { createAddCropHandler } from '@/services/fieldCropNavigation';
import { fieldZonesQuery } from '@/services/queries';
import { getCropsStyles } from '../../styles/crops.styles';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const styles = getCropsStyles(width, height);
  const field = useCurrentField();
  const openAddCrop = createAddCropHandler(field, router.push);
  const crops = useInfiniteFieldCrops(field ? Number(field.id) : null);
  const zonesQuery = useCachedQuery({
    ...fieldZonesQuery(field ? Number(field.id) : -1),
    enabled: field != null && Number.isFinite(Number(field.id)),
  });
  const scrollMetrics = useRef({
    contentHeight: 0,
    viewportHeight: 0,
    offset: 0,
  });
  const openCropDetails = () => {
    if (!field) return;
    router.push({
      pathname: '/crop-detail',
      params: { id: String(field.id) },
    } as unknown as Href);
  };

  function maybeLoadMore() {
    const { contentHeight, viewportHeight, offset } = scrollMetrics.current;
    if (contentHeight <= 0 || viewportHeight <= 0) return;
    const remaining = contentHeight - viewportHeight - offset;
    if (
      crops.hasMore &&
      !crops.loadingMore &&
      (contentHeight <= viewportHeight ||
        remaining < Math.max(240, viewportHeight * 0.35))
    ) {
      void crops.loadMore();
    }
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    scrollMetrics.current.offset = event.nativeEvent.contentOffset.y;
    maybeLoadMore();
  }

  function onScrollLayout(event: LayoutChangeEvent) {
    scrollMetrics.current.viewportHeight = event.nativeEvent.layout.height;
    maybeLoadMore();
  }

  const zonesState =
    field === undefined
      ? { status: 'loading' as const, data: [] }
      : field === null
        ? { status: 'success' as const, data: [] }
        : zonesQuery.data
          ? { status: 'success' as const, data: zonesQuery.data }
          : zonesQuery.isError
            ? {
                status: 'error' as const,
                data: [],
                error:
                  zonesQuery.error instanceof Error
                    ? zonesQuery.error.message
                    : t('fieldCrops.loadError'),
              }
            : { status: 'loading' as const, data: [] };

  function retryLoading() {
    void crops.retry();
    void zonesQuery.refetch();
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        testID="crops-scroll-view"
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator
        onLayout={onScrollLayout}
        onContentSizeChange={(_contentWidth, contentHeight) => {
          scrollMetrics.current.contentHeight = contentHeight;
          maybeLoadMore();
        }}
        onScroll={onScroll}
        scrollEventThrottle={200}
      >
        <View style={styles.container}>
          <Text style={styles.date}>{t('settings.eyebrow')}</Text>
          <Text style={styles.title}>{t('settings.title')}</Text>

          {field && (
            <>
              <FieldVisualization
                fieldId={Number(field.id)}
                height={Math.min(460, Math.max(300, width * 0.42))}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/recommendations/[fieldId]',
                    params: {
                      fieldId: String(field.id),
                      fieldName: field.name,
                    },
                  })
                }
                style={{
                  backgroundColor: '#547654',
                  borderRadius: 9,
                  padding: 14,
                  marginBottom: 20,
                }}
              >
                <Text
                  style={{
                    color: '#fff',
                    fontWeight: '700',
                    textAlign: 'center',
                  }}
                >
                  {t('recommendations.view')}
                </Text>
              </Pressable>
            </>
          )}

          <FieldCropsCard
            state={crops}
            zonesState={zonesState}
            fieldName={field?.name ?? ''}
            onRetry={retryLoading}
            onAdd={openAddCrop}
            onEdit={openCropDetails}
            addDisabled={!field}
            loadingMore={crops.loadingMore}
          />
        </View>
      </ScrollView>
    </View>
  );
}
