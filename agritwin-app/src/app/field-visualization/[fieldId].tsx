import { ScrollView, View, useWindowDimensions } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import FieldVisualization from '@/field-visualization/FieldVisualization';

export default function FieldVisualizationDetail() {
  const { fieldId } = useLocalSearchParams<{ fieldId: string }>();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#f4f4ed' }}
      contentContainerStyle={{ padding: 16 }}
    >
      <Stack.Screen options={{ title: t('field3d.title') }} />
      <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center' }}>
        <FieldVisualization
          fieldId={Number(fieldId)}
          height={Math.max(350, height * 0.65)}
          place="field"
        />
      </View>
    </ScrollView>
  );
}
