const mockGetAuth = jest.fn();
const mockAuthenticatedFetch = jest.fn();

jest.mock('@/services/auth', () => ({
  getAuth: (...args: unknown[]) => mockGetAuth(...args),
  authenticatedFetch: (...args: unknown[]) => mockAuthenticatedFetch(...args),
}));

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

function loadBasketApi(): typeof import('@/services/api_basket') {
  let api!: typeof import('@/services/api_basket');
  jest.isolateModules(() => {
    api = require('@/services/api_basket');
  });
  return api;
}

describe('basket API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test/';
    mockGetAuth.mockResolvedValue({ token: 'access-token', username: 'joan' });
    mockAuthenticatedFetch.mockResolvedValue(response({}));
  });

  it('publishes cached count changes and supports unsubscribe', async () => {
    const api = loadBasketApi();
    const listener = jest.fn();
    const unsubscribe = api.subscribeBasketCount(listener);

    const mutation = api.beginBasketCountMutation(2);
    expect(api.getCachedBasketCount()).toBe(2);
    expect(listener).toHaveBeenLastCalledWith(2);

    mutation.commit();
    mutation.commit();
    expect(api.getCachedBasketCount()).toBe(2);

    unsubscribe();
    api.beginBasketCountMutation(-5).rollback();
    expect(api.getCachedBasketCount()).toBe(2);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps concurrent optimistic basket mutations when a stale count returns', async () => {
    const api = loadBasketApi();
    let resolveFetch!: (value: ReturnType<typeof response>) => void;
    mockAuthenticatedFetch.mockReturnValue(
      new Promise((resolve) => (resolveFetch = resolve)),
    );

    const countRequest = api.getBasketCount();
    await Promise.resolve();
    const mutation = api.beginBasketCountMutation(2);
    resolveFetch(response({ count: 40 }));

    await expect(countRequest).resolves.toBe(40);
    expect(api.getCachedBasketCount()).toBe(2);
    mutation.rollback();
    expect(api.getCachedBasketCount()).toBe(0);
  });

  it('loads and normalizes the server basket count', async () => {
    const api = loadBasketApi();
    mockAuthenticatedFetch.mockResolvedValue(response({ count: '4.9' }));

    await expect(api.getBasketCount()).resolves.toBe(4);
    expect(api.getCachedBasketCount()).toBe(4);
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/payments/basket/count',
      { headers: { Authorization: 'Bearer access-token' } },
    );
  });

  it('rejects count requests when URL or authentication is missing', async () => {
    process.env.EXPO_PUBLIC_API_URL = '';
    let api = loadBasketApi();
    await expect(api.getBasketCount()).rejects.toThrow(
      'EXPO_PUBLIC_API_URL is not defined',
    );

    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    mockGetAuth.mockResolvedValueOnce(null);
    api = loadBasketApi();
    await expect(api.getBasketCount()).rejects.toThrow('Not authenticated');
  });

  it('uses API details and a fallback for failed count responses', async () => {
    const api = loadBasketApi();
    mockAuthenticatedFetch.mockResolvedValueOnce(
      response({ detail: 'Count unavailable' }, { ok: false }),
    );
    await expect(api.getBasketCount()).rejects.toThrow('Count unavailable');

    mockAuthenticatedFetch.mockResolvedValueOnce(response({}, { ok: false }));
    await expect(api.getBasketCount()).rejects.toThrow(
      'No s’ha pogut carregar la cistella',
    );
  });

  it('rejects checkout when configuration or authentication is missing', async () => {
    process.env.EXPO_PUBLIC_API_URL = '';
    let api = loadBasketApi();
    await expect(api.createBasketCheckoutSession()).rejects.toThrow(
      'EXPO_PUBLIC_API_URL is not defined',
    );

    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    api = loadBasketApi();
    mockGetAuth.mockResolvedValueOnce(null);
    await expect(api.createBasketCheckoutSession()).rejects.toThrow(
      'Inicia sessió per poder comprar',
    );
  });

  it('validates add and update requests and encodes product identifiers', async () => {
    const api = loadBasketApi();
    await expect(api.addBasketItem('')).rejects.toThrow(
      'El producte no és vàlid',
    );
    await expect(api.addBasketItem('tomato', 0)).rejects.toThrow(
      'La quantitat ha de ser superior a zero',
    );
    await expect(api.updateBasketItem('', 1)).rejects.toThrow(
      'L’identificador del producte no és vàlid',
    );
    await expect(api.updateBasketItem('tomato', Number.NaN)).rejects.toThrow(
      'La quantitat ha de ser superior a zero',
    );

    await api.addBasketItem('tomato', 2.5);
    expect(mockAuthenticatedFetch).toHaveBeenLastCalledWith(
      'https://api.example.test/api/v1/payments/basket/items',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer access-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ productId: 'tomato', quantity: 2.5 }),
      }),
    );

    await api.updateBasketItem('tomato / 1', 3);
    expect(mockAuthenticatedFetch).toHaveBeenLastCalledWith(
      'https://api.example.test/api/v1/payments/basket/items/tomato%20%2F%201',
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('normalizes basket payloads and handles 204 delete responses', async () => {
    const api = loadBasketApi();
    const items = [{ id: 'row', product_id: 'tomato', quantity: 1 }];
    mockAuthenticatedFetch.mockResolvedValueOnce(response(items));
    await expect(api.getBasket()).resolves.toEqual({ items });

    mockAuthenticatedFetch.mockResolvedValueOnce(response({ items: 'bad' }));
    await expect(api.getBasket()).resolves.toEqual({ items: [] });

    mockAuthenticatedFetch.mockResolvedValueOnce(response(null));
    await expect(api.getBasket()).resolves.toEqual({ items: [] });

    mockAuthenticatedFetch.mockResolvedValueOnce(
      response(null, { status: 204 }),
    );
    await expect(api.deleteBasketItem('tomato')).resolves.toBeUndefined();
    expect(mockAuthenticatedFetch).toHaveBeenLastCalledWith(
      'https://api.example.test/api/v1/payments/basket/items/tomato',
      expect.objectContaining({ method: 'DELETE' }),
    );

    await expect(api.deleteBasketItem('')).rejects.toThrow(
      'L’identificador del producte no és vàlid',
    );
  });

  it('reports basket request failures even when response JSON is invalid', async () => {
    const api = loadBasketApi();
    mockAuthenticatedFetch.mockResolvedValue(
      response(null, { ok: false, jsonError: new Error('invalid json') }),
    );

    await expect(api.getBasket()).rejects.toThrow(
      'No s’ha pogut actualitzar el basket',
    );
  });

  it('retries transient GET failures with backoff but never retries mutations', async () => {
    jest.useFakeTimers();
    const api = loadBasketApi();
    mockAuthenticatedFetch
      .mockRejectedValueOnce(new TypeError('network'))
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(response({ items: [] }));

    const basketRequest = api.getBasket();
    await jest.advanceTimersByTimeAsync(300);
    await jest.advanceTimersByTimeAsync(600);
    await expect(basketRequest).resolves.toEqual({ items: [] });
    expect(mockAuthenticatedFetch).toHaveBeenCalledTimes(3);

    mockAuthenticatedFetch.mockClear();
    mockAuthenticatedFetch.mockRejectedValue(new TypeError('network'));
    await expect(api.addBasketItem('tomato')).rejects.toThrow('network');
    expect(mockAuthenticatedFetch).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('creates checkout sessions and validates server responses', async () => {
    const api = await loadBasketApi();
    mockAuthenticatedFetch.mockResolvedValueOnce(
      response({ url: 'https://checkout.example/session' }),
    );

    await expect(api.createBasketCheckoutSession()).resolves.toBe(
      'https://checkout.example/session',
    );
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/payments/basket/checkout',
      expect.objectContaining({ method: 'POST' }),
      'access-token',
    );

    mockAuthenticatedFetch.mockResolvedValueOnce(response({}));
    await expect(api.createBasketCheckoutSession()).rejects.toThrow(
      "El servidor no ha retornat l'URL de Stripe",
    );

    mockAuthenticatedFetch.mockResolvedValueOnce(
      response({ detail: 'Stripe offline' }, { ok: false, status: 503 }),
    );
    await expect(api.createBasketCheckoutSession()).rejects.toThrow(
      'Stripe offline',
    );
  });
});
