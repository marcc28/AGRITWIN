import * as ImagePicker from 'expo-image-picker';
import { authenticatedFetch, getAuth } from './auth';
import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL is not defined');
}

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type News = {
  id: string | number;
  title: string;
  subtile: string;
  agent: string;
  content: string;
  image_url?: string | null;
};

export type CountResponse = {
  total: number;
};

export type MarketProduct = {
  id: string | number;
  product: string;
  tecnical_name: string | null;
  price: number;
  price_per_kg: number | null;
  left_units: number;
  is_hidden?: boolean;
  created_at?: string;
  image_urls: string[];
};

type CreateMarketProductData = {
  product: string;
  tecnical_name: string | null;
  price: number;
  price_per_kg: number | null;
  left_units: number;
  is_hidden: boolean;
  images?: ImagePickerAsset[];
};

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const marketLanguageQuery = (language: string) => {
  const normalizedLanguage = language || 'ca';

  return normalizedLanguage.toLowerCase().split('-')[0] === 'ca'
    ? ''
    : `language=${encodeURIComponent(normalizedLanguage)}`;
};

/**
 * Envia el token si hi ha una sessió activa.
 * Sense sessió, la petició continua sent pública.
 */
async function publicAuthenticatedFetch(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  const auth = await getAuth();

  return authenticatedFetch(
    url,
    {
      ...options,
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
    },
    auth?.token ?? undefined,
  );
}

/**
 * Llegeix la resposta JSON i gestiona els errors de l'API.
 */
async function readApiResponse<T>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      typeof data?.detail === 'string' ? data.detail : fallbackMessage,
    );
  }

  return data as T;
}
async function appendImageToFormData(
  formData: FormData,
  fieldName: string,
  image: ImagePickerAsset,
): Promise<void> {
  const imageName =
    image.fileName || `product-${Date.now()}.jpg`;

  const imageType = image.mimeType || 'image/jpeg';

  if (Platform.OS === 'web') {
    const imageResponse = await fetch(image.uri);

    if (!imageResponse.ok) {
      throw new Error('No s’ha pogut llegir la imatge seleccionada.');
    }

    const imageBlob = await imageResponse.blob();

    formData.append(fieldName, imageBlob, imageName);
  } else {
    formData.append(
      fieldName,
      {
        uri: image.uri,
        name: imageName,
        type: imageType,
      } as any,
    );
  }
}

// --------------------------------------------------
// SEARCH NEWS
// --------------------------------------------------

export async function searchNews(title: string): Promise<News[]> {
  const response = await fetch(
    `${API_URL}/api/v1/anunces/search?title=${encodeURIComponent(title)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  return readApiResponse<News[]>(response, 'Error cercant notícies');
}

// --------------------------------------------------
// MARKET PRODUCT BY ID
// --------------------------------------------------

export async function getMarketProduct(
  id: string,
  language = 'ca',
): Promise<MarketProduct> {
  const params = new URLSearchParams();

  const languageQuery = marketLanguageQuery(language);

  if (languageQuery) {
    params.set('language', language);
  }

  const query = params.toString();

  const response = await publicAuthenticatedFetch(
    `${API_URL}/api/v1/conte_mercat/${encodeURIComponent(id)}${query ? `?${query}` : ''}`,
  );

  return readApiResponse<MarketProduct>(
    response,
    'No s’ha pogut carregar el producte',
  );
}

// --------------------------------------------------
// GET NEWS
// --------------------------------------------------

export async function getnews(offset: number, limit: number): Promise<News[]> {
  const response = await fetch(
    `${API_URL}/api/v1/anunces?offset=${offset}&limit=${limit}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  return readApiResponse<News[]>(response, 'Error obtenint les notícies');
}

// --------------------------------------------------
// GET MARKET FEED
// --------------------------------------------------

export async function getcontentfeed(
  offset: number,
  limit: number,
  language = 'ca',
): Promise<MarketProduct[]> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });

  const languageQuery = marketLanguageQuery(language);

  if (languageQuery) {
    params.set('language', language);
  }

  const response = await publicAuthenticatedFetch(
    `${API_URL}/api/v1/conte_mercat?${params.toString()}`,
  );

  return readApiResponse<MarketProduct[]>(
    response,
    'Error obtenint els productes del mercat',
  );
}

// --------------------------------------------------
// NEWS BY ID
// --------------------------------------------------

