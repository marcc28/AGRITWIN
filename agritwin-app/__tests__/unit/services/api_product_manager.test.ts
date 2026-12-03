const mockGetAuth = jest.fn();
const mockAuthenticatedFetch = jest.fn();

jest.mock('@/services/auth', () => ({
  getAuth: (...args: unknown[]) => mockGetAuth(...args),
  authenticatedFetch: (...args: unknown[]) => mockAuthenticatedFetch(...args),
}));

function loadApi(): typeof import('@/services/api_product_manager') {
  let api!: typeof import('@/services/api_product_manager');
  jest.isolateModules(() => {
    api = require('@/services/api_product_manager');
  });
  return api;
}

const okResponse = (data: unknown) => ({
  ok: true,
  status: 200,
  json: jest.fn().mockResolvedValue(data),
});

describe('product manager API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test/';
    mockGetAuth.mockResolvedValue({ token: 'token', username: 'joan' });
    mockAuthenticatedFetch.mockResolvedValue(
      okResponse({ is_product_manager: true }),
    );
  });

  it('returns a cached status for a known username', async () => {
    const api = loadApi();
    expect(api.getCachedProductManager('joan')).toBeUndefined();

    await expect(api.refreshProductManager()).resolves.toEqual({
      username: 'joan',
      isProductManager: true,
    });
    expect(api.getCachedProductManager('joan')).toBe(true);
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/market/is-product-manager',
      { method: 'GET', headers: { Accept: 'application/json' } },
      'token',
    );
  });

  it('does not cache a truthy non-boolean server value as manager access', async () => {
    const api = loadApi();
    mockAuthenticatedFetch.mockResolvedValueOnce(
      okResponse({ is_product_manager: 'true' }),
    );

    await expect(api.refreshProductManager()).resolves.toEqual({
      username: 'joan',
      isProductManager: false,
    });
    expect(api.getCachedProductManager('joan')).toBe(false);
  });

  it('returns an unauthenticated result when user details are missing', async () => {
    const api = loadApi();
    mockGetAuth.mockResolvedValueOnce({ token: 'token' });

    await expect(api.refreshProductManager()).resolves.toEqual({
      username: null,
      isProductManager: false,
    });
    expect(mockAuthenticatedFetch).not.toHaveBeenCalled();
  });

  it('requires an API URL and reports failed status responses', async () => {
    process.env.EXPO_PUBLIC_API_URL = '';
    let api = loadApi();
    await expect(api.refreshProductManager()).rejects.toThrow(
      'EXPO_PUBLIC_API_URL is not defined',
    );

    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    api = loadApi();
    mockAuthenticatedFetch.mockResolvedValueOnce({ ok: false, status: 403 });
    await expect(api.refreshProductManager()).rejects.toThrow(
      'Could not check product manager access (403)',
    );
  });
});
