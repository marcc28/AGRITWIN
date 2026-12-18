import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { DigitalTwinCard } from '@/digital-twin/DigitalTwinCard';
import { Colors } from '@/constants/theme';
import { styles } from '@/styles/field-detail.styles';
import { parseId } from '@/utils/parseId';

function leaveForecast() {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace('/app/home');
}

/** The next days of the field, playing on their own. Opened from the dashboard. */
export default function TwinForecastScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ fieldId?: string | string[] }>();
  const fieldId = parseId(params.fieldId);
  const valid = Number.isInteger(fieldId) && fieldId > 0;

  return (
    <View testID="twin-forecast-screen" style={styles.screen}>
      <View style={styles.dataHeader}>
        <Pressable
          testID="twin-forecast-back"
          accessibilityRole="button"
          style={styles.backRow}
          onPress={leaveForecast}
        >
          <Ionicons
            name="chevron-back"
            size={18}
            color={Colors.light.textSecondary}
          />
          <Text style={styles.backText}>{t('twin.forecastBack')}</Text>
        </Pressable>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {valid ? (
          <DigitalTwinCard fieldId={fieldId} variant="forecast" />
        ) : (
          <Text style={styles.emptyText}>{t('settings.errors.invalidId')}</Text>
        )}
      </ScrollView>
    </View>
  );
}
