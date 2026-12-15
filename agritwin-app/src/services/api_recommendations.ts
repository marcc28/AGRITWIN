import { authenticatedFetch } from './auth';

// services/api_recommendations.ts

const API_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL is not defined');
}

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type Recommendation = {
  id: string;
  field_id: number;
  zone_id?: number | null;
  category: string;
  title: string;
  description: string;
  severity: 'info' | 'low' | 'medium' | 'high' | string;
  based_on?: {
    data?: string[];
    reason?: string;
    recommended_crop?: string;
  } | null;
  model: string;
  generated_at: string;
  expires_at: string;
};

// --------------------------------------------------
// GET RECOMMENDATIONS BY FIELD
// --------------------------------------------------

export async function getFieldRecommendations(
  fieldId: string | number,
  token: string,
  language?: string,
  zoneId?: string | number,
): Promise<Recommendation[]> {
  const query = new URLSearchParams();
  if (language) query.set('language', language);
  const queryParams = query.toString();
  const queryString = queryParams ? `?${queryParams}` : '';
  const endpoint =
    zoneId == null
      ? `${API_URL}/api/v1/fields/${encodeURIComponent(fieldId)}/recommendations`
      : `${API_URL}/api/v1/field/${encodeURIComponent(fieldId)}/zona/${encodeURIComponent(zoneId)}`;
  const response = await authenticatedFetch(`${endpoint}${queryString}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'Error obtenint les recomanacions del camp',
    );
  }

  if (!Array.isArray(data)) {
    throw new Error('La resposta de les recomanacions no és vàlida');
  }

  // Ens assegurem que només es mostrin les recomanacions
  // corresponents al camp seleccionat.
  return (data as Recommendation[]).filter(
    (recommendation) =>
      String(recommendation.field_id) === String(fieldId) &&
      (zoneId == null || String(recommendation.zone_id) === String(zoneId)),
  );
}

/** Force a fresh set of recommendations for a field or one of its zones. */
export async function refreshFieldRecommendations(
  fieldId: string | number,
  token: string,
  language?: string,
  zoneId?: string | number,
): Promise<Recommendation[]> {
  const query = new URLSearchParams();
  if (language) query.set('language', language);
  const queryParams = query.toString();
  const queryString = queryParams ? `?${queryParams}` : '';
  const endpoint =
    zoneId == null
      ? `${API_URL}/api/v1/field/${encodeURIComponent(fieldId)}/recomanacions/refresh`
      : `${API_URL}/api/v1/field/${encodeURIComponent(fieldId)}/zona/${encodeURIComponent(zoneId)}/recomanacions/refresh`;
  const response = await authenticatedFetch(
    `${endpoint}${queryString}`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'No s’han pogut actualitzar les recomanacions',
    );
  }
  if (!Array.isArray(data)) {
    throw new Error('La resposta de les recomanacions no és vàlida');
  }

  return (data as Recommendation[]).filter(
    (recommendation) =>
      String(recommendation.field_id) === String(fieldId) &&
      (zoneId == null || String(recommendation.zone_id) === String(zoneId)),
  );
}
