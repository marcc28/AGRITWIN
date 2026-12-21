import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { DateField } from '@/components/DateField';
import { Colors } from '@/constants/theme';
import { getAuth } from '@/services/auth';
import {
  resolveFaoCrop,
  listFaoCrops,
  suggestFaoCrops,
  type FaoCropSuggestion,
} from '@/services/api_crops';
import { requestLanguage } from '@/services/appLanguage';
import {
  createFieldCrop,
  deleteFieldCrop,
  updateFieldCrop,
  type FieldCrop,
} from '@/services/api_fieldCrops';
import { validateFieldCropDates } from '@/utils/fieldCropDraft';

type Props = {
  fieldId: number;
  zoneId: number;
  crop: FieldCrop | null;
  onChanged: () => void;
};

/** Crop and dates of one zone, edited where the zone is shown. */
export function ZoneCropEditor({ fieldId, zoneId, crop, onChanged }: Props) {
  const { t, i18n } = useTranslation();
  const language = (
    i18n?.resolvedLanguage ||
    i18n?.language ||
    requestLanguage()
  ).slice(0, 2);
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<FaoCropSuggestion | null>(
    crop?.crop_fao_id
      ? {
          fao_id: crop.crop_fao_id,
          name: crop.crop_name ?? '',
          scientific_name: null,
        }
      : null,
  );
  const [suggestions, setSuggestions] = useState<FaoCropSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [plantedAt, setPlantedAt] = useState(crop?.planted_at ?? '');
  const [harvestAt, setHarvestAt] = useState(crop?.expected_harvest_at ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const text = query.trim();
    if (
      (!focused && !text) ||
      text.length === 1 ||
      (picked && text === picked.name)
    ) {
      setSuggestions([]);
      setSearching(false);
      setSearched(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const auth = await getAuth();
          if (!auth?.token || !active) return;
          const found = text
            ? await suggestFaoCrops(text, auth.token, language)
            : await listFaoCrops(auth.token, language);
          if (!active) return;
          setSuggestions(found);
          setSearched(true);
        } catch {
          if (!active) return;
          setSuggestions([]);
          setSearched(true);
        } finally {
          if (active) setSearching(false);
        }
      })();
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [focused, language, picked, query]);

  useEffect(() => {
    setPicked(
      crop?.crop_fao_id
        ? {
            fao_id: crop.crop_fao_id,
            name: crop.crop_name ?? '',
            scientific_name: null,
          }
        : null,
    );
    setPlantedAt(crop?.planted_at ?? '');
    setHarvestAt(crop?.expected_harvest_at ?? '');
    setQuery('');
    setSuggestions([]);
    setSearched(false);
    setSaving(false);
    setError('');
  }, [
    crop?.id,
    crop?.crop_fao_id,
    crop?.crop_name,
    crop?.planted_at,
    crop?.expected_harvest_at,
  ]);

  async function save() {
    const pendingSearch = query.trim();
    if (pendingSearch && pendingSearch !== picked?.name) {
      setError(
        pendingSearch.length < 2
          ? t('fieldCrops.searchHint')
          : t('fieldCrops.noCropMatch'),
      );
      return;
    }
    const dateError = validateFieldCropDates(plantedAt, harvestAt);
    if (dateError) {
      setError(t(`settings.manageCrops.errors.${dateError}`));
      return;
    }
    if (!crop && !picked) {
      setError(t('settings.manageCrops.selectZoneAndFaoCrop'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const auth = await getAuth();
      if (!auth?.token) throw new Error(t('fieldCrops.saveFailed'));
      const faoChanged = Boolean(picked && picked.fao_id !== crop?.crop_fao_id);
      const cropId =
        crop && !faoChanged
          ? Number(crop.crop_id)
          : Number((await resolveFaoCrop(picked!, auth.token)).id);
      if (crop) {
        await updateFieldCrop(
          crop.id,
          {
            crop_id: cropId,
            planted_at: plantedAt || null,
            expected_harvest_at: harvestAt || null,
          },
          auth.token,
        );
      } else {
        await createFieldCrop(
          {
            field_id: fieldId,
            zone_id: zoneId,
            crop_id: cropId,
            planted_at: plantedAt || null,
            expected_harvest_at: harvestAt || null,
            status: 'planted',
          },
          auth.token,
        );
      }
      setQuery('');
      onChanged();
    } catch {
      setError(t('fieldCrops.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function markHarvested() {
    if (!crop || saving) return;
    setSaving(true);
    setError('');
    try {
      const auth = await getAuth();
      if (!auth?.token) throw new Error(t('fieldCrops.harvestFailed'));
      await deleteFieldCrop(crop.id, auth.token);
      onChanged();
    } catch {
      setError(t('fieldCrops.harvestFailed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View>
      {crop?.crop_name ? (
        <Text style={{ fontSize: 18, fontWeight: '700', color: '#244232' }}>
          {crop.crop_name}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel={t('fieldCrops.searchCrop')}
        value={query}
        onFocus={() => setFocused(true)}
        onChangeText={(value) => {
          setQuery(value);
          setPicked((current) =>
            current && value.trim() === current.name ? current : null,
          );
          setError('');
        }}
        placeholder={t('fieldCrops.searchCrop')}
        placeholderTextColor={Colors.light.textMuted}
        autoCorrect={false}
        editable={!saving}
        style={{
          marginTop: 10,
          minHeight: 44,
          borderWidth: 1,
          borderColor: Colors.light.border,
          borderRadius: 10,
          paddingHorizontal: 12,
          color: Colors.light.text,
          backgroundColor: '#FFFFFF',
        }}
      />
      {query.trim().length > 0 && query.trim().length < 2 ? (
        <Text style={{ marginTop: 6, color: Colors.light.textMuted }}>
          {t('fieldCrops.searchHint')}
        </Text>
      ) : null}
      {searching ? (
        <ActivityIndicator
          style={{ marginTop: 8 }}
          color={Colors.light.primary}
        />
      ) : null}
      {suggestions.length > 0 ? (
        <View style={{ marginTop: 6 }}>
          {suggestions.map((item) => (
            <Pressable
              key={item.fao_id}
              accessibilityRole="button"
              accessibilityLabel={item.name}
              onPress={() => {
                setPicked(item);
                setQuery(item.name);
                setSuggestions([]);
                setSearched(false);
              }}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderBottomColor: '#E4E8DF',
              }}
            >
              <Text style={{ color: '#244232', fontWeight: '600' }}>
                {item.name}
              </Text>
              {item.scientific_name ? (
                <Text style={{ color: Colors.light.textMuted, fontSize: 12 }}>
                  {item.scientific_name}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      {searched && !searching && suggestions.length === 0 ? (
        <Text style={{ marginTop: 6, color: Colors.light.textMuted }}>
          {t('fieldCrops.noCropMatch')}
        </Text>
      ) : null}

      <Text style={{ marginTop: 12, color: '#34433a', fontWeight: '600' }}>
        {t('fieldCrops.planted')}
      </Text>
      <DateField
        value={plantedAt}
        onChange={setPlantedAt}
        placeholder={t('settings.manageCrops.selectDate')}
        maximumDate={harvestAt || undefined}
        disabled={saving}
      />
      <Text style={{ marginTop: 12, color: '#34433a', fontWeight: '600' }}>
        {t('fieldCrops.expectedHarvest')}
      </Text>
      <DateField
        value={harvestAt}
        onChange={setHarvestAt}
        placeholder={t('settings.manageCrops.selectDate')}
        minimumDate={plantedAt || undefined}
        disabled={saving}
      />

      {error ? (
        <Text style={{ marginTop: 8, color: '#a43e3e' }}>{error}</Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={saving || (!crop && !picked)}
        onPress={() => void save()}
        style={{
          marginTop: 14,
          minHeight: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: Colors.light.primary,
          opacity: saving || (!crop && !picked) ? 0.5 : 1,
        }}
      >
        <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
          {saving ? t('fieldCrops.savingZone') : t('fieldCrops.saveZone')}
        </Text>
      </Pressable>

      {crop ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: false, disabled: saving }}
          disabled={saving}
          onPress={() => void markHarvested()}
          style={{
            marginTop: 14,
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Ionicons name="square-outline" size={22} color={Colors.light.text} />
          <Text style={{ flex: 1, color: '#244232' }}>
            {t('fieldCrops.harvestedAsk')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
