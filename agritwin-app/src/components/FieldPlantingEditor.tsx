import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CropSuggestInput } from './PlantingHistoryEditor';
import { OptionChip } from './OptionChip';
import { styles } from '../styles/create-field.styles';

export type EditablePlanting = {
  id: number;
  crop: string;
  fao_id?: string | null;
  period: string;
  section: string | null;
  needsFao?: boolean;
};

export function FieldPlantingEditor({
  records,
  sectionNames,
  disabled,
  onChange,
}: Readonly<{
  records: EditablePlanting[];
  sectionNames: string[];
  disabled: boolean;
  onChange: (records: EditablePlanting[]) => void;
}>) {
  const { t } = useTranslation();
  const chipStyles = {
    style: styles.chip,
    selectedStyle: styles.chipSelected,
    textStyle: styles.chipText,
    selectedTextStyle: styles.chipTextSelected,
  };
  function update(index: number, patch: Partial<EditablePlanting>) {
    onChange(
      records.map((record, i) =>
        i === index ? { ...record, ...patch } : record,
      ),
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.label}>
        {t('settings.fieldExtras.plantingQuestion')}
      </Text>
      {records.map((record, index) => (
        <View key={record.id} style={{ gap: 8 }}>
          <CropSuggestInput
            draft={{
              id: index,
              crop: record.crop,
              fao_id: record.fao_id,
              period: record.period === 'last-year' ? 'last-year' : 'current',
              sections: record.section ? [record.section] : null,
            }}
            label={t('settings.fieldPlanting.cropNumber', {
              number: index + 1,
            })}
            placeholder={t('settings.fieldPlanting.cropPlaceholder')}
            disabled={disabled}
            onChange={(patch) => update(index, { ...patch, needsFao: true })}
          />
          <Text style={styles.label}>{t('settings.fieldPlanting.period')}</Text>
          <View style={styles.chipRow}>
            {(['current', 'last-year'] as const).map((period) => (
              <OptionChip
                key={period}
                {...chipStyles}
                label={t(
                  period === 'current'
                    ? 'settings.fieldExtras.current'
                    : 'settings.fieldExtras.lastYear',
                )}
                selected={record.period === period}
                onPress={() => update(index, { period })}
                disabled={disabled}
              />
            ))}
          </View>
          {sectionNames.length > 0 && (
            <>
              <Text style={styles.label}>
                {t('settings.fieldPlanting.cropZones')}
              </Text>
              <View style={styles.chipRow}>
                {[null, ...sectionNames].map((section) => (
                  <OptionChip
                    key={section ?? '__all'}
                    {...chipStyles}
                    label={section ?? t('settings.fieldPlanting.allZones')}
                    selected={record.section === section}
                    onPress={() => update(index, { section })}
                    disabled={disabled}
                  />
                ))}
              </View>
            </>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => onChange(records.filter((_, i) => i !== index))}
          >
            <Text style={styles.chipText}>
              {t('settings.fieldPlanting.removeCrop', { number: index + 1 })}
            </Text>
          </Pressable>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() =>
          onChange([
            ...records,
            {
              id: Math.max(0, ...records.map((record) => record.id)) + 1,
              crop: '',
              period: 'current',
              section: sectionNames[0] ?? null,
              needsFao: true,
            },
          ])
        }
      >
        <Text style={styles.label}>{t('settings.fieldPlanting.addCrop')}</Text>
      </Pressable>
    </View>
  );
}
