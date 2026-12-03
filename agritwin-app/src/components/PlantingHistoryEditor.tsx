import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { OptionChip } from './OptionChip';
import { Colors } from '../constants/theme';
import { styles } from '../styles/create-field.styles';
import type { PlantingDraft } from '../utils/plantingHistory';

type Props = {
  drafts: PlantingDraft[];
  onChange: (drafts: PlantingDraft[]) => void;
  sectionNames: string[];
  disabled?: boolean;
};

export function PlantingHistoryEditor({
  drafts,
  onChange,
  sectionNames,
  disabled = false,
}: Props) {
  const { t } = useTranslation();
  const chipStyles = {
    style: styles.chip,
    selectedStyle: styles.chipSelected,
    textStyle: styles.chipText,
    selectedTextStyle: styles.chipTextSelected,
  };
  const update = (id: number, patch: Partial<PlantingDraft>) => {
    onChange(
      drafts.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)),
    );
  };
  return (
    <View style={editorStyles.list}>
      <Text style={styles.label}>
        {t('settings.fieldExtras.plantingQuestion')}
      </Text>
      {drafts.map((draft, index) => (
        <View key={draft.id} style={editorStyles.record}>
          <View style={editorStyles.heading}>
            <Text style={styles.label}>
              {t('settings.fieldPlanting.cropNumber', { number: index + 1 })}
            </Text>
            {drafts.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('settings.fieldPlanting.removeCrop', {
                  number: index + 1,
                })}
                onPress={() =>
                  onChange(drafts.filter((item) => item.id !== draft.id))
                }
                disabled={disabled}
              >
                <Text style={editorStyles.remove}>
                  {t('settings.fieldPlanting.remove')}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <TextInput
            style={styles.input}
            accessibilityLabel={t('settings.fieldPlanting.cropNumber', {
              number: index + 1,
            })}
            value={draft.crop}
            onChangeText={(crop) => update(draft.id, { crop })}
            placeholder={t('settings.fieldPlanting.cropPlaceholder')}
            placeholderTextColor={Colors.light.textMuted}
            maxLength={100}
            editable={!disabled}
          />
          <Text style={styles.label}>{t('settings.fieldPlanting.period')}</Text>
          <View style={styles.chipRow}>
            <OptionChip
              {...chipStyles}
              label={t('settings.fieldExtras.current')}
              selected={draft.period === 'current'}
              onPress={() => update(draft.id, { period: 'current' })}
              disabled={disabled}
            />
            <OptionChip
              {...chipStyles}
              label={t('settings.fieldExtras.lastYear')}
              selected={draft.period === 'last-year'}
              onPress={() => update(draft.id, { period: 'last-year' })}
              disabled={disabled}
            />
          </View>
          <Text style={styles.label}>
            {t('settings.fieldPlanting.cropZones')}
          </Text>
          <View style={styles.chipRow}>
            <OptionChip
              {...chipStyles}
              label={t(
                sectionNames.length
                  ? 'settings.fieldPlanting.allZones'
                  : 'settings.fieldExtras.wholeField',
              )}
              selected={draft.sections === null}
              onPress={() => update(draft.id, { sections: null })}
              disabled={disabled}
            />
            {sectionNames.map((name) => {
              const selected =
                draft.sections === null || draft.sections.includes(name);
              return (
                <OptionChip
                  {...chipStyles}
                  key={name}
                  label={name}
                  selected={selected}
                  onPress={() => {
                    const next =
                      draft.sections === null
                        ? [name]
                        : selected
                          ? draft.sections.length > 1
                            ? draft.sections.filter((item) => item !== name)
                            : draft.sections
                          : [...draft.sections, name];
                    update(draft.id, {
                      sections:
                        next.length === sectionNames.length ? null : next,
                    });
                  }}
                  disabled={disabled}
                />
              );
            })}
          </View>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        style={styles.boundaryButton}
        onPress={() =>
          onChange([
            ...drafts,
            {
              id: Math.max(...drafts.map((draft) => draft.id), 0) + 1,
              crop: '',
              period: 'current',
              sections: null,
            },
          ])
        }
        disabled={disabled}
      >
        <Text style={styles.boundaryTitle}>
          {t('settings.fieldPlanting.addCrop')}
        </Text>
      </Pressable>
    </View>
  );
}

const editorStyles = StyleSheet.create({
  list: { gap: 16 },
  record: {
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.light.surfaceSecondary,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  remove: { color: Colors.light.primaryDark, textDecorationLine: 'underline' },
});
