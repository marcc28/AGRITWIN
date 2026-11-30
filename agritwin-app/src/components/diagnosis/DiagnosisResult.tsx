import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { type PlantDiagnosis } from '@/services/api_diagnosis';
import { styles } from '@/styles/diagnosis.styles';

type StatusItemProps = Readonly<{
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  warning: boolean;
}>;

function StatusItem({ icon, label, value, warning }: StatusItemProps) {
  return (
    <View style={styles.statusItem}>
      <Ionicons name={icon} size={20} color={Colors.light.primaryDark} />
      <Text style={styles.statusLabel}>{label}</Text>
      <Text
        style={[styles.statusValue, warning ? styles.statusValueWarning : null]}
      >
        {value}
      </Text>
    </View>
  );
}

type DiagnosisResultProps = Readonly<{
  diagnosis: PlantDiagnosis;
  /** Only the history shows it, because it has no photo. */
  showDescription?: boolean;
}>;

export function DiagnosisResult({
  diagnosis,
  showDescription = false,
}: DiagnosisResultProps) {
  const { t } = useTranslation();

  return (
    <>
      <View style={styles.card}>
        <View style={styles.resultHeader}>
          <Ionicons
            name={diagnosis.healthy ? 'leaf' : 'bug-outline'}
            size={24}
            color={
              diagnosis.healthy ? Colors.light.primary : Colors.light.dangerText
            }
          />
          <Text style={styles.resultName}>{diagnosis.name}</Text>
        </View>

        {diagnosis.healthy == null ? null : (
          <View
            style={[
              styles.badge,
              diagnosis.healthy ? styles.badgeHealthy : styles.badgeProblem,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                diagnosis.healthy
                  ? styles.badgeTextHealthy
                  : styles.badgeTextProblem,
              ]}
            >
              {diagnosis.healthy
                ? t('diagnosis.healthy')
                : t('diagnosis.problem')}
            </Text>
          </View>
        )}

        {diagnosis.confidence == null ? null : (
          <Text style={styles.confidence}>
            {t('diagnosis.confidence', {
              value: Math.round(diagnosis.confidence * 100),
            })}
          </Text>
        )}

        {showDescription && diagnosis.photo_description ? (
          <View style={styles.photoDescription}>
            <Ionicons
              name="image-outline"
              size={18}
              color={Colors.light.primaryDark}
              accessibilityLabel={t('diagnosis.history.photo')}
            />
            <Text style={styles.photoDescriptionText}>
              {diagnosis.photo_description}
            </Text>
          </View>
        ) : null}

        {diagnosis.advice ? (
          <Text style={styles.advice}>{diagnosis.advice}</Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('diagnosis.statusTitle')}</Text>
        <View style={styles.statusRow}>
          <StatusItem
            icon="water-outline"
            label={t('diagnosis.waterLabel')}
            value={t(`diagnosis.water.${diagnosis.water}`)}
            warning={diagnosis.water === 'lack' || diagnosis.water === 'excess'}
          />
          <StatusItem
            icon="sunny-outline"
            label={t('diagnosis.lightLabel')}
            value={t(`diagnosis.light.${diagnosis.light}`)}
            warning={diagnosis.light === 'lack' || diagnosis.light === 'excess'}
          />
          <StatusItem
            icon="basket-outline"
            label={t('diagnosis.harvestLabel')}
            value={t(`diagnosis.harvest.${diagnosis.harvest}`)}
            warning={false}
          />
        </View>
      </View>
    </>
  );
}
