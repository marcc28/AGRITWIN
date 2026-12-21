import { useCallback, useEffect, useRef, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Text,
  View,
  Pressable,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { defaultPhotoIndex } from '../constants/gardenPhotos';
import {
  deleteDevice,
  isAuthError,
  updateField,
  reverseGeocodeLocation,
  type FieldDevice,
} from '../services/api';
import { FieldDevicesSection } from '../components/FieldDevicesSection';
import { clearAuth, getAuth } from '../services/auth';
import { getCurrentField, setCurrentField } from '../services/currentField';
import { getFieldPhotoIndex, setFieldPhotoIndex } from '../services/fieldPhoto';
import { styles } from '../styles/edit-field.styles';
import { Colors } from '../constants/theme';
import { parseId } from '../utils/parseId';
import { FieldFormError } from '../components/FieldFormError';
import {
  fieldFormErrors,
  firstFieldError,
  FIELD_FORM_STEPS,
  type FieldFormKey,
} from '../utils/fieldFormValidation';
import { FieldFormSteps } from '../components/FieldFormSteps';
import { FieldOptionChips } from '../components/FieldOptionChips';
import { GardenPhotoPicker } from '../components/GardenPhotoPicker';
import { OptionChip } from '../components/OptionChip';
import { FieldBoundaryPicker } from '../components/FieldBoundaryPicker';
import { FieldZonesStep } from '../components/FieldZonesStep';
import {
  FieldPlantingEditor,
  type EditablePlanting,
} from '../components/FieldPlantingEditor';
import type { MapPoint } from '../components/field-location/types';
import {
  AREA_UNITS,
  BORDER_FIELD_TYPES,
  parseArea,
  displayArea,
  fieldGeometry,
  type AreaUnit,
} from '../utils/fieldGeometry';
import { styles as areaStyles } from '../styles/create-field.styles';
import { fieldDetailQuery } from '../services/queries';
import { useCachedQuery } from '../hooks/use-cached-query';

/** The form reuses garden data loaded less than this long ago. */
const FORM_DATA_MAX_AGE_MS = 15 * 1000;
const REQUIRES_BOUNDARY = ['open_field', 'greenhouse', 'orchard'];

export default function EditFieldScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    id: string | string[];
    from?: string | string[];
    step?: string | string[];
  }>();
  const fieldId = parseId(params.id);
  const initialStep = Array.isArray(params.step) ? params.step[0] : params.step;
  const [step, setStep] = useState(initialStep === 'zones' ? 3 : 0);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [fieldType, setFieldType] = useState<string>('');
  const [soilType, setSoilType] = useState<string>('');
  const [sizeValue, setSizeValue] = useState('');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('m2');
  const [boundary, setBoundary] = useState<MapPoint[] | null>(null);
  const [excludedZones, setExcludedZones] = useState<MapPoint[][]>([]);
  const [sections, setSections] = useState<
    { name: string; points: MapPoint[] }[]
  >([]);
  const [plantingHistory, setPlantingHistory] = useState<EditablePlanting[]>(
    [],
  );
  const [plantingChanged, setPlantingChanged] = useState(false);
  const [boundaryChanged, setBoundaryChanged] = useState(false);
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [boundaryOpen, setBoundaryOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(defaultPhotoIndex(fieldId));
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [validationThrough, setValidationThrough] = useState(-1);
  const areaM2 = useMemo(() => {
    try {
      return boundary
        ? fieldGeometry(boundary, excludedZones).areaM2
        : parseArea(sizeValue, areaUnit);
    } catch {
      return Number.NaN;
    }
  }, [boundary, excludedZones, sizeValue, areaUnit]);
  const requiredErrors = fieldFormErrors({
    name,
    location,
    point: point,
    fieldType,
    areaM2,
  });
  function visibleError(key: FieldFormKey) {
    return FIELD_FORM_STEPS[key] <= validationThrough
      ? requiredErrors[key]
      : undefined;
  }
  function validateRequired(through: number) {
    setValidationThrough((current) => Math.max(current, Math.min(through, 2)));
    const failed = firstFieldError(requiredErrors, through);
    if (failed) {
      setStep(FIELD_FORM_STEPS[failed]);
      setErrorMessage('');
      return false;
    }
    return true;
  }
  function boundaryMissing() {
    return REQUIRES_BOUNDARY.includes(fieldType) && !boundary;
  }
  function navigateStep(target: number) {
    if (target > step) {
      if (!validateRequired(step)) return;
      if (step <= 2 && target > 2 && boundaryMissing()) {
        setStep(2);
        setBoundaryOpen(true);
        setErrorMessage(t('settings.createField.boundary.required'));
        return;
      }
    }
    setStep(target);
    setErrorMessage('');
  }

  const [existingDevices, setExistingDevices] = useState<FieldDevice[]>([]);

  function goBack() {
    if (params.from === 'edit-crops') {
      router.replace({
        pathname: '/editar_crops',
        params: { id: String(fieldId) },
      });
      return;
    }
    if (params.from === 'field-selection') {
      router.replace('/field-selection');
      return;
    }
    router.replace({
      pathname: '/field-detail',
      params: { id: String(fieldId) },
    });
  }
  const validFieldId = Number.isFinite(fieldId);
  const initializedFieldId = useRef<number | null>(null);
  const activeFieldId = useRef(fieldId);
  activeFieldId.current = fieldId;
  const mounted = useRef(true);
  const fieldRequest = useCachedQuery({
    ...fieldDetailQuery(fieldId),
    staleTime: FORM_DATA_MAX_AGE_MS,
    enabled: validFieldId,
  });
  const loadError =
    fieldRequest.error &&
    (!fieldRequest.data || isAuthError(fieldRequest.error))
      ? fieldRequest.error
      : null;
  const { refetch: refetchField } = fieldRequest;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!validFieldId) {
      setErrorMessage(t('settings.errors.invalidId'));
      setLoading(false);
      return;
    }
    const field = fieldRequest.data;
    if (!field || initializedFieldId.current === fieldId) return;
    initializedFieldId.current = fieldId;
    setLoading(true);
    // Hydrate the editable draft once. Background cache refreshes must never
    // overwrite a name, boundary, unit or address the user is editing.
    setName(field.name);
    setLocation(field.location ?? '');
    setFieldType(field.field_type ?? '');
    setSoilType(field.soil_type ?? '');
    setSizeValue(field.size_m2 != null ? String(field.size_m2) : '');
    setBoundary(field.boundary ?? null);
    setExcludedZones(field.excluded_zones ?? []);
    setSections(field.sections ?? []);
    setPlantingHistory(field.planting_history ?? []);
    setPlantingChanged(false);
    setPhotoData(field.photo_data ?? null);
    setPhotoChanged(false);
    setAreaUnit('m2');
    setBoundaryChanged(false);
    setPoint(
      field.lat != null && field.lon != null
        ? { lat: field.lat, lon: field.lon }
        : null,
    );

    async function loadLocalPreferences() {
      try {
        const photo = await getFieldPhotoIndex(fieldId);
        const auth = await getAuth();
        if (!mounted.current || activeFieldId.current !== fieldId) return;
        if (!auth?.token) throw new Error(t('errors.noSession'));
        setPhotoIndex(photo);
        setLoading(false);
      } catch (error) {
        if (!mounted.current || activeFieldId.current !== fieldId) return;
        if (isAuthError(error)) {
          await clearAuth();
          router.replace('/auth/login');
          return;
        }
        setErrorMessage(
          error instanceof Error
            ? t(error.message)
            : t('settings.errors.loadGarden'),
        );
        setLoading(false);
      }
    }
    void loadLocalPreferences();
  }, [fieldId, validFieldId, fieldRequest.data, t]);

  useEffect(() => {
    if (fieldRequest.data) setExistingDevices(fieldRequest.data.devices);
  }, [fieldRequest.data]);

  useEffect(() => {
    const error = loadError;
    if (error) {
      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t('settings.errors.loadGarden'),
      );
      setLoading(false);
      if (isAuthError(error)) {
        async function returnToLogin() {
          await clearAuth();
          router.replace('/auth/login');
        }
        void returnToLogin();
      }
      return;
    }
  }, [loadError, t]);

  // Coming back from "Add device" the list shows the new boards. The first
  // time the screen opens, the load above already has them.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return undefined;
      }
      if (!Number.isFinite(fieldId)) {
        return undefined;
      }
      // Revalidate on return from device setup; the query observer updates
      // devices without reinitializing the editable form draft.
      void refetchField();
      return undefined;
    }, [fieldId, refetchField]),
  );

  function handleAddDevice() {
    router.push({
      pathname: '/add-device',
      params: { id: String(fieldId), from: 'edit-field' },
    });
  }

  async function handleRemoveDevice(deviceId: string) {
    try {
      await deleteDevice(fieldId, deviceId);
      setExistingDevices((current) =>
        current.filter((device) => device.id !== deviceId),
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t('settings.createField.errors.deviceSaveFailed'),
      );
    }
  }

  function changeAreaUnit(unit: AreaUnit) {
    const m2 = boundary
      ? fieldGeometry(boundary, excludedZones).areaM2
      : parseArea(sizeValue, areaUnit);
    if (m2 !== null && Number.isFinite(m2)) setSizeValue(displayArea(m2, unit));
    setAreaUnit(unit);
  }
  async function applyGeometry(points: MapPoint[], zones: MapPoint[][]) {
    const geometry = fieldGeometry(points, zones);
    setBoundaryOpen(false);
    setBoundary(points);
    setExcludedZones(zones);
    setBoundaryChanged(true);
    setSizeValue(displayArea(geometry.areaM2, areaUnit));
    setPoint(geometry.center);
    await resolveAddress(geometry.center);
  }

  async function resolveAddress(selectedPoint: MapPoint) {
    setLocating(true);
    setLocation('');
    setErrorMessage('');
    try {
      const found = await reverseGeocodeLocation(
        selectedPoint.lat,
        selectedPoint.lon,
      );
      if (!found.label?.trim()) {
        throw new Error(t('settings.createField.errors.addressUnavailable'));
      }
      setLocation(found.label.slice(0, 255));
    } catch (error) {
      if (isAuthError(error)) {
        await clearAuth();
        router.replace('/auth/login');
        return;
      }
      setErrorMessage(t('settings.createField.errors.addressUnavailable'));
    } finally {
      setLocating(false);
    }
  }

  async function handleAccept() {
    if (locating) return;
    if (!validateRequired(2)) return;
    if (boundaryMissing()) {
      setStep(2);
      setBoundaryOpen(true);
      setErrorMessage(t('settings.createField.boundary.required'));
      return;
    }
    if (
      plantingChanged &&
      plantingHistory.some((record) => record.needsFao && !record.fao_id)
    ) {
      setStep(3);
      setErrorMessage(t('settings.fieldPlanting.pickFromList'));
      return;
    }
    if (plantingChanged) {
      const current = new Set<string>();
      for (const record of plantingHistory) {
        if (record.period !== 'current') continue;
        const targets = record.section
          ? [record.section]
          : sections.length
            ? sections.map((section) => section.name)
            : [''];
        if (targets.some((target) => current.has(target))) {
          setStep(3);
          setErrorMessage(t('settings.fieldPlanting.zoneAlreadyHasCrop'));
          return;
        }
        targets.forEach((target) => current.add(target));
      }
    }
    const trimmedName = name.trim();
    const parsedSize = areaM2;

    try {
      setSaving(true);
      setErrorMessage('');
      await updateField(fieldId, {
        name: trimmedName,
        location: location.trim() || null,
        lat: point?.lat ?? null,
        lon: point?.lon ?? null,
        field_type: fieldType || null,
        soil_type: soilType || null,
        size_m2: parsedSize,
        sections,
        ...(plantingChanged
          ? {
              planting_history: plantingHistory.map(
                ({ crop, fao_id, period, section }) => ({
                  crop,
                  fao_id,
                  period,
                  section,
                }),
              ),
            }
          : {}),
        ...(photoChanged ? { photo_data: photoData } : {}),
        ...(boundary
          ? { boundary, excluded_zones: excludedZones }
          : boundaryChanged
            ? { boundary: null, excluded_zones: [] }
            : {}),
      });
      const current = await getCurrentField();
      if (current?.id === fieldId) {
        await setCurrentField({ id: fieldId, name: trimmedName });
      }
      goBack();
    } catch (error) {
      const message =
        error instanceof Error
          ? t(error.message)
          : t('settings.errors.saveGarden');
      setErrorMessage(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.screen}>
      <FieldFormSteps
        steps={[
          'details',
          'location',
          'characteristics',
          'zones',
          'devices',
        ].map((key) => ({
          title: t(`settings.fieldForm.steps.${key}.title`),
          hint: t(`settings.fieldForm.steps.${key}.hint`),
        }))}
        currentStep={step}
        onStepChange={navigateStep}
        disabled={saving || loading || locating}
        header={
          <>
            <Pressable
              style={styles.backRow}
              onPress={goBack}
              disabled={saving}
            >
              <Ionicons
                name="chevron-back"
                size={18}
                color={Colors.light.textSecondary}
              />
              <Text style={styles.backText}>
                {t('settings.fieldDetail.dataBack')}
              </Text>
            </Pressable>

            <Text style={styles.eyebrow}>
              {t('settings.fieldDetail.eyebrow')}
            </Text>
            <Text style={styles.title}>{t('settings.editGarden')}</Text>
          </>
        }
        error={errorMessage}
        finalAction={
          <Pressable
            accessibilityRole="button"
            style={[
              styles.button,
              styles.acceptButton,
              { flex: 0, minHeight: 50 },
            ]}
            onPress={() => void handleAccept()}
            disabled={saving || loading || locating}
          >
            <Text style={styles.acceptText}>
              {saving ? t('settings.saving') : t('settings.accept')}
            </Text>
          </Pressable>
        }
      >
        {loading ? (
          <Text style={styles.label}>{t('settings.loading')}</Text>
        ) : (
          <>
            {step === 0 ? (
              <View style={styles.card}>
                <Text style={styles.label}>{t('settings.photo')}</Text>
                <GardenPhotoPicker
                  photoData={photoData}
                  onChange={(data) => {
                    setPhotoData(data);
                    setPhotoChanged(true);
                  }}
                  onError={setErrorMessage}
                  disabled={saving}
                  photoStyle={styles.photo}
                />

                <Text style={styles.label}>{t('settings.name')}</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  accessibilityLabel={t('settings.name')}
                  accessibilityHint={
                    visibleError('name') ? t(visibleError('name')!) : undefined
                  }
                  onChangeText={setName}
                  editable={!saving}
                />
                <FieldFormError error={visibleError('name')} />
              </View>
            ) : null}
            {step === 1 ? (
              <View style={styles.card}>
                <Text style={styles.label}>{t('settings.location')}</Text>
                <TextInput
                  style={styles.input}
                  value={location}
                  accessibilityLabel={t('settings.location')}
                  accessibilityHint={
                    visibleError('location')
                      ? t(visibleError('location')!)
                      : undefined
                  }
                  onChangeText={(value) => {
                    setLocation(value);
                    if (!boundary) setPoint(null);
                  }}
                  editable={!saving && !locating}
                />
                <FieldFormError error={visibleError('location')} />

                {point ? (
                  <Text style={areaStyles.coords}>
                    {t('settings.createField.coords', {
                      lat: point.lat.toFixed(6),
                      lon: point.lon.toFixed(6),
                    })}
                  </Text>
                ) : null}

                {locating ? (
                  <Text
                    style={areaStyles.lookupText}
                    accessibilityLiveRegion="polite"
                  >
                    {t('settings.createField.lookingUp')}
                  </Text>
                ) : point && !location.trim() ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={() => void resolveAddress(point)}
                  >
                    <Text style={areaStyles.lookupText}>
                      {t('settings.createField.retryAddress')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {step === 2 ? (
              <View style={styles.card}>
                <FieldOptionChips
                  fieldType={fieldType}
                  typeHelp={
                    <FieldFormError error={visibleError('fieldType')} />
                  }
                  soilType={soilType}
                  onFieldType={(value) => {
                    setFieldType(value);
                    if (!BORDER_FIELD_TYPES.includes(value)) {
                      setBoundary(null);
                      setExcludedZones([]);
                      setSections([]);
                      setBoundaryChanged(true);
                      return;
                    }
                    if (REQUIRES_BOUNDARY.includes(value) && !boundary) {
                      setBoundaryOpen(true);
                    } else if (!REQUIRES_BOUNDARY.includes(value)) {
                      setBoundaryOpen(false);
                    }
                  }}
                  onSoilType={setSoilType}
                  disabled={saving || locating}
                >
                  {BORDER_FIELD_TYPES.includes(fieldType) ? (
                    <View style={areaStyles.boundarySection}>
                      <Text style={areaStyles.boundaryTitle}>
                        {t('settings.createField.boundary.section')}
                      </Text>
                      <Text style={areaStyles.coordsHint}>
                        {t(
                          `settings.createField.boundary.${
                            REQUIRES_BOUNDARY.includes(fieldType)
                              ? 'required'
                              : 'optional'
                          }`,
                        )}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        style={areaStyles.boundaryButton}
                        disabled={saving || locating}
                        onPress={() => setBoundaryOpen(true)}
                      >
                        <Ionicons
                          name="map-outline"
                          size={20}
                          color={Colors.light.primaryDark}
                        />
                        <Text style={areaStyles.boundaryTitle}>
                          {t(
                            `settings.createField.boundary.${boundary ? 'edit' : 'draw'}`,
                          )}
                        </Text>
                      </Pressable>
                      {boundary ? (
                        <Text style={areaStyles.coords}>
                          {t('settings.createField.boundary.corners', {
                            count: boundary.length,
                          })}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </FieldOptionChips>
                <Text style={styles.label}>
                  {t(
                    `settings.createField.${excludedZones.length ? 'netAreaLabel' : 'areaLabel'}`,
                  )}
                </Text>
                <TextInput
                  style={styles.input}
                  value={sizeValue}
                  onChangeText={setSizeValue}
                  keyboardType="decimal-pad"
                  accessibilityLabel={t(
                    `settings.createField.${excludedZones.length ? 'netAreaLabel' : 'areaLabel'}`,
                  )}
                  editable={
                    !saving &&
                    !locating &&
                    !boundary &&
                    !REQUIRES_BOUNDARY.includes(fieldType)
                  }
                />
                <FieldFormError error={visibleError('area')} />
                <Text style={areaStyles.coordsHint}>
                  {t(
                    `settings.createField.${boundary ? 'automaticArea' : 'areaUnitLabel'}`,
                  )}
                </Text>
                <View style={areaStyles.chipRow}>
                  {(Object.keys(AREA_UNITS) as AreaUnit[]).map((unit) => (
                    <OptionChip
                      key={unit}
                      label={t(`settings.createField.areaUnits.${unit}`)}
                      selected={areaUnit === unit}
                      onPress={() => changeAreaUnit(unit)}
                      disabled={saving || locating}
                      style={areaStyles.chip}
                      selectedStyle={areaStyles.chipSelected}
                      textStyle={areaStyles.chipText}
                      selectedTextStyle={areaStyles.chipTextSelected}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            {step === 3 ? (
              <>
                <FieldZonesStep
                  boundary={boundary}
                  excludedZones={excludedZones}
                  sections={sections}
                  point={point}
                  unit={areaUnit}
                  disabled={saving || locating}
                  onChange={setSections}
                />
                <View style={styles.card}>
                  <FieldPlantingEditor
                    records={plantingHistory}
                    sectionNames={sections.map((section) => section.name)}
                    disabled={saving || locating}
                    onChange={(records) => {
                      setPlantingHistory(records);
                      setPlantingChanged(true);
                    }}
                  />
                </View>
              </>
            ) : null}
            {step === 4 ? (
              <View style={styles.card}>
                <FieldDevicesSection
                  devices={existingDevices}
                  addLabel={t('addDevice.button')}
                  disabled={saving}
                  onAdd={handleAddDevice}
                  onRemove={(deviceId) => {
                    void handleRemoveDevice(deviceId);
                  }}
                />

                <Pressable
                  accessibilityRole="button"
                  onPress={goBack}
                  disabled={saving}
                  style={styles.cropCancel}
                >
                  <Text style={styles.cancelText}>{t('settings.cancel')}</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </FieldFormSteps>
      {boundaryOpen ? (
        <FieldBoundaryPicker
          initialPoint={point}
          initialBoundary={boundary ?? []}
          initialExcludedZones={excludedZones}
          sections={sections.map((section) => section.points)}
          unit={areaUnit}
          onCancel={() => setBoundaryOpen(false)}
          onConfirm={(points, zones) => {
            void applyGeometry(points, zones);
          }}
        />
      ) : null}
    </View>
  );
}
