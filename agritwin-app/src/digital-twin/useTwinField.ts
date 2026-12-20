import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getField } from '@/services/api';
import { getCropById, type Crop } from '@/services/api_crops';
import { getFieldCrops, getFieldZones } from '@/services/api_fieldCrops';
import { requestLanguage } from '@/services/appLanguage';
import { getAuth } from '@/services/auth';

import { buildTwinField, type TwinField } from './twinGeometry';

export type TwinFieldState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; field: TwinField | null; fieldType: string | null };

/** Garden, zones and current or planned crops, ready to draw. */
export function useTwinField(fieldId: number | null) {
  useTranslation();
  const [state, setState] = useState<TwinFieldState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (fieldId === null) return;
    let active = true;
    setState({ status: 'loading' });
    (async () => {
      const auth = await getAuth();
      if (!auth?.token) throw new Error('Not authenticated');
      const token = auth.token;
      const [detail, zones, fieldCrops] = await Promise.all([
        getField(fieldId),
        getFieldZones(fieldId, token),
        getFieldCrops(0, 100, token, { field_id: fieldId }),
      ]);
      const current = fieldCrops.filter(
        (entry) => entry.status === 'planted' || entry.status === 'planned',
      );
      const cropIds = [
        ...new Set(current.map((entry) => String(entry.crop_id))),
      ];
      const crops = await Promise.all(
        cropIds.map((id) => getCropById(id, token).catch(() => null)),
      );
      const cropsReady = crops.filter((crop): crop is Crop => crop !== null);
      return {
        field: buildTwinField(detail, zones, current, cropsReady),
        fieldType: detail.field_type ?? null,
      };
    })()
      .then((ready) => {
        if (active) setState({ status: 'ready', ...ready });
      })
      .catch((cause: unknown) => {
        if (active)
          setState({
            status: 'error',
            message: cause instanceof Error ? cause.message : String(cause),
          });
      });
    return () => {
      active = false;
    };
  }, [fieldId, attempt, requestLanguage()]);

  return { state, retry };
}
