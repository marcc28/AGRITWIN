import { useCallback, useState } from 'react';

import {
  refreshFieldRecommendations,
  type Recommendation,
} from '@/services/api_recommendations';
import { recommendationsQuery } from '@/services/queries';
import { useCachedQuery } from './use-cached-query';
import { getAuth } from '@/services/auth';
import { queryClient } from '@/services/queryClient';

type RecommendationsState = {
  status: 'loading' | 'success' | 'error';
  data: Recommendation[];
};

/** AI crop recommendations of a field, shown from the cache when available. */
export function useFieldRecommendations(
  fieldId: string | number | null,
  language = 'ca',
  zoneId?: string | number | null,
) {
  const [refreshing, setRefreshing] = useState(false);
  const queryOptions = recommendationsQuery(
    fieldId ?? -1,
    language,
    zoneId ?? undefined,
  );
  const { data, isError, isFetching, refetch } = useCachedQuery({
    ...queryOptions,
    enabled: fieldId != null,
  });

  let state: RecommendationsState;
  if (fieldId == null) {
    state = { status: 'success', data: [] };
  } else if (data) {
    // A failed background refresh keeps the list already on screen.
    state = { status: 'success', data };
  } else if (isError && !isFetching) {
    state = { status: 'error', data: data ?? [] };
  } else {
    state = { status: 'loading', data: data ?? [] };
  }

  const retry = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const refresh = useCallback(async () => {
    if (fieldId == null) return;
    setRefreshing(true);
    try {
      const auth = await getAuth();
      if (!auth?.token) throw new Error('Not authenticated');
      const recommendations = await refreshFieldRecommendations(
        fieldId,
        auth.token,
        language,
        zoneId ?? undefined,
      );
      queryClient.setQueryData(
        recommendationsQuery(
          fieldId,
          language,
          zoneId ?? undefined,
        ).queryKey,
        recommendations,
      );
    } finally {
      setRefreshing(false);
    }
  }, [fieldId, language, zoneId]);

  return {
    ...state,
    retry,
    refresh,
    refreshing,
  };
}
