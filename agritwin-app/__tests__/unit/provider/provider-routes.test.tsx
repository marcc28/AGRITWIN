import { render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import RootLayout from '../../../src/app/_layout';
import {
  isProviderAccount,
  isProviderRoute,
  ownProductsRoute,
} from '../../../src/services/accountType';
import { getAuth } from '../../../src/services/auth';
import { loadGardenPickerFields } from '../../../src/services/gardenPicker';

// What a provider can open (#358, #360, #361): the market, their own
// products, the product form and the profile. Not the garden, the calendar,
// the diagnosis, the devices or the other client screens.

const mockSegments = jest.fn(() => ['provider', 'market']);

jest.mock('expo-router', () => ({
  Stack: () => null,
  router: { replace: jest.fn() },
  useSegments: () => mockSegments(),
}));

jest.mock('../../../i18n', () => ({}));

jest.mock(
  '../../../src/components/garden-chat/GardenChatButton',
  () => () => null,
);

jest.mock('../../../src/services/api', () => ({
  isAuthError: jest.fn(() => false),
}));

jest.mock('../../../src/services/auth', () => ({
  clearAuth: jest.fn(),
  getAuth: jest.fn(),
}));

jest.mock('../../../src/components/AgritwinLoadingScreen', () => () => null);

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('i18next', () => ({ language: 'ca' }));

jest.mock('../../../src/services/currentField', () => ({
  getCurrentField: jest.fn(),
}));

jest.mock('../../../src/services/queries', () => ({
  preloadAppData: jest.fn(),
}));

jest.mock('../../../src/services/gardenPicker', () => ({
  getCachedGardenPickerFields: jest.fn(),
  loadGardenPickerFields: jest.fn().mockResolvedValue([]),
}));

const providerSession = {
  token: 'provider-token',
  refreshToken: 'refresh',
  username: 'farm',
  account_type: 'provider',
};

describe('provider routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAuth as jest.Mock).mockResolvedValue(providerSession);
  });

  it('knows which accounts are providers', () => {
    expect(isProviderAccount('provider')).toBe(true);
    // A client-provider keeps the client app; its button is another issue.
    expect(isProviderAccount('client_provider')).toBe(false);
    expect(isProviderAccount('client')).toBe(false);
    expect(isProviderAccount(null)).toBe(false);
  });

  it.each([
    [['provider', 'market'], true],
    [['provider', 'products'], true],
    [['profile'], true],
    [['change-password'], true],
    [['market', 'add-product'], true],
    [['market', 'edit', '[id]'], true],
    [['app', 'home'], false],
    [['app', 'calendar'], false],
    [['app', 'diagnosis'], false],
    [['app', 'market'], false],
    [['add-device'], false],
    [['field-selection'], false],
    [['market', 'basket'], false],
    [['product', '[id]'], true],
  ])('a provider can open %j: %s', (segments, allowed) => {
    expect(isProviderRoute(segments)).toBe(allowed);
  });

  it.each([
    ['provider', '/provider/products'],
    ['client_provider', '/market/product_manager'],
  ])(
    'goes back to the own products of a %s after saving',
    async (account_type, route) => {
      (getAuth as jest.Mock).mockResolvedValue({
        ...providerSession,
        account_type,
      });
      await expect(ownProductsRoute()).resolves.toBe(route);
    },
  );

  it.each([
    [['app', 'home']],
    [['app', 'calendar']],
    [['app', 'diagnosis']],
    [['add-device']],
    [['field-selection']],
  ])('sends a provider on %j back to the market', async (segments) => {
    mockSegments.mockReturnValue(segments);
    render(<RootLayout />);

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/provider/market'),
    );
    expect(loadGardenPickerFields).not.toHaveBeenCalled();
  });

  it.each([
    [['provider', 'products']],
    [['profile']],
    [['market', 'add-product']],
  ])('lets a provider stay on %j', async (segments) => {
    mockSegments.mockReturnValue(segments);
    render(<RootLayout />);

    await waitFor(() => expect(getAuth).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(router.replace).not.toHaveBeenCalled();
    expect(loadGardenPickerFields).not.toHaveBeenCalled();
  });
});
