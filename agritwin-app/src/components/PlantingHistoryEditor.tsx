import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { OptionChip } from './OptionChip';
import { Colors } from '../constants/theme';
import { styles } from '../styles/create-field.styles';
import type { PlantingDraft } from '../utils/plantingHistory';
import { getAuth } from '../services/auth';
import { suggestFaoCrops, type FaoCropSuggestion } from '../services/api_crops';

function CropSuggestInput({
  draft,
  label,
  placeholder,
  disabled,
  onChange,
}: {
  draft: PlantingDraft;
  label: string;
  placeholder: string;
  disabled: boolean;
  onChange: (patch: Partial<PlantingDraft>) => void;
}) {
  const [suggestions, setSuggestions] = useState<FaoCropSuggestion[]>([]);
  const { i18n } = useTranslation();
  const language = i18n?.resolvedLanguage || i18n?.language || 'ca';
  useEffect(() => {
    if (draft.fao_id || draft.crop.trim().length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const auth = await getAuth();
        if (!auth?.token) return;
        const found = await suggestFaoCrops(draft.crop, auth.token, language);
        if (active) setSuggestions(found);
      } catch {
        if (active) setSuggestions([]);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [draft.crop, draft.fao_id, language]);
  return (
    <View>
      <TextInput
        style={styles.input}
        accessibilityLabel={label}
        value={draft.crop}
        onChangeText={(crop) => {
          setSuggestions([]);
          onChange({ crop, fao_id: null });
        }}
        placeholder={placeholder}
        placeholderTextColor={Colors.light.textMuted}
        maxLength={100}
        editable={!disabled}
      />
      {!draft.fao_id &&
        suggestions.map((crop) => (
          <Pressable
            key={crop.fao_id}
            accessibilityRole="button"
            accessibilityLabel={`${crop.name} (FAO ${crop.fao_id})`}
            onPress={() => {
              onChange({ crop: crop.name, fao_id: crop.fao_id });
              setSuggestions([]);
            }}
          >
            <Text style={editorStyles.suggestion}>
              {crop.name}
              {crop.scientific_name ? ` · ${crop.scientific_name}` : ''}
            </Text>
          </Pressable>
        ))}
    </View>
  );
}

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
          <CropSuggestInput
            draft={draft}
            label={t('settings.fieldPlanting.cropNumber', {
              number: index + 1,
            })}
            placeholder={t('settings.fieldPlanting.cropPlaceholder')}
            disabled={disabled}
            onChange={(patch) => update(draft.id, patch)}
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
  suggestion: { padding: 10, color: Colors.light.primaryDark },
});
