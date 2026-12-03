import {
  getMarketProduct,
  getcontentfeed,
  searchMarketProducts,
  getMarketProductsCount,
  searchNews,
  getnews,
  getNewsById,
  getAnuncesCount,
  createMarketProduct,
  updateMarketProduct,
} from '../../../src/services/api_market';

const mockGetAuth = jest.fn().mockResolvedValue(null);
const mockAuthenticatedFetch = jest.fn((input, init) =>
  global.fetch(input, init),
);

jest.mock('@/services/auth', () => ({
  getAuth: (...args: unknown[]) => mockGetAuth(...args),
  authenticatedFetch: (...args: unknown[]) => mockAuthenticatedFetch(...args),
}));

describe('market api', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:8000';
    mockGetAuth.mockResolvedValue(null);
  });

  it('gets a market product by id', async () => {
    const product = {
      id: 1,
      product: 'Tomata',
      tecnical_name: 'Solanum lycopersicum',
      price: 2.5,
      price_per_kg: 2.5,
      left_units: 10,
      image_url: 'https://example.com/tomata.png',
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => product,
    }) as jest.Mock;

    await expect(getMarketProduct('1')).resolves.toEqual(product);

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/1',
      {
        headers: {
          Accept: 'application/json',
        },
      },
    );
  });

  it('sends a normalized language and the active session on market reads', async () => {
    mockGetAuth.mockResolvedValueOnce({ token: 'market-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'tomato' }),
    }) as jest.Mock;

    await expect(getMarketProduct('tomato', 'es-ES')).resolves.toEqual({
      id: 'tomato',
    });
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/tomato?language=es-ES',
      { headers: { Accept: 'application/json' } },
      'market-token',
    );
  });

  it('sends market product creation as authenticated multipart data', async () => {
    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'new-product' }),
    }) as jest.Mock;

    await expect(
      createMarketProduct({
        product: ' Tomata ',
        tecnical_name: ' ',
        price: 2,
        price_per_kg: 1.5,
        left_units: 4,
        is_hidden: false,
        image: null,
      }),
    ).resolves.toEqual({ id: 'new-product' });

    const [, options] = mockAuthenticatedFetch.mock.calls[0];
    expect(options.method).toBe('POST');
    expect((options.body as FormData).get('product')).toBe('Tomata');
    expect((options.body as FormData).get('tecnical_name')).toBeNull();
    expect((options.body as FormData).get('price_per_kg')).toBe('1.5');
    expect(mockAuthenticatedFetch.mock.calls[0][2]).toBe('manager-token');
  });

  it('sends image removal and nullable values in manager updates', async () => {
    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'tomato' }),
    }) as jest.Mock;

    await expect(
      updateMarketProduct('tomato', {
        tecnical_name: null,
        price_per_kg: null,
        remove_image: true,
      }),
    ).resolves.toEqual({ id: 'tomato' });

    const [url, options] = mockAuthenticatedFetch.mock.calls[0];
    const body = options.body as FormData;
    expect(url).toBe('http://localhost:8000/api/v1/conte_mercat/tomato');
    expect(options.method).toBe('PATCH');
    expect(body.get('tecnical_name')).toBe('');
    expect(body.get('price_per_kg')).toBeNull();
    expect(body.get('remove_image')).toBe('true');
  });

  it('searches news and encodes a title with spaces', async () => {
    const news = [{ id: 2, title: 'Nou reg' }];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => news,
    }) as jest.Mock;

    await expect(searchNews('nou reg')).resolves.toEqual(news);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/anunces/search?title=nou%20reg',
      { method: 'GET', headers: { Accept: 'application/json' } },
    );
  });

  it('uses fallback errors when the news search response has no detail', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({}),
    }) as jest.Mock;

    await expect(searchNews('reg')).rejects.toThrow('Error cercant notícies');
  });

  it('gets paginated news and reports failures', async () => {
    const news = [{ id: 2, title: 'Nou reg' }];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => news,
    }) as jest.Mock;

    await expect(getnews(10, 5)).resolves.toEqual(news);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/anunces?offset=10&limit=5',
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ detail: 'Feed unavailable' }),
    }) as jest.Mock;
    await expect(getnews(0, 10)).rejects.toThrow('Feed unavailable');
  });

  it('loads a news item by id and uses a fallback for invalid error detail', async () => {
    const news = { id: 2, title: 'Nou reg' };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => news,
    }) as jest.Mock;

    await expect(getNewsById('news 2')).resolves.toEqual(news);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/anunces/news%202',
      { method: 'GET', headers: { Accept: 'application/json' } },
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ detail: ['invalid'] }),
    }) as jest.Mock;
    await expect(getNewsById('missing')).rejects.toThrow(
      'No s’ha pogut carregar la notícia',
    );
  });

  it('gets the number of news items and handles count errors', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ total: 14 }),
    }) as jest.Mock;

    await expect(getAnuncesCount()).resolves.toBe(14);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/anunces/count',
      { method: 'GET', headers: { Accept: 'application/json' } },
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ total: 0 }),
    }) as jest.Mock;
    await expect(getAnuncesCount()).rejects.toThrow(
      'Error obtenint el nombre total d’anuncis',
    );
  });

  it('encodes the product id', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'product 1' }),
    }) as jest.Mock;

    await getMarketProduct('product 1');

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/product%201',
      expect.any(Object),
    );
  });

  it('throws the api detail when getting a product fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        detail: 'Product not found',
      }),
    }) as jest.Mock;

    await expect(getMarketProduct('999')).rejects.toThrow('Product not found');
  });

  it('uses the default error when product detail is not a string', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        detail: { error: 'Not found' },
      }),
    }) as jest.Mock;

    await expect(getMarketProduct('999')).rejects.toThrow(
      'No s’ha pogut carregar el producte',
    );
  });

  it('searches market products', async () => {
    const products = [
      {
        id: 1,
        product: 'Tomata',
        price: 2.5,
      },
      {
        id: 2,
        product: 'Tomata cherry',
        price: 3.5,
      },
    ];

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => products,
    }) as jest.Mock;

    await expect(searchMarketProducts('tomata')).resolves.toEqual(products);

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/search?product=tomata',
      {
        headers: {
          Accept: 'application/json',
        },
      },
    );
  });

  it('encodes the search product', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    }) as jest.Mock;

    await searchMarketProducts('tomata cherry');

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/search?product=tomata+cherry',
      expect.any(Object),
    );
  });

  it('throws when market product search fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        detail: 'Search failed',
      }),
    }) as jest.Mock;

    await expect(searchMarketProducts('tomata')).rejects.toThrow(
      'Search failed',
    );
  });

  it('gets the market content feed', async () => {
    const products = [
      { id: 1, product: 'Tomata' },
      { id: 2, product: 'Patata' },
    ];

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => products,
    }) as jest.Mock;

    await expect(getcontentfeed(0, 10)).resolves.toEqual(products);

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat?offset=0&limit=10',
      {
        headers: {
          Accept: 'application/json',
        },
      },
    );
  });

  it('throws when getting the market content feed fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        detail: 'Feed error',
      }),
    }) as jest.Mock;

    await expect(getcontentfeed(0, 10)).rejects.toThrow('Feed error');
  });

  it('gets the market products count', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        total: 25,
      }),
    }) as jest.Mock;

    await expect(getMarketProductsCount()).resolves.toBe(25);

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/count',
      {
        headers: {
          Accept: 'application/json',
        },
      },
    );
  });

  it('throws when getting the market products count fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        total: 0,
      }),
    }) as jest.Mock;

    await expect(getMarketProductsCount()).rejects.toThrow(
      'Error obtenint el nombre total de productes',
    );
  });
});
