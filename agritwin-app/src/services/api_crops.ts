import { requestLanguage } from './appLanguage';
import { authenticatedFetch } from './auth';
import { invalidateCropCatalog } from './cacheInvalidation';
import { CACHE_MAX_AGE_MS, queryClient } from './queryClient';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL is not defined');
}

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type Crop = {
  id: string | number;
  name: string;
  scientific_name: string;
  category: string;
  fao_id?: string | null;
};

export type FaoCropSuggestion = {
  fao_id: string;
  name: string;
  scientific_name: string | null;
};

/** A translated catalogue answer stays on the phone until the cache expires. */
function rememberCrops<T>(
  key: readonly unknown[],
  load: () => Promise<T>,
): Promise<T> {
  return queryClient.fetchQuery({
    queryKey: key,
    staleTime: CACHE_MAX_AGE_MS,
    queryFn: load,
  });
}

export async function suggestFaoCrops(
  query: string,
  token: string,
  language = requestLanguage(),
): Promise<FaoCropSuggestion[]> {
  const normalized = query.trim();
  if (normalized.length < 2) return [];
  return listFaoCrops(token, language, 0, 20, normalized);
}

export async function listFaoCrops(
  token: string,
  language = requestLanguage(),
  offset = 0,
  limit = 20,
  query = '',
): Promise<FaoCropSuggestion[]> {
  return rememberCrops(
    ['crops', 'suggest', language, query, offset, limit],
    async () => {
      const response = await authenticatedFetch(
        `${API_URL}/api/v1/crops/suggest?q=${encodeURIComponent(query)}&offset=${offset}&limit=${limit}`,
        {
          headers: {
            ...getHeaders(token),
            'Accept-Language': language,
          },
        },
      );
      const data = await response.json();
      if (response.status === 404) return [];
      if (!response.ok) throw new Error(data.detail || 'errors.api.faoSuggest');
      return Array.isArray(data) ? (data as FaoCropSuggestion[]) : [];
    },
  );
}

export async function resolveFaoCrop(
  crop: FaoCropSuggestion,
  token: string,
): Promise<Crop> {
  const response = await authenticatedFetch(`${API_URL}/api/v1/crops`, {
    method: 'POST',
    headers: getHeaders(token, true),
    body: JSON.stringify({ fao_id: crop.fao_id, name: crop.name }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || 'errors.api.faoSave');
  return data as Crop;
}

export type CropCreate = {
  fao_id: string;
  name: string;
};

export type CropUpdate = {
  name?: string;
  scientific_name?: string;
  category?: string;
};

export type CountResponse = {
  total: number;
};

// --------------------------------------------------
// HELPER: AUTH HEADERS
// --------------------------------------------------

function getHeaders(token: string, contentType = false, language = false) {
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    ...(language ? { 'Accept-Language': requestLanguage() } : {}),
    ...(contentType ? { 'Content-Type': 'application/json' } : {}),
  };
}

// --------------------------------------------------
// GET CROPS (PAGINATION)
// --------------------------------------------------

export async function getCrops(
  offset: number,
  limit: number,
  token: string,
  name?: string,
): Promise<Crop[]> {
  const language = requestLanguage();
  const trimmed = name?.trim() ?? '';
  return rememberCrops(
    ['crops', 'catalog', 'list', language, offset, limit, trimmed],
    async () => {
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(limit),
      });

      if (trimmed) {
        params.append('name', trimmed);
      }

      const response = await authenticatedFetch(
        `${API_URL}/api/v1/crops?${params.toString()}`,
        {
          method: 'GET',
          headers: getHeaders(token, false, true),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'errors.api.loadCrops',
        );
      }
      return data as Crop[];
    },
  );
}

// --------------------------------------------------
// GET CROP BY ID
// --------------------------------------------------

export async function getCropById(
  id: string | number,
  token: string,
): Promise<Crop> {
  return rememberCrops(
    ['crops', 'catalog', 'one', requestLanguage(), String(id)],
    async () => {
      const response = await authenticatedFetch(
        `${API_URL}/api/v1/crops/${encodeURIComponent(id)}`,
        {
          method: 'GET',
          headers: getHeaders(token, false, true),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === 'string' ? data.detail : 'errors.api.loadCrop',
        );
      }

      return data as Crop;
    },
  );
}

// --------------------------------------------------
// SEARCH CROPS
// --------------------------------------------------

export async function searchCrops(
  name: string,
  token: string,
): Promise<Crop[]> {
  return rememberCrops(
    ['crops', 'search', requestLanguage(), name],
    async () => {
      const response = await authenticatedFetch(
        `${API_URL}/api/v1/crops/search?name=${encodeURIComponent(name)}`,
        {
          method: 'GET',
          headers: getHeaders(token, false, true),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'errors.api.searchCrops',
        );
      }

      return data as Crop[];
    },
  );
}

// --------------------------------------------------
// COUNT CROPS
// --------------------------------------------------

export async function getCropsCount(token: string): Promise<number> {
  const response = await authenticatedFetch(`${API_URL}/api/v1/crops/count`, {
    method: 'GET',
    headers: getHeaders(token),
  });

  const data: CountResponse = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof (data as any).detail === 'string'
        ? (data as any).detail
        : 'errors.api.cropCount',
    );
  }

  return data.total;
}

// --------------------------------------------------
// CREATE CROP
// --------------------------------------------------

export async function createCrop(
  crop: CropCreate,
  token: string,
): Promise<Crop> {
  const response = await authenticatedFetch(`${API_URL}/api/v1/crops`, {
    method: 'POST',
    headers: getHeaders(token, true),
    body: JSON.stringify(crop),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string' ? data.detail : 'errors.api.createCrop',
    );
  }

  invalidateCropCatalog();
  return data as Crop;
}

// --------------------------------------------------
// UPDATE CROP
// --------------------------------------------------

export async function updateCrop(
  id: string | number,
  crop: CropUpdate,
  token: string,
): Promise<Crop> {
  const response = await authenticatedFetch(
    `${API_URL}/api/v1/crops/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: getHeaders(token, true),
      body: JSON.stringify(crop),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string' ? data.detail : 'errors.api.updateCrop',
    );
  }

  invalidateCropCatalog();
  return data as Crop;
}

// --------------------------------------------------
// DELETE CROP
// --------------------------------------------------

export async function deleteCrop(
  id: string | number,
  token: string,
): Promise<void> {
  const response = await authenticatedFetch(
    `${API_URL}/api/v1/crops/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: getHeaders(token),
    },
  );

  if (!response.ok) {
    const data = await response.json().catch(() => null);

    throw new Error(
      typeof data?.detail === 'string' ? data.detail : 'errors.api.deleteCrop',
    );
  }

  invalidateCropCatalog();
}
