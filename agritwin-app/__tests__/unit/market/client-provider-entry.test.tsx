import React from 'react';
import {
  act,
  cleanupAsync,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';

import MarketTab, { MarketScreen } from '../../../src/app/app/market';

import { getcontentfeed, getMarketProductsCount } from '@/services/api_market';
import {
  getCachedProductManager,
  refreshProductManager,
} from '@/services/api_product_manager';
import { getAuth } from '@/services/auth';

// A client-provider (#363, #365) uses the client app: the market keeps the
// buy action and has one extra button that opens their own products.

const mockPush = jest.fn();

jest.mock('@/services/api_market', () => ({
  getcontentfeed: jest.fn(),
  getMarketProductsCount: jest.fn(),
  searchMarketProducts: jest.fn(),
}));

jest.mock('@/services/api_product_manager', () => ({
  getCachedProductManager: jest.fn(),
  refreshProductManager: jest.fn(),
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
  getAuth: jest.fn(),
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) =>
    global.fetch(input, init),
}));

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string) =>
    key.split('.').reduce((current: any, part) => current?.[part], locale) ??
    key;
  return {
    useTranslation: () => ({
      t,
      i18n: { language: 'ca', resolvedLanguage: 'ca' },
    }),
  };
});

const products = [
  {
    id: 'own',
    product: 'Tomata de la casa',
    tecnical_name: null,
    price: 2.5,
    price_per_kg: 3.1,
    left_units: 8,
    image_url: null,
  },
];

function signIn(username: string, accountType: string, isManager: boolean) {
  (getAuth as jest.Mock).mockResolvedValue({
    token: 'token',
    username,
    account_type: accountType,
  });
  (getCachedProductManager as jest.Mock).mockReturnValue(undefined);
  (refreshProductManager as jest.Mock).mockResolvedValue({
    username,
    isProductManager: isManager,
  });
}

async function renderMarket(element: React.ReactElement) {
  render(element);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  await screen.findByText('Tomata de la casa');
}

describe('client-provider entry from the market', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getMarketProductsCount as jest.Mock).mockResolvedValue(products.length);
    (getcontentfeed as jest.Mock).mockResolvedValue(products);
  });

  afterEach(async () => {
    await cleanupAsync();
  });

  it('shows the button to a client-provider and opens their products', async () => {
    signIn('anna', 'client_provider', true);
    await renderMarket(<MarketTab />);

    const button = await screen.findByTestId('header-my-products');
    expect(button.props.accessibilityLabel).toBe('Els meus productes');

    fireEvent.press(button);
    expect(mockPush).toHaveBeenCalledWith('/market/product_manager');
  });

  it('lets a client-provider keep buying', async () => {
    signIn('anna', 'client_provider', true);
    await renderMarket(<MarketTab />);
    await screen.findByTestId('header-my-products');

    expect(screen.getByTestId('header-market-basket')).toBeTruthy();
    expect(
      screen.getByLabelText('Afegir Tomata de la casa a la cistella'),
    ).toBeTruthy();
  });

  it('does not show the button to a client', async () => {
    signIn('marc', 'client', false);
    await renderMarket(<MarketTab />);

    expect(refreshProductManager).toHaveBeenCalled();
    expect(screen.queryByTestId('header-my-products')).toBeNull();
    expect(screen.getByTestId('header-market-basket')).toBeTruthy();
  });

  it('does not show the button without a session', async () => {
    (getAuth as jest.Mock).mockResolvedValue(null);
    await renderMarket(<MarketTab />);

    expect(refreshProductManager).not.toHaveBeenCalled();
    expect(screen.queryByTestId('header-my-products')).toBeNull();
  });

  it('does not show the button in the provider market', async () => {
    signIn('farm', 'provider', true);
    await renderMarket(<MarketScreen canBuy={false} />);

    expect(screen.queryByTestId('header-my-products')).toBeNull();
  });

  it('shows the saved permission at once while it is checked again', async () => {
    signIn('anna', 'client_provider', true);
    (getCachedProductManager as jest.Mock).mockReturnValue(true);
    (refreshProductManager as jest.Mock).mockReturnValue(
      new Promise(() => undefined),
    );
    await renderMarket(<MarketTab />);

    expect(screen.getByTestId('header-my-products')).toBeTruthy();
  });
});
