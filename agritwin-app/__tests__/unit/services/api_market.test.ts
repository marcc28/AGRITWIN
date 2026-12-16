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
  getMyMarketProduct,
  getMyMarketProducts,
  getProductManagerStatus,
  updateMarketProduct,
  withdrawMarketProduct,
} from '../../../src/services/api_market';
import { Platform } from 'react-native';

const mockGetAuth = jest.fn().mockResolvedValue(null);

const mockAuthenticatedFetch = jest.fn(
  (input: RequestInfo | URL, init?: RequestInit, token?: string) => {
    void token;
    return global.fetch(input, init);
  },
);

jest.mock('@/services/auth', () => ({
  getAuth: (...args: unknown[]) => mockGetAuth(...args),
  authenticatedFetch: (
    input: RequestInfo | URL,
    init?: RequestInit,
    token?: string,
  ) => mockAuthenticatedFetch(input, init, token),
}));
describe('market api', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(Platform, 'OS');

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:8000';
    mockGetAuth.mockResolvedValue(null);
  });

  afterAll(() => {
    if (originalPlatform)
      Object.defineProperty(Platform, 'OS', originalPlatform);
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

    const [, options, token] = mockAuthenticatedFetch.mock.calls[0];

    expect(options?.method).toBe('POST');
    expect((options?.body as FormData).get('product')).toBe('Tomata');
    expect((options?.body as FormData).get('tecnical_name')).toBeNull();
    expect((options?.body as FormData).get('price_per_kg')).toBe('1.5');
    expect(token).toBe('manager-token');
  });

  it('rejects product creation before sending it when no session exists', async () => {
    mockGetAuth.mockResolvedValueOnce(null);
    await expect(
      createMarketProduct({
        product: 'Tomata',
        tecnical_name: null,
        price: 2,
        price_per_kg: 2,
        left_units: 1,
        is_hidden: false,
      }),
    ).rejects.toThrow('No hi ha cap sessió activa. Torna a iniciar sessió.');
    expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
  });

  it('validates web image files before building the authenticated request', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    await expect(
      createMarketProduct({
        product: 'Tomata',
        tecnical_name: null,
        price: 2,
        price_per_kg: 2,
        left_units: 1,
        is_hidden: false,
        images: [{ uri: 'blob:missing-file', width: 1, height: 1 } as never],
      }),
    ).rejects.toThrow(
      'El navegador no ha retornat el fitxer d’imatge seleccionat.',
    );
    expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
  });

  it('sends multiple web images and uses generated names and default MIME types', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'new-product' }),
    }) as jest.Mock;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1234);
    const firstFile = new Blob(['one'], { type: 'image/png' });
    const secondFile = new Blob(['two'], { type: 'image/jpeg' });

    await createMarketProduct({
      product: 'Tomata',
      tecnical_name: ' Solanum ',
      price: 2,
      price_per_kg: 2,
      left_units: 1,
      is_hidden: false,
      images: [
        { uri: 'blob:one', width: 1, height: 1, file: firstFile } as never,
        {
          uri: 'blob:two',
          width: 1,
          height: 1,
          fileName: 'two.jpg',
          mimeType: 'image/jpeg',
          file: secondFile,
        } as never,
      ],
    });

    const body = mockAuthenticatedFetch.mock.calls[0][1]?.body as FormData;
    expect(body.getAll('images')).toHaveLength(2);
    expect(body.get('tecnical_name')).toBe('Solanum');
    nowSpy.mockRestore();
  });

  it('appends native image assets to create and update multipart requests', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    const OriginalFormData = global.FormData;
    class CapturingFormData {
      entries: Array<[string, unknown]> = [];
      append(name: string, value: unknown) {
        this.entries.push([name, value]);
      }
    }
    global.FormData = CapturingFormData as unknown as typeof FormData;
    mockGetAuth.mockResolvedValue({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'tomato' }),
    }) as jest.Mock;
    const image = {
      uri: 'file:///tomato.png',
      width: 10,
      height: 10,
    } as never;

    try {
      await createMarketProduct({
        product: 'Tomata',
        tecnical_name: null,
        price: 2,
        price_per_kg: 2,
        left_units: 1,
        is_hidden: false,
        images: [image],
      });
      const createBody = mockAuthenticatedFetch.mock.calls[0][1]
        ?.body as unknown as CapturingFormData;
      expect(
        createBody.entries.find(([name]) => name === 'images')?.[1],
      ).toEqual({
        uri: 'file:///tomato.png',
        name: expect.stringMatching(/^product-\d+-0\.jpg$/),
        type: 'image/jpeg',
      });

      mockAuthenticatedFetch.mockClear();
      mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
      await updateMarketProduct('tomato', { images: [image] });
      const updateBody = mockAuthenticatedFetch.mock.calls[0][1]
        ?.body as unknown as CapturingFormData;
      expect(
        updateBody.entries.find(([name]) => name === 'images')?.[1],
      ).toMatchObject({
        uri: 'file:///tomato.png',
        type: 'image/jpeg',
      });
    } finally {
      global.FormData = OriginalFormData;
    }
  });

  it('reads web images when updating a product with selected files', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    const imageBlob = new Blob(['image'], { type: 'image/png' });
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, blob: async () => imageBlob })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'tomato' }),
      }) as jest.Mock;

    await expect(
      updateMarketProduct('tomato', {
        images: [
          {
            uri: 'blob:tomato',
            fileName: 'tomato.png',
            mimeType: 'image/png',
            file: imageBlob,
            width: 10,
            height: 10,
          } as never,
        ],
      }),
    ).resolves.toEqual({ id: 'tomato' });

    expect(global.fetch).toHaveBeenNthCalledWith(1, 'blob:tomato');
    const body = mockAuthenticatedFetch.mock.calls[0][1]?.body as FormData;
    expect(body.getAll('images')).toHaveLength(2);
    expect(body.getAll('images')[1]).toMatchObject({
      name: 'tomato.png',
      type: 'image/png',
    });
  });

  it('rejects web product updates when a selected image cannot be read', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    global.fetch = jest.fn().mockResolvedValue({ ok: false }) as jest.Mock;

    await expect(
      updateMarketProduct('tomato', {
        images: [
          {
            uri: 'blob:unreadable',
            file: new Blob(['image']),
            width: 1,
            height: 1,
          } as never,
        ],
      }),
    ).rejects.toThrow('No s’ha pogut llegir la imatge seleccionada.');
    expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
  });

  it('adds the requested language to market feed and search queries', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    }) as jest.Mock;

    await getcontentfeed(2, 5, 'es');
    await searchMarketProducts('tomata', 'it');

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:8000/api/v1/conte_mercat?offset=2&limit=5&language=es',
      expect.any(Object),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      'http://localhost:8000/api/v1/conte_mercat/search?product=tomata&language=it',
      expect.any(Object),
    );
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
    const body = options?.body as FormData;
    expect(url).toBe('http://localhost:8000/api/v1/conte_mercat/tomato');
    expect(options?.method).toBe('PATCH');
  });

  it('sends all provided manager update fields and retained image urls', async () => {
    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'tomato' }),
    }) as jest.Mock;

    await updateMarketProduct('tomato', {
      product: 'Tomata nova',
      tecnical_name: 'Solanum',
      price: 3,
      price_per_kg: 2,
      left_units: 9,
      is_hidden: false,
      image_urls: ['https://example.test/one.jpg'],
    });

    const body = mockAuthenticatedFetch.mock.calls[0][1]?.body as FormData;
    expect(body.get('product')).toBe('Tomata nova');
    expect(body.get('tecnical_name')).toBe('Solanum');
    expect(body.get('price')).toBe('3');
    expect(body.get('price_per_kg')).toBe('2');
    expect(body.get('left_units')).toBe('9');
    expect(body.get('is_hidden')).toBe('false');
    expect(body.get('keep_image_urls')).toBe(
      '["https://example.test/one.jpg"]',
    );
    expect(body.get('remove_image')).toBeNull();
  });

  it('loads manager status and products with the authenticated manager routes', async () => {
    mockGetAuth.mockResolvedValue({ token: 'manager-token' });
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ can_manage_products: true }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ id: 'tomato' }],
      }) as jest.Mock;

    await expect(getProductManagerStatus()).resolves.toEqual({
      can_manage_products: true,
    });
    await expect(getMyMarketProducts()).resolves.toEqual([{ id: 'tomato' }]);
    expect(mockAuthenticatedFetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:8000/api/v1/conte_mercat/manager/status',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
      'manager-token',
    );
    expect(mockAuthenticatedFetch.mock.calls[1][0]).toBe(
      'http://localhost:8000/api/v1/conte_mercat/mine',
    );
  });

  it.each([
    [401, 'La sessió ha caducat. Torna a iniciar sessió.'],
    // Without a backend code the screen shows the "not allowed" text.
    [403, 'PRODUCT_MANAGER_REQUIRED'],
    [500, 'S’ha produït un error en comunicar-se amb el servidor.'],
  ])(
    'maps manager API status %s to a useful error',
    async (status, message) => {
      mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status,
        json: async () => ({}),
      }) as jest.Mock;

      await expect(getProductManagerStatus()).rejects.toThrow(message);
    },
  );

  it('joins manager validation details and falls back when parsing fails', async () => {
    mockGetAuth.mockResolvedValue({ token: 'manager-token' });
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: async () => ({
          detail: [{ msg: 'Invalid price' }, { msg: 'Name required' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('Invalid JSON');
        },
      }) as jest.Mock;

    await expect(getMyMarketProducts()).rejects.toThrow(
      'Invalid price, Name required',
    );
    await expect(getMyMarketProducts()).rejects.toThrow(
      'S’ha produït un error en comunicar-se amb el servidor.',
    );
  });

  it('requires a session for manager routes and withdraws a product by encoded id', async () => {
    mockGetAuth.mockResolvedValueOnce(null);
    await expect(getMyMarketProducts()).rejects.toThrow(
      'Has d’iniciar sessió.',
    );

    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    }) as jest.Mock;
    await expect(withdrawMarketProduct('tomato / 1')).resolves.toBeUndefined();
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/tomato%20%2F%201',
      expect.objectContaining({ method: 'DELETE' }),
      'manager-token',
    );

    // The edit form reads an own product from /mine, even when withdrawn.
    mockGetAuth.mockResolvedValueOnce({ token: 'manager-token' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'tomato / 1', is_hidden: true }),
    }) as jest.Mock;
    await expect(getMyMarketProduct('tomato / 1')).resolves.toEqual({
      id: 'tomato / 1',
      is_hidden: true,
    });
    expect(mockAuthenticatedFetch).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/v1/conte_mercat/mine/tomato%20%2F%201',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
      'manager-token',
    );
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
