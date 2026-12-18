import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { FieldCropsSection } from '../components/FieldCropsSection';
import ConfirmDialog from '../components/ConfirmDialog';
import { useCachedQuery } from '../hooks/use-cached-query';
import { fieldDetailQuery } from '../services/queries';
import { getCropDetailStyles } from '../styles/crop-detail.styles';
import { Colors } from '../constants/theme';
import { parseId } from '../utils/parseId';
import { getAuth } from '../services/auth';
import { deleteFieldZone, type FieldZone } from '../services/api_fieldCrops';
import { showAlert } from '../utils/alert';

export default function CropDetailScreen() {
  const { t } = useTranslation();
  const [zoneToDelete, setZoneToDelete] = useState<FieldZone | null>(null);
  const [deletingZone, setDeletingZone] = useState(false);
  const { width, height } = useWindowDimensions();
  const styles = getCropDetailStyles(width, height);
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const fieldId = parseId(params.id);
  const validId = Number.isFinite(fieldId);

  const fieldResult = useCachedQuery({
    ...fieldDetailQuery(fieldId),
    enabled: validId,
  });

  const field = fieldResult.data;
  const errorMessage = !validId
    ? t('settings.errors.invalidId')
    : !field && fieldResult.isError
      ? fieldResult.error instanceof Error
        ? t(fieldResult.error.message)
        : t('settings.errors.loadGarden')
      : '';

  function goBack() {
    router.replace('/app/crops');
  }

  function editCrops() {
    router.push({
      pathname: '/editar_crops',
      params: { id: String(fieldId) },
    });
  }

  async function confirmDeleteZone() {
    const zone = zoneToDelete;
    if (!zone || deletingZone) return;
    setZoneToDelete(null);
    setDeletingZone(true);
    try {
      const auth = await getAuth();
      if (!auth?.token)
        throw new Error(t('settings.fieldExtras.deleteZoneFailed'));
      await deleteFieldZone(fieldId, zone.id, auth.token);
    } catch (error) {
      showAlert(
        t('settings.fieldExtras.deleteZoneErrorTitle'),
        error instanceof Error
          ? t(error.message)
          : t('settings.fieldExtras.deleteZoneFailed'),
      );
    } finally {
      setDeletingZone(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.container}>
          <Pressable style={styles.backRow} onPress={goBack}>
            <Ionicons
              name="chevron-back"
              size={18}
              color={Colors.light.textSecondary}
            />
            <Text style={styles.backText}>
              {t('settings.manageCrops.back')}
            </Text>
          </Pressable>

          <Text style={styles.eyebrow}>{t('settings.manageCrops.title')}</Text>
          <Text style={styles.title}>
            {field?.name ?? t('settings.fieldDetail.crops')}
          </Text>

          {errorMessage ? (
            <Text style={styles.errorText}>{errorMessage}</Text>
          ) : null}

          {validId && !field && !fieldResult.isError ? (
            <Text style={styles.emptyText}>{t('settings.loading')}</Text>
          ) : null}

          {field ? (
            <>
              <FieldCropsSection
                fieldId={fieldId}
                fieldName={field.name}
                onDeleteZone={setZoneToDelete}
              />
              <Pressable
                style={styles.editButton}
                onPress={editCrops}
                accessibilityRole="button"
                accessibilityLabel={t('settings.manageCrops.editCrops')}
              >
                <Text style={styles.editText}>
                  {t('settings.manageCrops.editCrops')}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={zoneToDelete !== null}
        title={t('settings.fieldExtras.deleteZoneConfirmTitle')}
        message={t('settings.fieldExtras.deleteZoneConfirmMessage', {
          name: zoneToDelete?.name ?? '',
        })}
        confirmText={t('settings.fieldExtras.confirmDeleteZone')}
        cancelText={t('settings.cancel')}
        onConfirm={() => void confirmDeleteZone()}
        onCancel={() => setZoneToDelete(null)}
      />
    </View>
  );
}
