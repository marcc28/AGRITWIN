import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { type StoredDiagnosis } from '@/services/api_diagnosis';
import { styles } from '@/styles/diagnosis.styles';
import { formatDiagnosisDate } from './diagnosisDate';

type DiagnosisHistoryProps = Readonly<{
  fieldName: string | null;
  status: 'loading' | 'success' | 'error';
  diagnoses: StoredDiagnosis[];
  onOpen: (diagnosis: StoredDiagnosis) => void;
  onRetry: () => void;
}>;

export function DiagnosisHistory({
  fieldName,
  status,
  diagnoses,
  onOpen,
  onRetry,
}: DiagnosisHistoryProps) {
  const { t, i18n } = useTranslation();

  let content;
  if (status === 'loading') {
    content = (
      <ActivityIndicator
        testID="diagnosis-history-loading"
        style={styles.historyLoading}
        color={Colors.light.primary}
      />
    );
  } else if (status === 'error') {
    content = (
      <View style={styles.historyMessage}>
        <Text style={styles.historyEmpty}>{t('diagnosis.history.error')}</Text>
        <Pressable
          accessibilityRole="button"
          style={styles.settingsButton}
          onPress={onRetry}
        >
          <Text style={styles.secondaryButtonText}>{t('diagnosis.retry')}</Text>
        </Pressable>
      </View>
    );
  } else if (diagnoses.length === 0) {
    content = (
      <Text style={styles.historyEmpty}>{t('diagnosis.history.empty')}</Text>
    );
  } else {
    content = diagnoses.map((diagnosis) => (
      <Pressable
        key={diagnosis.id}
        testID={`diagnosis-history-${diagnosis.id}`}
        accessibilityRole="button"
        accessibilityLabel={t('diagnosis.history.open', {
          name: diagnosis.name,
        })}
        style={styles.historyRow}
        onPress={() => onOpen(diagnosis)}
      >
        <Ionicons
          name={diagnosis.healthy ? 'leaf' : 'bug-outline'}
          size={20}
          color={
            diagnosis.healthy ? Colors.light.primary : Colors.light.dangerText
          }
        />
        <View style={styles.historyText}>
          <Text style={styles.historyName} numberOfLines={1}>
            {diagnosis.name}
          </Text>
          <Text style={styles.historyDate}>
            {formatDiagnosisDate(diagnosis.created_at, i18n.language)}
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={Colors.light.primaryDark}
        />
      </Pressable>
    ));
  }

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>
        {fieldName
          ? t('diagnosis.history.titleWithField', { field: fieldName })
          : t('diagnosis.history.title')}
      </Text>
      {content}
    </View>
  );
}
