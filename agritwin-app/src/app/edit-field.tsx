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
import MapCanvas from '../components/field-location/MapCanvas';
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
import { nextFieldSectionName } from '../utils/fieldSections';

/** The form reuses garden data loaded less than this long ago. */
const FORM_DATA_MAX_AGE_MS = 15 * 1000;

export default function EditFieldScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{
    id: string | string[];
    from?: string | string[];
  }>();
  const fieldId = parseId(params.id);
  const [step, setStep] = useState(0);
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
  const [plantingHistory, setPlantingHistory] = useState<
    { crop: string; period: string; section: string | null }[]
  >([]);
  const [sectionOpen, setSectionOpen] = useState(false);
  const [sectionIndex, setSectionIndex] = useState<number | null>(null);
  const [boundaryChanged, setBoundaryChanged] = useState(false);
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [geometryPicker, setGeometryPicker] = useState<
    'view' | 'edit' | 'redraw' | null
  >(null);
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
  function navigateStep(target: number) {
    if (target <= step || validateRequired(step)) {
      setStep(target);
      setErrorMessage('');
    }
  }

  const [existingDevices, setExistingDevices] = useState<FieldDevice[]>([]);

  function goBack() {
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
        if (!auth?.token)
          throw new Error('No s’ha trobat el token d’autenticació');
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
            ? error.message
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
          ? error.message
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
          ? error.message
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
  function removeBoundary() {
    setBoundary(null);
    setExcludedZones([]);
    setSections([]);
    setBoundaryChanged(true);
    setSizeValue('');
  }
  async function applyGeometry(points: MapPoint[], zones: MapPoint[][]) {
    const geometry = fieldGeometry(points, zones);
    setGeometryPicker(null);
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
      if (!found.label?.trim()) throw new Error('Address unavailable');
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
        planting_history: plantingHistory,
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
          ? error.message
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
          title:
            key === 'zones'
              ? t('settings.fieldExtras.zones')
              : t(`settings.fieldForm.steps.${key}.title`),
          hint:
            key === 'zones'
              ? t('settings.fieldExtras.zoneEditorHint')
              : t(`settings.fieldForm.steps.${key}.hint`),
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
                    if (!BORDER_FIELD_TYPES.includes(value) && boundary)
                      removeBoundary();
                  }}
                  onSoilType={setSoilType}
                  disabled={saving || locating}
                >
                  {BORDER_FIELD_TYPES.includes(fieldType) ? (
                    <View style={areaStyles.boundarySection}>
                      <Text style={areaStyles.boundaryTitle}>
                        {t('settings.createField.boundary.section')}
                      </Text>
                      {boundary ? (
                        <>
                          <Pressable
                            accessibilityRole="button"
                            disabled={saving || locating}
                            onPress={() => setGeometryPicker('view')}
                            style={areaStyles.boundaryButton}
                          >
                            <Text style={areaStyles.boundaryTitle}>
                              {t('settings.createField.boundary.view')}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={saving || locating}
                            onPress={() => setGeometryPicker('edit')}
                            style={areaStyles.boundaryButton}
                          >
                            <Text style={areaStyles.boundaryTitle}>
                              {t('settings.createField.boundary.edit')}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            disabled={saving || locating}
                            onPress={() => setGeometryPicker('redraw')}
                          >
                            <Text style={areaStyles.lookupText}>
                              {t('settings.createField.boundary.redraw')}
                            </Text>
                          </Pressable>
                          <Text style={areaStyles.coordsHint}>
                            {t('settings.createField.boundary.replaceHint')}
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            disabled={saving || locating}
                            onPress={removeBoundary}
                          >
                            <Text style={areaStyles.lookupText}>
                              {t('settings.createField.boundary.remove')}
                            </Text>
                          </Pressable>
                        </>
                      ) : (
                        <>
                          <Text style={areaStyles.coordsHint}>
                            {t('settings.createField.boundary.noBoundary')}
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            disabled={saving || locating}
                            onPress={() => setGeometryPicker('redraw')}
                            style={areaStyles.boundaryButton}
                          >
                            <Text style={areaStyles.boundaryTitle}>
                              {t('settings.createField.boundary.draw')}
                            </Text>
                          </Pressable>
                        </>
                      )}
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
                  editable={!saving && !locating && !boundary}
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
              <View style={styles.card}>
                <Text style={styles.label}>
                  {t('settings.fieldExtras.zones')}
                </Text>
                <Text style={areaStyles.coordsHint}>
                  {t('settings.fieldExtras.zoneEditorHint')}
                </Text>
                {boundary ? (
                  <>
                    <View
                      style={{ height: 320, width: '100%', marginVertical: 12 }}
                    >
                      <MapCanvas
                        point={point}
                        onSelect={() => undefined}
                        boundary={boundary}
                        excludedZones={excludedZones}
                        sections={sections.map((section) => section.points)}
                        onBoundaryChange={() => undefined}
                        readOnly
                      />
                    </View>
                    <Text style={areaStyles.coordsHint}>
                      {t('settings.fieldZonePreview.legend')}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      style={areaStyles.boundaryButton}
                      onPress={() => setGeometryPicker('view')}
                      disabled={saving || locating}
                    >
                      <Text style={areaStyles.boundaryTitle}>
                        {t('settings.createField.boundary.view')}
                      </Text>
                    </Pressable>
                    {sections.map((section, index) => (
                      <View key={section.name} style={areaStyles.chipRow}>
                        <Pressable
                          accessibilityRole="button"
                          style={areaStyles.boundaryButton}
                          onPress={() => {
                            setSectionIndex(index);
                            setSectionOpen(true);
                          }}
                          disabled={saving || locating}
                        >
                          <Text style={areaStyles.boundaryTitle}>
                            {t('settings.fieldExtras.editZone', {
                              name: section.name,
                            })}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          style={areaStyles.boundaryButton}
                          onPress={() =>
                            setSections(sections.filter((_, i) => i !== index))
                          }
                          disabled={saving || locating}
                        >
                          <Text style={areaStyles.boundaryTitle}>
                            {t('settings.fieldExtras.deleteZone', {
                              name: section.name,
                            })}
                          </Text>
                        </Pressable>
                      </View>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      style={areaStyles.boundaryButton}
                      onPress={() => {
                        setSectionIndex(null);
                        setSectionOpen(true);
                      }}
                      disabled={saving || locating}
                    >
                      <Text style={areaStyles.boundaryTitle}>
                        {t('settings.fieldExtras.addZone')}
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={areaStyles.coordsHint}>
                      {t('settings.createField.boundary.noBoundary')}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      style={areaStyles.boundaryButton}
                      onPress={() => setGeometryPicker('redraw')}
                      disabled={saving || locating}
                    >
                      <Text style={areaStyles.boundaryTitle}>
                        {t('settings.createField.boundary.draw')}
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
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
      {geometryPicker ? (
        <FieldBoundaryPicker
          initialPoint={point}
          initialBoundary={geometryPicker === 'redraw' ? [] : (boundary ?? [])}
          initialExcludedZones={
            geometryPicker === 'redraw' ? [] : excludedZones
          }
          sections={sections.map((section) => section.points)}
          unit={areaUnit}
          readOnly={geometryPicker === 'view'}
          onCancel={() => setGeometryPicker(null)}
          onConfirm={(points, zones) => {
            void applyGeometry(points, zones);
          }}
        />
      ) : null}
      {sectionOpen ? (
        <FieldBoundaryPicker
          initialPoint={point}
          initialBoundary={
            sectionIndex === null ? [] : sections[sectionIndex].points
          }
          initialExcludedZones={[]}
          sections={sections
            .filter((_, i) => i !== sectionIndex)
            .map((section) => section.points)}
          contextBoundary={boundary ?? []}
          contextExcludedZones={excludedZones}
          sectionMode
          unit={areaUnit}
          onCancel={() => setSectionOpen(false)}
          onConfirm={(points) => {
            setSections(
              sectionIndex === null
                ? [
                    ...sections,
                    {
                      name: nextFieldSectionName(sections, (number) =>
                        t('settings.fieldExtras.zoneName', { number }),
                      ),
                      points,
                    },
                  ]
                : sections.map((section, i) =>
                    i === sectionIndex ? { ...section, points } : section,
                  ),
            );
            setSectionOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
