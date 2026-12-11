// The shared cache (#214) after a provider changes a product (#360): the
// market must never show a withdrawn product or miss a new one.

import {
  createMarketProduct,
  updateMarketProduct,
  withdrawMarketProduct,
} from '@/services/api_market';
import { queryClient } from '@/services/queryClient';
import { queryKeys } from '@/services/queryKeys';

const mockGetAuth = jest.fn();
const mockAuthenticatedFetch = jest.fn();
const mockInvalidateMarket = jest.fn();

jest.mock('@/services/auth', () => ({
  getAuth: (...args: unknown[]) => mockGetAuth(...args),
  authenticatedFetch: (...args: unknown[]) => mockAuthenticatedFetch(...args),
}));

// The API functions get a spy; the first test uses the real module.
jest.mock('@/services/cacheInvalidation', () => ({
  ...jest.requireActual('@/services/cacheInvalidation'),
  invalidateMarket: (...args: unknown[]) => mockInvalidateMarket(...args),
}));

const actualCache = jest.requireActual<
  typeof import('@/services/cacheInvalidation')
>('@/services/cacheInvalidation');

const response = (data: unknown, ok = true, status = 200) => ({
  ok,
  status,
  json: jest.fn().mockResolvedValue(data),
});

describe('market cache', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    queryClient.clear();
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
    mockGetAuth.mockResolvedValue({ token: 'provider-token' });
  });

  it('reloads the market and drops the scrolled products after a change', () => {
    const { invalidateMarket, subscribeMarketChanges } = actualCache;
    const firstPage = queryKeys.marketPage(0, 5, 'ca');
    const secondPage = queryKeys.marketPage(5, 5, 'ca');
    queryClient.setQueryData(firstPage, [{ id: 'tomato' }]);
    queryClient.setQueryData(secondPage, [{ id: 'withdrawn' }]);
    queryClient.setQueryData(queryKeys.marketCount, 6);
    queryClient.setQueryData(['market-view', 'ca'], { products: [] });
    const listener = jest.fn();
    const unsubscribe = subscribeMarketChanges(listener);

    invalidateMarket();

    // The first page stays to show something at once, but it reloads.
    expect(queryClient.getQueryState(firstPage)?.isInvalidated).toBe(true);
    expect(
      queryClient.getQueryState(queryKeys.marketCount)?.isInvalidated,
    ).toBe(true);
    // Further pages and the session view could bring a withdrawn product back.
    expect(queryClient.getQueryData(secondPage)).toBeUndefined();
    expect(queryClient.getQueryData(['market-view', 'ca'])).toBeUndefined();
    // The mounted market screen is told to load again.
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    invalidateMarket();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  describe('every product change refreshes the market', () => {
    it('after creating a product', async () => {
      mockAuthenticatedFetch.mockResolvedValueOnce(
        response({ id: 'tomato' }, true, 201),
      );

      await createMarketProduct({
        product: 'Tomata',
        tecnical_name: null,
        price: 2,
        price_per_kg: 3,
        left_units: 1,
        is_hidden: false,
        images: [],
      });

      expect(mockInvalidateMarket).toHaveBeenCalledTimes(1);
    });

    it('after editing a product', async () => {
      mockAuthenticatedFetch.mockResolvedValueOnce(response({ id: 'tomato' }));

      await updateMarketProduct('tomato', { price: 4 });

      expect(mockInvalidateMarket).toHaveBeenCalledTimes(1);
    });

    it('after withdrawing a product', async () => {
      mockAuthenticatedFetch.mockResolvedValueOnce(response(null, true, 204));

      await withdrawMarketProduct('tomato');

      expect(mockInvalidateMarket).toHaveBeenCalledTimes(1);
    });

    it('not when the server rejects the change', async () => {
      mockAuthenticatedFetch.mockResolvedValueOnce(
        response({ detail: 'PRODUCT_NOT_OWNED' }, false, 403),
      );

      await expect(withdrawMarketProduct('tomato')).rejects.toThrow(
        'PRODUCT_NOT_OWNED',
      );
      expect(mockInvalidateMarket).not.toHaveBeenCalled();
    });
  });
});
