// app/recommendations/[fieldId].tsx
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useFieldRecommendations } from '@/hooks/use-field-recommendations';

import { createRecommendationsStyles } from '@/styles/recommendations.styles';

import type { Recommendation } from '@/services/api_recommendations';
import FieldVisualization from '@/field-visualization/FieldVisualization';

type RecommendationStyles = ReturnType<typeof createRecommendationsStyles>;

function RecommendationCard({
  recommendation,
  styles,
}: {
  recommendation: Recommendation;
  styles: RecommendationStyles;
}) {
  const { t, i18n } = useTranslation();

  const severityColors: Record<string, string> = {
    info: '#4682B4',
    low: '#69A96B',
    medium: '#E5A63B',
    high: '#D9534F',
  };

  const severityColor = severityColors[recommendation.severity] ?? '#777777';

  const dateFormat = (date: string) =>
    new Date(date).toLocaleDateString(i18n.resolvedLanguage || 'ca', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

  return (
    <View style={styles.recommendationCard}>
      <View style={styles.cardHeader}>
        <View style={styles.categoryContainer}>
          <Text style={styles.category}>
            {t(`recommendations.categories.${recommendation.category}`, {
              defaultValue: recommendation.category,
            })}
          </Text>
        </View>

        <View
          style={[styles.severityBadge, { backgroundColor: severityColor }]}
        >
          <Text style={styles.severityText}>
            {t(`recommendations.severities.${recommendation.severity}`, {
              defaultValue: recommendation.severity,
            })}
          </Text>
        </View>
      </View>

      <Text style={styles.recommendationTitle}>{recommendation.title}</Text>

      <Text style={styles.description}>{recommendation.description}</Text>

      {/* Motiu de la recomanació */}
      <View style={styles.reasonContainer}>
        <Text style={styles.reasonTitle}>{t('recommendations.basedOn')}</Text>

        <Text style={styles.reason}>
          {recommendation.based_on?.reason ?? ''}
        </Text>

        {(recommendation.based_on?.data ?? []).map((item, index) => (
          <Text key={`${recommendation.id}-${index}`} style={styles.dataItem}>
            • {item}
          </Text>
        ))}
      </View>

      <View style={styles.dateContainer}>
        <Text style={styles.dateText}>
          {t('recommendations.generatedAt')}:{' '}
          {dateFormat(recommendation.generated_at)}
        </Text>

        <Text style={styles.dateText}>
          {t('recommendations.expiresAt')}:{' '}
          {dateFormat(recommendation.expires_at)}
        </Text>
      </View>
    </View>
  );
}

export default function RecommendationsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  const styles = createRecommendationsStyles(
    colorScheme === 'dark',
    width,
    height,
  );

  const { fieldId, fieldName, zoneId, zoneName } = useLocalSearchParams<{
    fieldId: string;
    fieldName: string;
    zoneId?: string;
    zoneName?: string;
  }>();

  const recommendationArgs: [string | null, string] | [
    string | null,
    string,
    string,
  ] = zoneId
    ? [fieldId ?? null, i18n.resolvedLanguage || i18n.language, zoneId]
    : [fieldId ?? null, i18n.resolvedLanguage || i18n.language];
  const { status, data, retry } =
    useFieldRecommendations(...recommendationArgs);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: t('recommendations.screenTitle'),
          headerBackTitle: t('common.back', {
            defaultValue: t('recommendations.back'),
          }),
        }}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.content}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t('common.back', {
              defaultValue: t('recommendations.back'),
            })}
            hitSlop={8}
            style={styles.backButton}
          >
            <Image
              source={require('@assets/images/left_arrow.png')}
              style={styles.backButtonIcon}
              resizeMode="contain"
            />
          </Pressable>

          <View style={styles.header}>
            <Text style={styles.title}>
              {zoneName
                ? t('recommendations.zoneTitle')
                : t('recommendations.title')}
            </Text>

            <Text style={styles.subtitle}>{t('recommendations.subtitle')}</Text>

            <Text style={styles.fieldLabel}>
              {t('recommendations.field')} {fieldName}
              {zoneName ? ` · ${zoneName}` : ''}
            </Text>
          </View>

          {Boolean(fieldId) && Number.isFinite(Number(fieldId)) && (
            <>
              <FieldVisualization
                fieldId={Number(fieldId)}
                height={Math.min(420, Math.max(260, width * 0.65))}
              />
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/field-visualization/[fieldId]',
                    params: { fieldId },
                  })
                }
                accessibilityRole="button"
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
                  {t('field3d.openDetail')}
                </Text>
              </Pressable>
            </>
          )}

          {status === 'loading' && (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color="#3D8B55" />

              <Text style={styles.loadingText}>
                {t('recommendations.loading')}
              </Text>
            </View>
          )}

          {status === 'error' && (
            <View style={styles.centerContainer}>
              <Text style={styles.errorText}>
                {t('recommendations.loadError')}
              </Text>

              <Pressable onPress={retry} style={styles.retryButton}>
                <Text style={styles.retryText}>
                  {t('recommendations.retry')}
                </Text>
              </Pressable>
            </View>
          )}

          {status === 'success' && (
            <>
              {data.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyTitle}>
                    {t('recommendations.emptyTitle')}
                  </Text>

                  <Text style={styles.emptyText}>
                    {t('recommendations.emptyDescription')}
                  </Text>
                </View>
              ) : (
                <>
                  <Text style={styles.resultsCount}>
                    {t('recommendations.results', {
                      count: data.length,
                    })}
                  </Text>

                  <View style={styles.recommendationGrid}>
                    {data.map((recommendation) => (
                      <RecommendationCard
                        key={recommendation.id}
                        recommendation={recommendation}
                        styles={styles}
                      />
                    ))}
                  </View>
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
