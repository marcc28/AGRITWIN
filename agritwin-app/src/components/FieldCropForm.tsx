import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ImageStyle,
  Pressable,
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
  onLoadMore,
  onAdd,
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
  const availableOptions = availableCrops.filter((crop) => crop.fao_id);
  const selectableZones = zones.filter((zone) => !zone.is_virtual);
  const occupiedZones = new Set(existingCrops.map((crop) => crop.zone_id));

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
                const occupiedLabel = occupyingCrop?.crop_name
                  ? t('settings.manageCrops.zoneOccupied', {
                      crop: occupyingCrop.crop_name,
                    })
                  : t('settings.manageCrops.zoneInUse');
                const isOccupied = occupiedZones.has(zone.id);
                const disabled = saving || addingCrop;
                return (
                  <Pressable
                    key={zone.id}
                    accessibilityRole={
                      isOccupied && !isEditing ? 'button' : 'radio'
                    }
                    accessibilityLabel={`${zone.name}, ${
                      isOccupied && !isEditing
                        ? t('settings.manageCrops.changeCropInZone', {
                            crop: occupyingCrop?.crop_name ?? occupiedLabel,
                          })
                        : selected
                          ? t('settings.manageCrops.zoneSelected')
                          : t('settings.manageCrops.zoneAvailable')
                    }`}
                    accessibilityState={{
                      ...(isOccupied && !isEditing
                        ? {}
                        : { checked: selected }),
                      disabled,
                    }}
                    disabled={disabled}
                    style={[
                      styles.zoneOption,
                      selected && styles.zoneOptionSelected,
                      disabled && styles.zoneOptionDisabled,
                    ]}
                    onPress={() => {
                      if (isOccupied && !isEditing && occupyingCrop) {
                        onEditZoneCrop?.(occupyingCrop);
                        return;
                      }
                      setSelectedZoneId?.(selected ? null : zone.id);
                    }}
                  >
                    <View style={styles.zoneOptionIcon}>
                      <Ionicons
                        name={
                          zone.is_virtual
                            ? 'grid-outline'
                            : 'location-outline'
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
                      <Text style={styles.zoneOptionMeta}>
                        {isOccupied && !isEditing
                          ? t('settings.manageCrops.changeCropInZone', {
                              crop: occupyingCrop?.crop_name ?? occupiedLabel,
                            })
                          : selected
                            ? t('settings.manageCrops.zoneSelected')
                            : t('settings.manageCrops.zoneAvailable')}
                      </Text>
                    </View>
                    <Ionicons
                      name={
                        isOccupied && !isEditing
                          ? 'swap-horizontal-outline'
                          : selected
                            ? 'checkmark-circle'
                            : 'ellipse-outline'
                      }
                      size={21}
                      color={
                        isOccupied && !isEditing
                          ? Colors.light.primary
                          : selected
                            ? Colors.light.primary
                            : Colors.light.border
                      }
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
        onChangeText={(value) => {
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
      {cropSearch.trim().length >= 2 && (
        <FlatList
          testID="crop-selector-list"
          style={styles.cropListContainer}
          key={cropPageKey}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          data={availableOptions}
          keyExtractor={(crop) => String(crop.id)}
          onEndReached={() => {
            if (!cropSearch.trim()) onLoadMore();
          }}
          onEndReachedThreshold={0.35}
          renderItem={({ item: crop }) => (
            <Pressable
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
          )}
          ListEmptyComponent={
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
          }
          ListFooterComponent={
            loadingCrops && availableCrops.length > 0 ? (
              <ActivityIndicator
                style={styles.cropListLoader}
                color={Colors.light.primary}
              />
            ) : null
          }
        />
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
