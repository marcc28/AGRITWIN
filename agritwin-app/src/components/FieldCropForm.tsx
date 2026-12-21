import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  ActivityIndicator,
  ImageStyle,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { DateField } from '@/components/DateField';
import type { Crop } from '@/services/api_crops';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';
import { Colors } from '@/constants/theme';

type FormStyles = {
  cropForm: StyleProp<ViewStyle>;
  label: StyleProp<TextStyle>;
  cropPicker: StyleProp<ViewStyle>;
  cropPickerText: StyleProp<TextStyle>;
  cropPickerPlaceholder: StyleProp<TextStyle>;
  cropListContainer: StyleProp<ViewStyle>;
  cropListLoader: StyleProp<ViewStyle>;
  cropEmpty: StyleProp<TextStyle>;
  cropOption: StyleProp<ViewStyle>;
  cropOptionText: StyleProp<TextStyle>;
  zoneOption: StyleProp<ViewStyle>;
  zoneOptionSelected: StyleProp<ViewStyle>;
  zoneOptionDisabled: StyleProp<ViewStyle>;
  zoneOptionIcon: StyleProp<ViewStyle>;
  zoneOptionContent: StyleProp<ViewStyle>;
  zoneOptionName: StyleProp<TextStyle>;
  zoneOptionMeta: StyleProp<TextStyle>;
  zoneSelectionHint: StyleProp<TextStyle>;
  zoneEmpty: StyleProp<TextStyle>;
  dateFieldsRow: StyleProp<ViewStyle>;
  dateField: StyleProp<ViewStyle>;
  input: StyleProp<TextStyle>;
  cropNotesInput: StyleProp<TextStyle>;
  button: StyleProp<ViewStyle>;
  acceptButton: StyleProp<ViewStyle>;
  cropSubmit: StyleProp<ViewStyle>;
  acceptText: StyleProp<TextStyle>;
  cropCancel: StyleProp<ViewStyle>;
  cropCancelText: StyleProp<TextStyle>;
  addCropButton: StyleProp<ViewStyle>;
  addCropText: StyleProp<TextStyle>;
  cropSearchContainer: StyleProp<ViewStyle>;
  cropSearchIcon: StyleProp<ImageStyle>;
  cropSearchInput: StyleProp<TextStyle>;
};

type Props = {
  styles: FormStyles;
  availableCrops: Crop[];
  existingCrops: FieldCrop[];
  loadingCrops: boolean;
  saving: boolean;
  addingCrop: boolean;
  showCropForm: boolean;
  setShowCropForm: Dispatch<SetStateAction<boolean>>;
  editingCropId?: string | number | null;
  selectedCropId: string;
  setSelectedCropId: Dispatch<SetStateAction<string>>;
  selectedCropName: string;
  setSelectedCropName: Dispatch<SetStateAction<string>>;
  plantedAt: string;
  setPlantedAt: Dispatch<SetStateAction<string>>;
  expectedHarvestAt: string;
  setExpectedHarvestAt: Dispatch<SetStateAction<string>>;
  cropNotes: string;
  setCropNotes: Dispatch<SetStateAction<string>>;
  onLoadMore: () => void;
  hasMoreCrops?: boolean;
  onAdd: () => void;
  onEditZoneCrop?: (crop: FieldCrop) => void;
  onShowCropForm: () => void;
  onCancel?: () => void;
  cropPageKey?: number;
  zones?: FieldZone[];
  selectedZoneId?: number | null;
  setSelectedZoneId?: (id: number | null) => void;
  onSearchCrop?: (query: string) => void;
};

function getZoneStatusTranslation(
  canEditOccupiedCrop: boolean,
  selected: boolean,
  occupyingCrop: FieldCrop | undefined,
  occupiedLabel: string,
) {
  if (canEditOccupiedCrop) {
    return {
      key: 'settings.manageCrops.changeCropInZone',
      options: { crop: occupyingCrop?.crop_name ?? occupiedLabel },
    };
  }
  if (selected) return { key: 'settings.manageCrops.zoneSelected' };
  return { key: 'settings.manageCrops.zoneAvailable' };
}

function getZoneIconState(canEditOccupiedCrop: boolean, selected: boolean) {
  if (canEditOccupiedCrop) {
    return {
      name: 'swap-horizontal-outline' as const,
      color: Colors.light.primary,
    };
  }
  if (selected) {
    return { name: 'checkmark-circle' as const, color: Colors.light.primary };
  }
  return { name: 'ellipse-outline' as const, color: Colors.light.border };
}

