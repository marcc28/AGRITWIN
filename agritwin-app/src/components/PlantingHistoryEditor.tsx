import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { OptionChip } from './OptionChip';
import { Colors } from '../constants/theme';
import { styles } from '../styles/create-field.styles';
import type { PlantingDraft } from '../utils/plantingHistory';
import { getAuth } from '../services/auth';
import {
  listFaoCrops,
  suggestFaoCrops,
  type FaoCropSuggestion,
} from '../services/api_crops';
import { requestLanguage } from '../services/appLanguage';

export function CropSuggestInput({
  draft,
  label,
  placeholder,
  disabled,
  onChange,
}: Readonly<{
  draft: PlantingDraft;
  label: string;
  placeholder: string;
  disabled: boolean;
  onChange: (patch: Partial<PlantingDraft>) => void;
}>) {
  const [suggestions, setSuggestions] = useState<FaoCropSuggestion[]>([]);
  const [focused, setFocused] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestVersion = useRef(0);
  const [searchState, setSearchState] = useState<'idle' | 'empty' | 'error'>(
    'idle',
  );
  const { t, i18n } = useTranslation();
  const language = (
    i18n?.resolvedLanguage ||
    i18n?.language ||
    requestLanguage()
  ).slice(0, 2);
  useEffect(() => {
    if (!focused) return;
    const query = draft.fao_id ? '' : draft.crop.trim();
    if (query.length === 1) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const auth = await getAuth();
        if (!auth?.token) return;
        const found = query
          ? await suggestFaoCrops(query, auth.token, language)
          : await listFaoCrops(auth.token, language);
        if (!active) return;
        setSuggestions(found);
        setHasMore(!query && found.length === 20);
        setSearchState(found.length ? 'idle' : 'empty');
      } catch (error) {
        if (!active) return;
        setSuggestions([]);
        const message = error instanceof Error ? error.message : '';
        setSearchState(/no crops found/i.test(message) ? 'empty' : 'error');
      }
    }, 250);
    return () => {
      active = false;
      requestVersion.current += 1;
      clearTimeout(timer);
    };
  }, [draft.crop, draft.fao_id, focused, language]);
  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    const version = requestVersion.current;
    try {
      const auth = await getAuth();
      if (!auth?.token) return;
      const next = await listFaoCrops(auth.token, language, suggestions.length);
      if (version !== requestVersion.current) return;
      setSuggestions((current) => [...current, ...next]);
      setHasMore(next.length === 20);
    } catch {
      setSearchState('error');
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }
  return (
    <View>
      <TextInput
        style={styles.input}
        accessibilityLabel={label}
        value={draft.crop}
        onFocus={() => setFocused(true)}
        onChangeText={(crop) => {
          requestVersion.current += 1;
          setFocused(true);
          setSuggestions([]);
          setSearchState('idle');
          onChange({ crop, fao_id: null });
        }}
        placeholder={placeholder}
        placeholderTextColor={Colors.light.textMuted}
        maxLength={100}
        editable={!disabled}
      />
      {focused && suggestions.length > 0 ? (
        <View style={editorStyles.suggestions}>
          {suggestions.map((crop) => (
            <Pressable
              key={crop.fao_id}
              accessibilityRole="button"
              accessibilityLabel={`${crop.name} (FAO ${crop.fao_id})`}
              onPress={() => {
                onChange({ crop: crop.name, fao_id: crop.fao_id });
                setFocused(false);
                setSuggestions([]);
                setSearchState('idle');
              }}
            >
              <Text style={editorStyles.suggestion}>
                {crop.name}
                {crop.scientific_name ? ` · ${crop.scientific_name}` : ''}
              </Text>
            </Pressable>
          ))}
          {hasMore && (draft.fao_id || !draft.crop.trim()) && (
            <Pressable
              accessibilityRole="button"
              disabled={loadingMore}
              onPress={() => void loadMore()}
            >
              <Text style={editorStyles.suggestion}>
                {t('settings.manageCrops.loadMore')}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {!draft.fao_id && searchState === 'empty' ? (
        <Text style={editorStyles.note}>
          {t('settings.fieldPlanting.noMatches')}
        </Text>
      ) : null}
      {!draft.fao_id && searchState === 'error' ? (
        <Text style={editorStyles.note}>
          {t('settings.fieldPlanting.searchFailed')}
        </Text>
      ) : null}
      {!draft.fao_id &&
      suggestions.length === 0 &&
      draft.crop.trim().length >= 2 &&
      searchState === 'idle' ? (
        <Text style={editorStyles.note}>
          {t('settings.fieldPlanting.pickFromList')}
        </Text>
      ) : null}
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
  const zones: Array<string | null> =
    sectionNames.length > 0 ? sectionNames : [null];
  function draftFor(zone: string | null, index: number): PlantingDraft {
    const found = drafts.find((draft) =>
      zone === null
        ? draft.sections == null
        : draft.sections?.length === 1 && draft.sections[0] === zone,
    );
    return (
      found ?? {
        id: index + 1,
        crop: '',
        period: 'current',
        sections: zone ? [zone] : null,
      }
    );
  }
  function updateZone(
    zone: string | null,
    index: number,
    patch: Partial<PlantingDraft>,
  ) {
    const next = zones.map((name, item) => {
      const current = draftFor(name, item);
      if (item !== index) return current;
      return {
        ...current,
        ...patch,
        sections: name ? [name] : null,
      };
    });
    onChange(next);
  }
  return (
    <View style={editorStyles.list}>
      <Text style={styles.label}>
        {t('settings.fieldExtras.plantingQuestion')}
      </Text>
      {zones.map((zone, index) => {
        const draft = draftFor(zone, index);
        const title =
          zone ??
          t(
            sectionNames.length
              ? 'settings.fieldPlanting.allZones'
              : 'settings.fieldExtras.wholeField',
          );
        return (
          <View key={zone ?? 'field'} style={editorStyles.record}>
            <Text style={styles.label}>{title}</Text>
            <CropSuggestInput
              draft={draft}
              label={t('settings.fieldPlanting.cropNumber', {
                number: index + 1,
              })}
              placeholder={t('settings.fieldPlanting.cropPlaceholder')}
              disabled={disabled}
              onChange={(patch) => updateZone(zone, index, patch)}
            />
            <Text style={styles.label}>
              {t('settings.fieldPlanting.period')}
            </Text>
            <View style={styles.chipRow}>
              <OptionChip
                {...chipStyles}
                label={t('settings.fieldExtras.current')}
                selected={draft.period === 'current'}
                onPress={() => updateZone(zone, index, { period: 'current' })}
                disabled={disabled}
              />
              <OptionChip
                {...chipStyles}
                label={t('settings.fieldExtras.lastYear')}
                selected={draft.period === 'last-year'}
                onPress={() => updateZone(zone, index, { period: 'last-year' })}
                disabled={disabled}
              />
            </View>
          </View>
        );
      })}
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
  suggestions: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surface,
    overflow: 'hidden',
  },
  suggestion: { padding: 10, color: Colors.light.primaryDark },
  note: { marginTop: 6, color: Colors.light.textSecondary, fontSize: 13 },
});
