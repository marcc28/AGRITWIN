import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { type StoredDiagnosis } from '@/services/api_diagnosis';
import { styles } from '@/styles/diagnosis.styles';
import { DiagnosisResult } from './DiagnosisResult';
import { formatDiagnosisDate } from './diagnosisDate';

type DiagnosisHistoryModalProps = Readonly<{
  diagnosis: StoredDiagnosis | null;
  onClose: () => void;
}>;

export function DiagnosisHistoryModal({
  diagnosis,
  onClose,
}: DiagnosisHistoryModalProps) {
  const { t, i18n } = useTranslation();

  return (
    <Modal
      visible={diagnosis != null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.historyOverlay}>
        <View testID="diagnosis-history-detail" style={styles.historySheet}>
          <View style={styles.historySheetHeader}>
            <Text style={styles.sectionTitle}>
              {diagnosis
                ? formatDiagnosisDate(diagnosis.created_at, i18n.language)
                : ''}
            </Text>
            <Pressable
              testID="diagnosis-history-close"
              accessibilityRole="button"
              accessibilityLabel={t('diagnosis.close')}
              onPress={onClose}
            >
              <Ionicons
                name="close"
                size={26}
                color={Colors.light.primaryDark}
              />
            </Pressable>
          </View>
          <ScrollView>
            {diagnosis ? (
              <DiagnosisResult diagnosis={diagnosis} showDescription />
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
