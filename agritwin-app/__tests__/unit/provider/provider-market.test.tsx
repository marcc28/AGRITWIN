import React from 'react';
import {
  act,
  cleanupAsync,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';

import ProviderMarketScreen from '../../../src/app/provider/market';
import MarketTab from '../../../src/app/app/market';

import { getcontentfeed, getMarketProductsCount } from '@/services/api_market';
import { getBasket, getBasketCount } from '@/services/api_basket';

// The market of a provider (#360, #361): every product on sale, including
// the products of other providers, and no buy button or basket.

const mockPush = jest.fn();

jest.mock('@/services/api_market', () => ({
  getcontentfeed: jest.fn(),
  getMarketProductsCount: jest.fn(),
  searchMarketProducts: jest.fn(),
}));

jest.mock('@/components/adBanner/BannerAd', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/components/market/MarketSkeleton', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (callback: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(callback, [callback]),
}));

jest.mock('@/services/api_basket', () => ({
  addBasketItem: jest.fn(),
  beginBasketCountMutation: jest.fn(() => ({
    commit: jest.fn(),
    rollback: jest.fn(),
  })),
  deleteBasketItem: jest.fn(),
  getBasket: jest.fn().mockResolvedValue({ items: [] }),
  getBasketCount: jest.fn().mockResolvedValue(0),
  getCachedBasketCount: jest.fn(() => 0),
  subscribeBasketCount: jest.fn(() => jest.fn()),
}));

jest.mock('@/services/auth', () => ({
  getAuth: jest.fn().mockResolvedValue({
    token: 'provider-token',
    username: 'farm',
    account_type: 'provider',
  }),
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) =>
    global.fetch(input, init),
}));

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const value = key
      .split('.')
      .reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match, name) =>
      String(options?.[name] ?? `{{${name}}}`),
    );
  };
  return {
    useTranslation: () => ({
      t,
      i18n: { language: 'ca', resolvedLanguage: 'ca' },
    }),
  };
});

// One product of this provider and one of another provider.
const products = [
  {
    id: 'own',
    product: 'Tomata de la casa',
    tecnical_name: 'Solanum lycopersicum',
    price: 2.5,
    price_per_kg: 3.1,
    left_units: 8,
    image_url: 'https://cdn.test/own.png',
  },
  {
    id: 'other',
    product: 'Poma del veí',
    tecnical_name: null,
    price: 1.2,
    price_per_kg: 1.9,
    left_units: 60,
    image_url: 'https://cdn.test/other.png',
  },
];

async function renderMarket(element: React.ReactElement) {
  const rendered = render(element);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  return rendered;
}

describe('provider market', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getMarketProductsCount as jest.Mock).mockResolvedValue(products.length);
    (getcontentfeed as jest.Mock).mockResolvedValue(products);
  });

  afterEach(async () => {
    await cleanupAsync();
  });

  it('lists every product on sale, including other providers', async () => {
    await renderMarket(<ProviderMarketScreen />);

    expect(await screen.findByText('Tomata de la casa')).toBeTruthy();
    expect(screen.getByText('Poma del veí')).toBeTruthy();
  });

  it('has no buy button and no basket', async () => {
    await renderMarket(<ProviderMarketScreen />);
    await screen.findByText('Tomata de la casa');

    expect(screen.queryByTestId('header-market-basket')).toBeNull();
    expect(screen.queryByLabelText(/a la cistella/)).toBeNull();
    expect(getBasket).not.toHaveBeenCalled();
    expect(getBasketCount).not.toHaveBeenCalled();
  });

  it('opens the full product card', async () => {
    await renderMarket(<ProviderMarketScreen />);

    fireEvent.press(
      await screen.findByLabelText('Veure el producte Tomata de la casa'),
    );

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/product/[id]',
      params: { id: 'own' },
    });
  });

  it('keeps the buy button and the basket in the client market', async () => {
    await renderMarket(<MarketTab />);
    await screen.findByText('Tomata de la casa');

    expect(screen.getByTestId('header-market-basket')).toBeTruthy();
    expect(
      screen.getByLabelText('Afegir Tomata de la casa a la cistella'),
    ).toBeTruthy();

    fireEvent.press(
      screen.getByLabelText('Veure el producte Tomata de la casa'),
    );
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/product/[id]',
      params: { id: 'own' },
    });
  });
});
