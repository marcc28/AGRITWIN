import { useTranslation } from 'react-i18next';

import { FieldCropsCard } from './FieldCropsCard';
import { useCachedQuery } from '../hooks/use-cached-query';
import { fieldCropsQuery, fieldZonesQuery } from '../services/queries';
import type { FieldZone } from '../services/api_fieldCrops';

interface FieldCropsSectionProps {
  fieldId: number;
  fieldName?: string;
  responsive?: boolean;
  onDeleteZone?: (zone: FieldZone) => void;
  errorFallback?: string;
}

export function FieldCropsSection({
  fieldId,
  fieldName = '',
  onDeleteZone,
  errorFallback,
}: FieldCropsSectionProps) {
  const { t } = useTranslation();
  const enabled = Number.isFinite(fieldId);
  const cropsResult = useCachedQuery({
    ...fieldCropsQuery(fieldId),
    enabled,
  });
  const zonesResult = useCachedQuery({
    ...fieldZonesQuery(fieldId),
    enabled,
  });

  const cropsState = cropsResult.data
    ? { status: 'success' as const, data: cropsResult.data }
    : cropsResult.isError
      ? {
          status: 'error' as const,
          data: [],
          error:
            cropsResult.error instanceof Error
              ? t(cropsResult.error.message)
              : (errorFallback ?? t('fieldCrops.loadError')),
        }
      : { status: 'loading' as const, data: [] };

  const zonesState = zonesResult.data
    ? {
        status: 'success' as const,
        data: zonesResult.data.filter((zone) => !zone.is_virtual),
      }
    : zonesResult.isError
      ? {
          status: 'error' as const,
          data: [],
          error:
            zonesResult.error instanceof Error
              ? t(zonesResult.error.message)
              : (errorFallback ?? t('fieldCrops.loadError')),
        }
      : { status: 'loading' as const, data: [] };

  return (
    <FieldCropsCard
      state={cropsState}
      zonesState={zonesState}
      fieldName={fieldName}
      onRetry={() => {
        void cropsResult.refetch();
        void zonesResult.refetch();
      }}
      onAdd={() => undefined}
      showAddAction={false}
      showEditAction={false}
      onDeleteZone={onDeleteZone}
    />
  );
}
