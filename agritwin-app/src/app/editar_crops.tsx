import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import { FieldCropForm } from '@/components/FieldCropForm';
import { Colors } from '@/constants/theme';
import { getAuth } from '@/services/auth';
import { requestLanguage } from '@/services/appLanguage';
import {
  createFieldCrop,
  deleteFieldCrop,
  getFieldZones,
  updateFieldCrop,
  type FieldZone,
  type FieldCrop,
} from '@/services/api_fieldCrops';

import {
  listFaoCrops,
  resolveFaoCrop,
  suggestFaoCrops,
  type Crop,
} from '@/services/api_crops';

import { fieldCropsQuery } from '@/services/queries';
import { queryClient } from '@/services/queryClient';
import { parseId } from '@/utils/parseId';
import { getEditCropsStyles } from '@/styles/edit-crops.styles';
import {
  createFieldCropDraft,
  validateFieldCropDates,
} from '@/utils/fieldCropDraft';

const CROP_PAGE_SIZE = 50;

function asCrop(crop: {
  fao_id: string;
  name: string;
  scientific_name: string | null;
}): Crop {
  return {
    id: crop.fao_id,
    fao_id: crop.fao_id,
    name: crop.name,
    scientific_name: crop.scientific_name ?? '',
    category: '',
  };
}

