const mockGetAuth = jest.fn();
const mockAuthenticatedFetch = jest.fn();

jest.mock('@/services/auth', () => ({
  getAuth: (...args: unknown[]) => mockGetAuth(...args),
  authenticatedFetch: (...args: unknown[]) => mockAuthenticatedFetch(...args),
}));

function loadApi(): typeof import('@/services/api_market') {
  let api!: typeof import('@/services/api_market');
  jest.isolateModules(() => {
    api = require('@/services/api_market');
  });
  return api;
}

const response = (
  data: unknown,
  options: { ok?: boolean; status?: number; jsonError?: Error } = {},
) => ({
  ok: options.ok ?? true,
  status: options.status ?? 200,
  json: options.jsonError
    ? jest.fn().mockRejectedValue(options.jsonError)
    : jest.fn().mockResolvedValue(data),
});

describe('market manager API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test/';
    mockGetAuth.mockResolvedValue({ token: 'access-token' });
    mockAuthenticatedFetch.mockResolvedValue(response({}));
  });

  it('loads manager status and owned products with the session token', async () => {
    const api = loadApi();
    mockAuthenticatedFetch
      .mockResolvedValueOnce(response({ can_manage_products: true }))
      .mockResolvedValueOnce(response([{ id: 'tomato' }]));

    await expect(api.getProductManagerStatus()).resolves.toEqual({
      can_manage_products: true,
    });
    await expect(api.getMyMarketProducts()).resolves.toEqual([
      { id: 'tomato' },
    ]);
    expect(mockAuthenticatedFetch.mock.calls[0]).toEqual([
      'https://api.example.test/api/v1/conte_mercat/manager/status',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
      'access-token',
    ]);
  });

  it('maps manager authorization errors and validation details', async () => {
    const api = loadApi();
    mockAuthenticatedFetch.mockResolvedValueOnce(
      response({ detail: 'expired' }, { ok: false, status: 401 }),
    );
    await expect(api.getProductManagerStatus()).rejects.toThrow(
      'La sessió ha caducat. Torna a iniciar sessió.',
    );

    mockAuthenticatedFetch.mockResolvedValueOnce(
      response({ detail: 'denied' }, { ok: false, status: 403 }),
    );
    // The backend code is kept so the screen can translate it.
    await expect(api.getMyMarketProducts()).rejects.toThrow('denied');

    mockAuthenticatedFetch.mockResolvedValueOnce(
      response(
        { detail: [{ msg: 'bad name' }, { msg: 'bad price' }] },
        {
          ok: false,
          status: 422,
        },
      ),
    );
    await expect(api.getMyMarketProducts()).rejects.toThrow(
      'bad name, bad price',
    );

    mockAuthenticatedFetch.mockResolvedValueOnce(
      response(null, {
        ok: false,
        status: 500,
        jsonError: new Error('bad json'),
      }),
    );
    await expect(api.getMyMarketProducts()).rejects.toThrow(
      'S’ha produït un error en comunicar-se amb el servidor.',
    );
  });

  it('requires an API URL and an authenticated manager session', async () => {
    process.env.EXPO_PUBLIC_API_URL = '';
    expect(loadApi).toThrow('EXPO_PUBLIC_API_URL is not defined');

    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    const api = loadApi();
    mockGetAuth.mockResolvedValueOnce(null);
    await expect(api.getProductManagerStatus()).rejects.toThrow(
      'Has d’iniciar sessió.',
    );
  });

  it('creates a product with normalized multipart fields', async () => {
    const api = loadApi();
    mockAuthenticatedFetch.mockResolvedValueOnce(response({ id: 'tomato' }));

    await expect(
      api.createMarketProduct({
        product: ' Tomata ',
        tecnical_name: ' Solanum lycopersicum ',
        description: ' Collida ahir ',
        price: 2.5,
        price_per_kg: 3,
        left_units: 4,
        is_hidden: true,
        image: null,
      }),
    ).resolves.toEqual({ id: 'tomato' });

    const [, options] = mockAuthenticatedFetch.mock.calls[0];
    const body = options.body as FormData;
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ Accept: 'application/json' });
    expect(body.get('product')).toBe('Tomata');
    expect(body.get('tecnical_name')).toBe('Solanum lycopersicum');
    expect(body.get('price')).toBe('2.5');
    expect(body.get('description')).toBe('Collida ahir');
    expect(body.get('price_per_kg')).toBe('3');
    expect(body.get('left_units')).toBe('4');
    expect(body.get('is_hidden')).toBe('true');
  });

  it('rejects product creation without a session and uses API error details', async () => {
    const api = loadApi();
    mockGetAuth.mockResolvedValueOnce({ token: null });
    await expect(
      api.createMarketProduct({
        product: 'Tomata',
        tecnical_name: null,
        price: 2,
        price_per_kg: 2,
        left_units: 1,
        is_hidden: false,
        image: null,
      }),
    ).rejects.toThrow('No hi ha cap sessió activa. Torna a iniciar sessió.');

    mockAuthenticatedFetch.mockResolvedValueOnce(
      response({ detail: 'cannot create' }, { ok: false }),
    );
    await expect(
      api.createMarketProduct({
        product: 'Tomata',
        tecnical_name: null,
        price: 2,
        price_per_kg: 2,
        left_units: 1,
        is_hidden: false,
        image: null,
      }),
    ).rejects.toThrow('cannot create');
  });

  it('updates and withdraws products using encoded manager routes', async () => {
    const api = loadApi();
    mockAuthenticatedFetch
      .mockResolvedValueOnce(response({ id: 'tomato / 1' }))
      .mockResolvedValueOnce(response(null, { status: 204 }));

    await expect(
      api.updateMarketProduct('tomato / 1', {
        product: 'Tomata nova',
        tecnical_name: null,
        description: '',
        price: 3,
        price_per_kg: null,
        left_units: 0,
        is_hidden: false,
        remove_image: true,
      }),
    ).resolves.toEqual({ id: 'tomato / 1' });
    const [url, options] = mockAuthenticatedFetch.mock.calls[0];
    expect(url).toBe(
      'https://api.example.test/api/v1/conte_mercat/tomato%20%2F%201',
    );
    expect(options.method).toBe('PATCH');
    expect((options.body as FormData).get('tecnical_name')).toBe('');
    expect((options.body as FormData).get('description')).toBe('');
    expect((options.body as FormData).get('remove_image')).toBe('true');

    await expect(
      api.withdrawMarketProduct('tomato / 1'),
    ).resolves.toBeUndefined();
    expect(mockAuthenticatedFetch).toHaveBeenLastCalledWith(
      'https://api.example.test/api/v1/conte_mercat/tomato%20%2F%201',
      expect.objectContaining({ method: 'DELETE' }),
      'access-token',
    );
  });

  it('creates, changes and removes the product promotion', async () => {
    const api = loadApi();
    const offer = {
      type: 'percent_20' as const,
      starts_on: '2026-12-10',
      ends_on: '2026-12-20',
    };
    const url =
      'https://api.example.test/api/v1/conte_mercat/mine/tomato%20%2F%201/promotion';
    mockAuthenticatedFetch.mockResolvedValue(response({ id: 'tomato / 1' }));

    await expect(
      api.saveProductPromotion('tomato / 1', offer, false),
    ).resolves.toEqual({ id: 'tomato / 1' });
    await api.saveProductPromotion('tomato / 1', offer, true);
    await api.saveProductPromotion('tomato / 1', null, true);

    expect(
      mockAuthenticatedFetch.mock.calls.map(([path, options]) => [
        path,
        options.method,
        options.body,
      ]),
    ).toEqual([
      [url, 'POST', JSON.stringify(offer)],
      [url, 'PUT', JSON.stringify(offer)],
      [url, 'DELETE', undefined],
    ]);
    expect(mockAuthenticatedFetch.mock.calls[0][1].headers).toEqual({
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
  });

  it('sends nothing when there was no promotion and none is saved', async () => {
    const api = loadApi();

    await expect(
      api.saveProductPromotion('tomato', null, false),
    ).resolves.toBeNull();
    expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
  });

  it('keeps the promotion error code for the screen', async () => {
    const api = loadApi();
    mockAuthenticatedFetch.mockResolvedValueOnce(
      response(
        { detail: 'PROMOTION_ALREADY_EXISTS' },
        { ok: false, status: 409 },
      ),
    );

    await expect(
      api.saveProductPromotion(
        'tomato',
        { type: 'two_for_one', starts_on: '2026-12-10', ends_on: '2026-12-10' },
        false,
      ),
    ).rejects.toThrow('PROMOTION_ALREADY_EXISTS');
  });
});