export function FieldCropForm({
  styles,
  availableCrops,
  existingCrops,
  loadingCrops,
  saving,
  addingCrop,
  showCropForm,
  setShowCropForm,
  editingCropId = null,
  selectedCropId,
  setSelectedCropId,
  selectedCropName,
  setSelectedCropName,
  plantedAt,
  setPlantedAt,
  expectedHarvestAt,
  setExpectedHarvestAt,
  cropNotes,
  setCropNotes,
  onAdd,
  onLoadMore,
  hasMoreCrops = false,
  onEditZoneCrop,
  onShowCropForm,
  onCancel,
  cropPageKey,
  zones = [],
  selectedZoneId = null,
  setSelectedZoneId,
  onSearchCrop,
}: Props) {
  const { t } = useTranslation();
  const isEditing = editingCropId !== null;
  const [cropSearch, setCropSearch] = useState('');
  const [showCropOptions, setShowCropOptions] = useState(true);
  const availableOptions = availableCrops.filter((crop) => crop.fao_id);
  const selectableZones = zones.filter((zone) => !zone.is_virtual);
  const occupiedZones = new Set(existingCrops.map((crop) => crop.zone_id));

  function selectZone(
    zoneId: number,
    selected: boolean,
    cropToEdit?: FieldCrop,
  ) {
    if (cropToEdit) {
      onEditZoneCrop?.(cropToEdit);
      return;
    }
    setSelectedZoneId?.(selected ? null : zoneId);
  }

  if (!showCropForm) {
    return (
      <Pressable
        style={styles.addCropButton}
        onPress={onShowCropForm}
        disabled={saving || addingCrop}
      >
        <Ionicons
          name="add-circle-outline"
          size={20}
          color={Colors.light.primary}
        />
        <Text style={styles.addCropText}>
          {t('settings.manageCrops.addCrop')}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.cropForm}>
      {selectableZones.length > 0 && (
        <>
          <Text style={styles.label}>{t('settings.manageCrops.zone')}</Text>
          {!isEditing ? (
            <Text style={styles.zoneSelectionHint}>
              {t('settings.manageCrops.zoneSelectionHint')}
            </Text>
          ) : null}
          <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
            {selectableZones
              .filter((zone) => !isEditing || zone.id === selectedZoneId)
              .map((zone) => {
                const selected = selectedZoneId === zone.id;
                const occupyingCrop = existingCrops.find(
                  (crop) => String(crop.zone_id) === String(zone.id),
                );
                const isOccupied = occupiedZones.has(zone.id);
                const canEditOccupiedCrop = isOccupied && !isEditing;
                const occupiedLabel = occupyingCrop?.crop_name
                  ? t('settings.manageCrops.zoneOccupied', {
                      crop: occupyingCrop.crop_name,
                    })
                  : t('settings.manageCrops.zoneInUse');
                const status = getZoneStatusTranslation(
                  canEditOccupiedCrop,
                  selected,
                  occupyingCrop,
                  occupiedLabel,
                );
                const statusLabel = t(status.key, status.options);
                const iconState = getZoneIconState(
                  canEditOccupiedCrop,
                  selected,
                );
                const disabled = saving || addingCrop;
                return (
                  <Pressable
                    key={zone.id}
                    accessibilityRole={canEditOccupiedCrop ? 'button' : 'radio'}
                    accessibilityLabel={`${zone.name}, ${statusLabel}`}
                    accessibilityState={{
                      ...(!canEditOccupiedCrop ? { checked: selected } : {}),
                      disabled,
                    }}
                    disabled={disabled}
                    style={[
                      styles.zoneOption,
                      selected && styles.zoneOptionSelected,
                      disabled && styles.zoneOptionDisabled,
                    ]}
                    onPress={() =>
                      selectZone(
                        zone.id,
                        selected,
                        canEditOccupiedCrop ? occupyingCrop : undefined,
                      )
                    }
                  >
                    <View style={styles.zoneOptionIcon}>
                      <Ionicons
                        name={
                          zone.is_virtual ? 'grid-outline' : 'location-outline'
                        }
                        size={18}
                        color={
                          selected
                            ? Colors.light.primaryDark
                            : Colors.light.textSecondary
                        }
                      />
                    </View>
                    <View style={styles.zoneOptionContent}>
                      <Text style={styles.zoneOptionName}>{zone.name}</Text>
                      <Text style={styles.zoneOptionMeta}>{statusLabel}</Text>
                    </View>
                    <Ionicons
                      name={iconState.name}
                      size={21}
                      color={iconState.color}
                    />
                  </Pressable>
                );
              })}
          </View>
        </>
      )}
      <Text style={styles.label}>{t('settings.manageCrops.cropType')}</Text>
      <TextInput
        style={styles.input}
        placeholder={t('settings.manageCrops.searchFao')}
        accessibilityLabel={t('settings.manageCrops.searchFao')}
        value={cropSearch}
        onFocus={() => setShowCropOptions(true)}
        onChangeText={(value) => {
          setShowCropOptions(true);
          setCropSearch(value);
          onSearchCrop?.(value);
        }}
        autoCorrect={false}
        editable={!addingCrop && !saving}
      />
      {selectedCropName ? (
        <Text style={styles.cropPickerText}>
          {t('settings.manageCrops.selectCrop')}: {selectedCropName}
        </Text>
      ) : null}
      {showCropOptions &&
        (cropSearch.trim().length === 0 || cropSearch.trim().length >= 2) && (
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 260 }}
            testID="crop-selector-list"
            key={cropPageKey}
            contentContainerStyle={styles.cropListContainer}
          >
            {availableOptions.map((crop) => (
              <Pressable
                key={String(crop.id)}
                style={[
                  styles.cropOption,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 10,
                  },
                  selectedCropId === String(crop.fao_id) && {
                    backgroundColor: Colors.light.successBackground,
                    borderLeftWidth: 3,
                    borderLeftColor: Colors.light.primary,
                    borderRadius: 8,
                  },
                ]}
                onPress={() => {
                  setSelectedCropId(String(crop.fao_id));
                  setSelectedCropName(crop.name);
                  setCropSearch('');
                  setShowCropOptions(false);
                  onSearchCrop?.('');
                }}
                disabled={addingCrop || saving}
                accessibilityRole="button"
                accessibilityState={{
                  selected: selectedCropId === String(crop.fao_id),
                }}
              >
                <Text
                  style={[
                    styles.cropOptionText,
                    selectedCropId === String(crop.fao_id) && {
                      color: Colors.light.primaryDark,
                      fontWeight: '700',
                    },
                  ]}
                >
                  {crop.name}
                </Text>
                {selectedCropId === String(crop.fao_id) && (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={Colors.light.primary}
                  />
                )}
              </Pressable>
            ))}
            {availableOptions.length === 0 ? (
              loadingCrops ? (
                <ActivityIndicator
                  style={styles.cropListLoader}
                  color={Colors.light.primary}
                />
              ) : (
                <Text style={styles.cropEmpty}>
                  {t('settings.manageCrops.noCropSearchResults')}
                </Text>
              )
            ) : null}
            {loadingCrops && availableCrops.length > 0 ? (
              <ActivityIndicator
                style={styles.cropListLoader}
                color={Colors.light.primary}
              />
            ) : null}
          </ScrollView>
        )}

      <View style={styles.dateFieldsRow}>
        <View style={styles.dateField}>
          <Text style={styles.label}>
            {t('settings.manageCrops.plantedAt')}
          </Text>
          <DateField
            value={plantedAt}
            onChange={setPlantedAt}
            placeholder={t('settings.manageCrops.selectDate')}
            maximumDate={expectedHarvestAt || undefined}
            disabled={addingCrop || saving}
          />
        </View>
        <View style={styles.dateField}>
          <Text style={styles.label}>
            {t('settings.manageCrops.expectedHarvestAt')}
          </Text>
          <DateField
            value={expectedHarvestAt}
            onChange={setExpectedHarvestAt}
            placeholder={t('settings.manageCrops.selectDate')}
            minimumDate={plantedAt || undefined}
            disabled={addingCrop || saving}
          />
        </View>
      </View>

      <Text style={styles.label}>{t('settings.manageCrops.notes')}</Text>
      <TextInput
        style={[styles.input, styles.cropNotesInput]}
        value={cropNotes}
        onChangeText={setCropNotes}
        placeholder={t('settings.manageCrops.notesPlaceholder')}
        multiline
        editable={!addingCrop && !saving}
      />

      <Pressable
        style={[styles.button, styles.acceptButton, styles.cropSubmit]}
        onPress={onAdd}
        disabled={!selectedCropId || addingCrop || saving}
      >
        <Text style={styles.acceptText}>
          {addingCrop
            ? t(
                isEditing
                  ? 'settings.manageCrops.updating'
                  : 'settings.manageCrops.adding',
              )
            : t(
                isEditing
                  ? 'settings.manageCrops.updateCrop'
                  : 'settings.manageCrops.saveCrop',
              )}
        </Text>
      </Pressable>
      <Pressable
        style={styles.cropCancel}
        onPress={onCancel ?? (() => setShowCropForm(false))}
        disabled={addingCrop || saving}
      >
        <Text style={styles.cropCancelText}>{t('settings.cancel')}</Text>
      </Pressable>
    </View>
  );
}