export default function ManageFieldCropsScreen() {
  const { t, i18n } = useTranslation();
  const language = (
    i18n?.resolvedLanguage ||
    i18n?.language ||
    requestLanguage()
  ).slice(0, 2);
  const { width, height } = useWindowDimensions();
  const styles = getEditCropsStyles(width, height);
  const params = useLocalSearchParams<{
    id?: string | string[];
    cropName?: string | string[];
    zoneId?: string | string[];
  }>();
  const fieldId = parseId(params.id);
  const recommendedCropName = Array.isArray(params.cropName)
    ? params.cropName[0]
    : params.cropName;
  const recommendationZoneId = Array.isArray(params.zoneId)
    ? params.zoneId[0]
    : params.zoneId;

  const [loading, setLoading] = useState(true);
  const [loadingCrops, setLoadingCrops] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addingCrop, setAddingCrop] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [existingCrops, setExistingCrops] = useState<FieldCrop[]>([]);
  const [availableCrops, setAvailableCrops] = useState<Crop[]>([]);
  const [zones, setZones] = useState<FieldZone[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [editingCropId, setEditingCropId] = useState<string | number | null>(
    null,
  );
  const [cropOffset, setCropOffset] = useState(0);
  const [hasMoreCrops, setHasMoreCrops] = useState(true);
  const cropPageLoading = useRef(false);
  const cropSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const faoSearchRequest = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const cropEditorY = useRef(0);
  const [selectedCropId, setSelectedCropId] = useState('');
  const [selectedCropName, setSelectedCropName] = useState('');
  const [showCropForm, setShowCropForm] = useState(true);
  const [plantedAt, setPlantedAt] = useState('');
  const [expectedHarvestAt, setExpectedHarvestAt] = useState('');
  const [cropNotes, setCropNotes] = useState('');

  function goBack() {
    router.replace({
      pathname: '/crop-detail',
      params: { id: String(fieldId) },
    });
  }

  function addZone() {
    router.push({
      pathname: '/edit-field',
      params: {
        id: String(fieldId),
        from: 'edit-crops',
        step: 'zones',
      },
    });
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!Number.isFinite(fieldId)) {
          throw new Error(t('settings.errors.invalidId'));
        }
        const auth = await getAuth();
        if (!auth?.token) throw new Error(t('errors.noSession'));
        const [fieldCrops, crops, fieldZones] = await Promise.all([
          queryClient.query({ ...fieldCropsQuery(fieldId), staleTime: 0 }),
          listFaoCrops(auth.token, language, 0, CROP_PAGE_SIZE),
          getFieldZones(fieldId, auth.token),
        ]);
        if (!active) return;
        setExistingCrops(fieldCrops);
        setAvailableCrops(crops.map(asCrop));
        setZones(fieldZones);
        if (recommendationZoneId) {
          const parsedZoneId = Number(recommendationZoneId);
          if (
            fieldZones.some(
              (zone) => zone.id === parsedZoneId && !zone.is_virtual,
            )
          ) {
            setSelectedZoneId(parsedZoneId);
          }
        }
        setCropOffset(crops.length);
        setHasMoreCrops(crops.length === CROP_PAGE_SIZE);
      } catch (error) {
        if (active)
          setErrorMessage(
            error instanceof Error
              ? t(error.message)
              : t('settings.errors.loadCrops'),
          );
      } finally {
        if (active) {
          setLoading(false);
          setLoadingCrops(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
      if (cropSearchTimer.current) clearTimeout(cropSearchTimer.current);
    };
  }, [fieldId, recommendationZoneId, language, t]);
  async function searchCropCatalog(name: string) {
    faoSearchRequest.current += 1;
    try {
      const auth = await getAuth();
      if (!auth?.token) throw new Error(t('errors.noSession'));
      setLoadingCrops(true);
      setCropOffset(0);
      setHasMoreCrops(true);

      const crops = await listFaoCrops(
        auth.token,
        language,
        0,
        CROP_PAGE_SIZE,
        name,
      );
      setAvailableCrops(crops.map(asCrop));
      setCropOffset(crops.length);
      setHasMoreCrops(crops.length === CROP_PAGE_SIZE);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? t(error.message) : t('errors.searchCrops'),
      );
    } finally {
      setLoadingCrops(false);
    }
  }

  async function loadNextCropPage() {
    if (cropPageLoading.current || loadingCrops || !hasMoreCrops) return;
    cropPageLoading.current = true;
    setLoadingCrops(true);
    try {
      const auth = await getAuth();
      if (!auth?.token) throw new Error(t('errors.noSession'));
      const nextPage = await listFaoCrops(
        auth.token,
        language,
        cropOffset,
        CROP_PAGE_SIZE,
      );
      setAvailableCrops((current) => [...current, ...nextPage.map(asCrop)]);
      setCropOffset((offset) => offset + nextPage.length);
      setHasMoreCrops(nextPage.length === CROP_PAGE_SIZE);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t('settings.errors.loadCrops'),
      );
      setHasMoreCrops(false);
    } finally {
      cropPageLoading.current = false;
      setLoadingCrops(false);
    }
  }

  const searchFao = useCallback(
    async (query: string, selectBestSuggestion = false) => {
      const requestId = ++faoSearchRequest.current;
      try {
        const auth = await getAuth();
        if (!auth?.token) throw new Error(t('errors.noSession'));
        setLoadingCrops(true);
        const suggestions = await suggestFaoCrops(query, auth.token, language);
        if (requestId === faoSearchRequest.current) {
          const options = suggestions.map((crop) => ({
            id: crop.fao_id,
            fao_id: crop.fao_id,
            name: crop.name,
            scientific_name: crop.scientific_name ?? '',
            category: '',
          }));
          setAvailableCrops(options);
          setHasMoreCrops(false);
          if (selectBestSuggestion && options.length > 0) {
            const normalizedQuery = query.trim().toLocaleLowerCase(language);
            const match =
              options.find(
                (crop) =>
                  crop.name.trim().toLocaleLowerCase(language) ===
                  normalizedQuery,
              ) ??
              options.find((crop) =>
                crop.name.toLocaleLowerCase(language).includes(normalizedQuery),
              ) ??
              options[0];
            setSelectedCropId(String(match.fao_id));
            setSelectedCropName(match.name);
          }
        }
      } catch (error) {
        if (requestId === faoSearchRequest.current) {
          setErrorMessage(
            error instanceof Error
              ? t(error.message)
              : t('settings.errors.loadCrops'),
          );
        }
      } finally {
        if (requestId === faoSearchRequest.current) setLoadingCrops(false);
      }
    },
    [language, t],
  );

  useEffect(() => {
    if (loading || !recommendedCropName) return;
    setErrorMessage('');
    setShowCropForm(true);
    void searchFao(recommendedCropName, true);
  }, [loading, recommendedCropName, searchFao]);

  useEffect(() => {
    if (!showCropForm || (editingCropId === null && !recommendedCropName))
      return;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, cropEditorY.current - 16),
        animated: true,
      });
    });
  }, [showCropForm, editingCropId, recommendedCropName]);

  function scheduleFaoSearch(query: string) {
    if (cropSearchTimer.current) clearTimeout(cropSearchTimer.current);
    const requestId = ++faoSearchRequest.current;
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 2) {
      setLoadingCrops(false);
      return;
    }
    cropSearchTimer.current = setTimeout(() => {
      if (requestId === faoSearchRequest.current) {
        void searchFao(normalizedQuery);
      }
    }, 300);
  }

  function resetCropForm() {
    setEditingCropId(null);
    setSelectedCropId('');
    setSelectedCropName('');
    setSelectedZoneId(null);
    setPlantedAt('');
    setExpectedHarvestAt('');
    setCropNotes('');
    setShowCropForm(false);
  }

  function editFieldCrop(fieldCrop: FieldCrop) {
    const crop = availableCrops.find(
      (item) => String(item.id) === String(fieldCrop.crop_id),
    );
    setEditingCropId(fieldCrop.id);
    setSelectedZoneId(Number(fieldCrop.zone_id));
    setSelectedCropId(fieldCrop.crop_fao_id ?? crop?.fao_id ?? '');
    setSelectedCropName(fieldCrop.crop_name ?? crop?.name ?? '');
    setPlantedAt(fieldCrop.planted_at ?? '');
    setExpectedHarvestAt(fieldCrop.expected_harvest_at ?? '');
    setCropNotes(fieldCrop.notes ?? '');
    setErrorMessage('');
    setShowCropForm(true);
  }

  async function handleAddCrop() {
    if (!selectedCropId || !selectedCropName) {
      setErrorMessage(t('settings.manageCrops.selectZoneAndFaoCrop'));
      return;
    }
    const dateError = validateFieldCropDates(plantedAt, expectedHarvestAt);
    if (dateError) {
      setErrorMessage(t(`settings.manageCrops.errors.${dateError}`));
      return;
    }

    const tempId = `temp-${Date.now()}`;
    try {
      setAddingCrop(true);
      setErrorMessage('');

      const auth = await getAuth();
      if (!auth?.token) throw new Error(t('errors.noSession'));
      const crop = await resolveFaoCrop(
        {
          fao_id: selectedCropId,
          name: selectedCropName,
          scientific_name: null,
        },
        auth.token,
      );

      if (editingCropId !== null) {
        const updatedCrop = await updateFieldCrop(
          editingCropId,
          {
            crop_id: Number(crop.id),
            planted_at: plantedAt || null,
            expected_harvest_at: expectedHarvestAt || null,
            notes: cropNotes || null,
          },
          auth.token,
        );
        setExistingCrops((current) =>
          current.map((item) =>
            String(item.id) === String(editingCropId) ? updatedCrop : item,
          ),
        );
        resetCropForm();
        router.replace({
          pathname: '/crop-detail',
          params: { id: String(fieldId) },
        });
        return;
      }

      const occupiedZoneIds = new Set(
        existingCrops.map((item) => String(item.zone_id)),
      );
      const firstAvailableZone = zones.find(
        (zone) => !zone.is_virtual && !occupiedZoneIds.has(String(zone.id)),
      );
      const selectedZone = zones.find(
        (zone) => zone.id === selectedZoneId && !zone.is_virtual,
      );
      const assignedZoneId = selectedZone?.id ?? firstAvailableZone?.id;

      if (zones.length > 0 && assignedZoneId === undefined) {
        setErrorMessage(t('settings.manageCrops.noFreeZone'));
        return;
      }

      const cropData = {
        ...createFieldCropDraft(fieldId, {
          cropId: String(crop.id),
          plantedAt,
          expectedHarvestAt,
          notes: cropNotes,
        }),
        ...(assignedZoneId !== undefined ? { zone_id: assignedZoneId } : {}),
      };

      // Optimistic update: mostrar el crop immediatament
      setExistingCrops((current) => [
        ...current,
        {
          id: tempId,
          ...cropData,
          crop_name: selectedCropName,
          zone_id: assignedZoneId,
          zone_name: zones.find((zone) => zone.id === assignedZoneId)?.name,
          field_name: current[0]?.field_name ?? '',
        },
      ]);

      // Create crop in backend
      const newCrop = await createFieldCrop(cropData, auth.token);

      // Replace temporary crop with the real backend response
      setExistingCrops((current) =>
        current.map((crop) => (String(crop.id) === tempId ? newCrop : crop)),
      );

      resetCropForm();
      router.replace({
        pathname: '/crop-detail',
        params: { id: String(fieldId) },
      });
    } catch (error) {
      // Rollback: remove the temporary crop
      setExistingCrops((current) =>
        current.filter((crop) => String(crop.id) !== tempId),
      );

      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t(
              editingCropId !== null
                ? 'settings.manageCrops.errors.updateFailed'
                : 'settings.manageCrops.errors.addFailed',
            ),
      );
    } finally {
      setAddingCrop(false);
    }
  }

  async function handleRemoveCrop(cropId: string | number) {
    const previousCrops = existingCrops;

    try {
      setSaving(true);
      setErrorMessage('');

      const auth = await getAuth();
      if (!auth?.token) throw new Error(t('errors.noSession'));

      setExistingCrops((current) =>
        current.filter((crop) => String(crop.id) !== String(cropId)),
      );

      await deleteFieldCrop(cropId, auth.token);
    } catch (error) {
      // Rollback: recuperar els crops anteriors
      setExistingCrops(previousCrops);

      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t('settings.manageCrops.errors.removeFailed'),
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.container}>
          <Pressable
            style={styles.backRow}
            onPress={goBack}
            disabled={saving || addingCrop}
          >
            <Ionicons
              name="chevron-back"
              size={18}
              color={Colors.light.textSecondary}
            />
            <Text style={styles.backText}>
              {t('settings.manageCrops.back')}
            </Text>
          </Pressable>
          <Text style={styles.eyebrow}>
            {t('settings.fieldDetail.eyebrow')}
          </Text>
          <Text style={styles.title}>{t('settings.manageCrops.title')}</Text>
          {errorMessage ? (
            <Text style={styles.errorText}>{errorMessage}</Text>
          ) : null}

          <View style={styles.card}>
            {loading ? (
              <ActivityIndicator color={Colors.light.primary} />
            ) : (
              <View style={styles.cropSection}>
                <Text style={styles.cropSectionHint}>
                  {t('settings.manageCrops.hint')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.fieldExtras.addZone')}
                  style={styles.addCropButton}
                  onPress={addZone}
                  disabled={saving || addingCrop}
                >
                  <Ionicons
                    name="map-outline"
                    size={20}
                    color={Colors.light.primary}
                  />
                  <Text style={styles.addCropText}>
                    {t('settings.fieldExtras.addZone')}
                  </Text>
                </Pressable>
                {existingCrops.map((fieldCrop) => {
                  const crop = availableCrops.find(
                    (item) => String(item.id) === String(fieldCrop.crop_id),
                  );
                  const assignedZone = zones.find(
                    (zone) => String(zone.id) === String(fieldCrop.zone_id),
                  );
                  return (
                    <View key={String(fieldCrop.id)} style={styles.cropRow}>
                      <View style={styles.cropRowDetails}>
                        <Text style={styles.cropName}>
                          {fieldCrop.crop_name ??
                            crop?.name ??
                            t('fieldCrops.crop', { id: fieldCrop.crop_id })}
                        </Text>
                        {fieldCrop.zone_name && !assignedZone?.is_virtual ? (
                          <Text style={styles.cropZoneName}>
                            {t('settings.manageCrops.zone')}:{' '}
                            {fieldCrop.zone_name}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.cropRowActions}>
                        <Pressable
                          onPress={() => editFieldCrop(fieldCrop)}
                          disabled={saving || addingCrop}
                          accessibilityRole="button"
                          accessibilityLabel={t(
                            'settings.manageCrops.editCrop',
                            {
                              crop:
                                crop?.name ?? t('settings.fieldDetail.crops'),
                            },
                          )}
                          hitSlop={8}
                        >
                          <Ionicons
                            name="create-outline"
                            size={20}
                            color={Colors.light.primary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => void handleRemoveCrop(fieldCrop.id)}
                          disabled={saving || addingCrop}
                          accessibilityRole="button"
                          accessibilityLabel={t(
                            'settings.manageCrops.removeCrop',
                            {
                              crop:
                                crop?.name ?? t('settings.fieldDetail.crops'),
                            },
                          )}
                          hitSlop={8}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={20}
                            color="#D9534F"
                          />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}

                <View
                  onLayout={(event) => {
                    cropEditorY.current = event.nativeEvent.layout.y;
                  }}
                >
                  <FieldCropForm
                    styles={styles}
                    availableCrops={availableCrops}
                    existingCrops={existingCrops}
                    loadingCrops={loadingCrops}
                    saving={saving}
                    addingCrop={addingCrop}
                    showCropForm={showCropForm}
                    setShowCropForm={setShowCropForm}
                    editingCropId={editingCropId}
                    selectedCropId={selectedCropId}
                    setSelectedCropId={setSelectedCropId}
                    selectedCropName={selectedCropName}
                    setSelectedCropName={setSelectedCropName}
                    plantedAt={plantedAt}
                    setPlantedAt={setPlantedAt}
                    expectedHarvestAt={expectedHarvestAt}
                    setExpectedHarvestAt={setExpectedHarvestAt}
                    cropNotes={cropNotes}
                    zones={zones}
                    selectedZoneId={selectedZoneId}
                    setSelectedZoneId={setSelectedZoneId}
                    onSearchCrop={(query) => {
                      scheduleFaoSearch(query);
                      if (!query.trim()) void searchCropCatalog('');
                    }}
                    setCropNotes={setCropNotes}
                    hasMoreCrops={hasMoreCrops}
                    onLoadMore={() => void loadNextCropPage()}
                    onAdd={() => void handleAddCrop()}
                    onEditZoneCrop={editFieldCrop}
                    onCancel={resetCropForm}
                    onShowCropForm={() => {
                      setErrorMessage('');
                      setShowCropForm(true);
                    }}
                  />
                </View>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