export async function getNewsById(id: string): Promise<News> {
  const response = await fetch(
    `${API_URL}/api/v1/anunces/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  return readApiResponse<News>(response, 'No s’ha pogut carregar la notícia');
}

// --------------------------------------------------
// SEARCH MARKET PRODUCTS
// --------------------------------------------------

export async function searchMarketProducts(
  product: string,
  language = 'ca',
): Promise<MarketProduct[]> {
  const params = new URLSearchParams({
    product,
  });

  const languageQuery = marketLanguageQuery(language);

  if (languageQuery) {
    params.set('language', language);
  }

  const response = await publicAuthenticatedFetch(
    `${API_URL}/api/v1/conte_mercat/search?${params.toString()}`,
  );

  return readApiResponse<MarketProduct[]>(response, 'Error cercant productes');
}

// --------------------------------------------------
// COUNT NEWS
// --------------------------------------------------

export async function getAnuncesCount(): Promise<number> {
  const response = await fetch(`${API_URL}/api/v1/anunces/count`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  const data = await readApiResponse<CountResponse>(
    response,
    'Error obtenint el nombre total d’anuncis',
  );

  return data.total;
}

// --------------------------------------------------
// COUNT MARKET PRODUCTS
// --------------------------------------------------

export async function getMarketProductsCount(): Promise<number> {
  const response = await publicAuthenticatedFetch(
    `${API_URL}/api/v1/conte_mercat/count`,
  );

  const data = await readApiResponse<CountResponse>(
    response,
    'Error obtenint el nombre total de productes',
  );

  return data.total;
}

// --------------------------------------------------
// CREATE MARKET PRODUCT
// --------------------------------------------------

export const createMarketProduct = async (
  data: CreateMarketProductData,
): Promise<MarketProduct> => {
  const formData = new FormData();

  formData.append('product', data.product.trim());
  formData.append('price', String(data.price));
  formData.append('left_units', String(data.left_units));
  formData.append('is_hidden', String(data.is_hidden));

  if (data.tecnical_name?.trim()) {
    formData.append('tecnical_name', data.tecnical_name.trim());
  }

  if (data.price_per_kg !== null) {
    formData.append('price_per_kg', String(data.price_per_kg));
  }

  // Adjuntar totes les imatges amb el camp "images"
  for (const image of data.images ?? []) {
    await appendImageToFormData(formData, 'images', image);
  }

  const auth = await getAuth();

  if (!auth?.token) {
    throw new Error(
      'No hi ha cap sessió activa. Torna a iniciar sessió.',
    );
  }

  const response = await authenticatedFetch(
    `${API_URL}/api/v1/conte_mercat`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        // No afegir Content-Type manualment.
        // Fetch ha de generar el boundary del multipart.
      },
      body: formData,
    },
    auth.token,
  );

  return readApiResponse<MarketProduct>(
    response,
    'No s’ha pogut crear el producte',
  );
};

export type ManagerStatus = {
  can_manage_products: boolean;
};

async function managerRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!API_URL) {
    throw new Error('No està configurada EXPO_PUBLIC_API_URL.');
  }

  const auth = await getAuth();

  if (!auth?.token) {
    throw new Error('Has d’iniciar sessió.');
  }

  const response = await authenticatedFetch(
    `${API_URL}/api/v1/conte_mercat${path}`,
    {
      ...options,
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
    },
    auth.token,
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((item: { msg?: string }) => item.msg).join(', ')
          : 'S’ha produït un error en comunicar-se amb el servidor.';

    if (response.status === 401) {
      throw new Error('La sessió ha caducat. Torna a iniciar sessió.');
    }

    if (response.status === 403) {
      throw new Error('No tens permisos per gestionar productes.');
    }

    throw new Error(detail);
  }

  return data as T;
}

export async function getProductManagerStatus(): Promise<ManagerStatus> {
  return managerRequest<ManagerStatus>('/manager/status');
}

export async function getMyMarketProducts(): Promise<MarketProduct[]> {
  return managerRequest<MarketProduct[]>('/mine');
}

export type UpdateMarketProductData = {
  product?: string;
  tecnical_name?: string | null;
  price?: number;
  price_per_kg?: number | null;
  left_units?: number;
  is_hidden?: boolean;
  // Imatges noves que s'afegiran a les existents
  images?: ImagePickerAsset[];
  // Eliminar totes les imatges
  remove_images?: boolean;
};
export async function updateMarketProduct(
  id: string | number,
  changes: UpdateMarketProductData,
): Promise<MarketProduct> {
  const formData = new FormData();

  if (changes.product !== undefined) {
    formData.append('product', changes.product);
  }

  if (changes.tecnical_name !== undefined) {
    formData.append('tecnical_name', changes.tecnical_name ?? '');
  }

  if (changes.price !== undefined) {
    formData.append('price', String(changes.price));
  }

  if (
    changes.price_per_kg !== undefined &&
    changes.price_per_kg !== null
  ) {
    formData.append('price_per_kg', String(changes.price_per_kg));
  }

  if (changes.left_units !== undefined) {
    formData.append('left_units', String(changes.left_units));
  }

  if (changes.is_hidden !== undefined) {
    formData.append('is_hidden', String(changes.is_hidden));
  }

  if (changes.remove_images) {
    if (changes.images?.length) {
      throw new Error(
        'No pots afegir imatges i eliminar-les totes alhora.',
      );
    }

    formData.append('remove_images', 'true');
  }

  // Afegir totes les imatges noves
  for (const image of changes.images ?? []) {
    await appendImageToFormData(formData, 'images', image);
  }

  return managerRequest<MarketProduct>(
    `/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: formData,
    },
  );
}

export async function deleteMarketProductImage(
  productId: string | number,
  imageUrl: string,
): Promise<MarketProduct> {
  const params = new URLSearchParams({
    image_url: imageUrl,
  });

  return managerRequest<MarketProduct>(
    `/${encodeURIComponent(productId)}/images?${params.toString()}`,
    {
      method: 'DELETE',
    },
  );
}