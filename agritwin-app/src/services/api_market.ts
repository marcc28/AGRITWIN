const API_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL is not defined');
}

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

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || 'Error cercant notícies');
  }

  return data;
}

// --------------------------------------------------
// SEARCH MARKET PRODUCTS
// --------------------------------------------------

export type MarketProduct = {
  id: string | number;
  product: string;
  tecnical_name: string;
  price: number;
  price_per_kg: number;
  left_units: number;
  image_url?: string | null;
};

const marketLanguageQuery = (language: string) => {
  const normalizedLanguage = language || 'ca';
  return normalizedLanguage.toLowerCase().split('-')[0] === 'ca'
    ? ''
    : `language=${encodeURIComponent(normalizedLanguage)}`;
};

export async function getMarketProduct(
  id: string,
  language = 'ca',
): Promise<MarketProduct> {
  const languageQuery = marketLanguageQuery(language);
  const response = await fetch(
    `${API_URL}/api/v1/conte_mercat/${encodeURIComponent(id)}${languageQuery ? `?${languageQuery}` : ''}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'No s’ha pogut carregar el producte',
    );
  }

  return data as MarketProduct;
}

export async function getnews(offset: number, limit: number): Promise<News[]> {
  const response = await fetch(
    `${API_URL}/api/v1/anunces?offset=${offset}&limit=${limit}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || 'Error obtenint les notícies');
  }

  return data;
}

export async function getcontentfeed(
  offset: number,
  limit: number,
  language = 'ca',
) {
  const languageQuery = marketLanguageQuery(language);
  const response = await fetch(
    `${API_URL}/api/v1/conte_mercat?offset=${offset}&limit=${limit}${languageQuery ? `&${languageQuery}` : ''}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || 'Error obtenint els anuncis');
  }

  return data;
}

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

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'No s’ha pogut carregar la notícia.',
    );
  }

  return data as News;
}

export async function searchMarketProducts(product: string, language = 'ca') {
  const languageQuery = marketLanguageQuery(language);
  const response = await fetch(
    `${API_URL}/api/v1/conte_mercat/search?product=${encodeURIComponent(product)}${languageQuery ? `&${languageQuery}` : ''}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || 'Error cercant productes');
  }

  return data;
}

// --------------------------------------------------
// COUNT NEWS / ANUNCIS
// --------------------------------------------------
export async function getAnuncesCount(): Promise<number> {
  const response = await fetch(`${API_URL}/api/v1/anunces/count`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  const data: CountResponse = await response.json();

  if (!response.ok) {
    throw new Error('Error obtenint el nombre total d’anuncis');
  }

  return data.total;
}

// --------------------------------------------------
// COUNT MARKET PRODUCTS
// --------------------------------------------------
export async function getMarketProductsCount(): Promise<number> {
  const response = await fetch(`${API_URL}/api/v1/conte_mercat/count`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  const data: CountResponse = await response.json();

  if (!response.ok) {
    throw new Error('Error obtenint el nombre total de productes');
  }

  return data.total;
}


export type CreateMarketProductPayload = {
  product: string;
  tecnical_name?: string | null;
  price: number;
  price_per_kg?: number | null;
  left_units: number;
  is_hidden: boolean;
  image?: {
    uri: string;
    name: string;
    type: string;
  } | null;
};

export async function createMarketProduct(
  payload: CreateMarketProductPayload,
) {
  const formData = new FormData();

  formData.append('product', payload.product);
  formData.append('price', String(payload.price));
  formData.append('left_units', String(payload.left_units));
  formData.append('is_hidden', String(payload.is_hidden));

  if (payload.tecnical_name) {
    formData.append('tecnical_name', payload.tecnical_name);
  }

  if (payload.price_per_kg !== null &&
      payload.price_per_kg !== undefined) {
    formData.append('price_per_kg', String(payload.price_per_kg));
  }

  if (payload.image) {
    formData.append('image', {
      uri: payload.image.uri,
      name: payload.image.name,
      type: payload.image.type,
    } as unknown as Blob);
  }

  const response = await fetch(`${API_URL}/api/v1/conte_mercat`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      // No afegir Content-Type manualment:
      // fetch ha de generar el boundary de multipart/form-data.
    },
    body: formData,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'No s’ha pogut crear el producte',
    );
  }

  return data;
}
