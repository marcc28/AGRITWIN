import { useCallback } from 'react';

import { type StoredDiagnosis } from '@/services/api_diagnosis';
import { diagnosisHistoryQuery, queryKeys } from '@/services/queries';
import { queryClient } from '@/services/queryClient';
import { useCachedQuery } from './use-cached-query';

type DiagnosisHistoryState = {
  status: 'loading' | 'success' | 'error';
  data: StoredDiagnosis[];
};

/** Diagnoses of the current garden, shown from the cache when available. */
export function useDiagnosisHistory(fieldId: number | null) {
  const { data, isError, isFetching, refetch } = useCachedQuery({
    ...diagnosisHistoryQuery(fieldId ?? -1),
    enabled: fieldId != null,
  });

  let state: DiagnosisHistoryState;
  if (fieldId == null) {
    state = { status: 'success', data: [] };
  } else if (data) {
    state = { status: 'success', data };
  } else if (isError && !isFetching) {
    state = { status: 'error', data: [] };
  } else {
    state = { status: 'loading', data: [] };
  }

  const retry = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const add = useCallback((diagnosis: StoredDiagnosis) => {
    queryClient.setQueryData<StoredDiagnosis[]>(
      queryKeys.diagnoses(diagnosis.field_id),
      (current) => [diagnosis, ...(current ?? [])],
    );
  }, []);

  return { ...state, retry, add };
}
