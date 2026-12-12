import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router } from 'expo-router';

import ProfileScreen from '../../../src/app/profile';
import { AccountCard } from '../../../src/components/AccountCard';
import { getMe, updateMe } from '../../../src/services/api';
import { getAuth } from '../../../src/services/auth';

// The provider profile (#358, #361): name, email, password, language and
// log out as for the other accounts, without the garden alerts.

const mockHeader = jest.fn();
const mockGardenPicker = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'ca', changeLanguage: jest.fn() },
  }),
}));

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
    push: jest.fn(),
    replace: jest.fn(),
  },
}));

jest.mock('../../../src/components/AppHeader', () => (props: object) => {
  mockHeader(props);
  return null;
});

jest.mock('../../../src/components/GardenPickerOverlay', () => () => {
  mockGardenPicker();
  return null;
});

jest.mock('../../../src/services/auth', () => ({
  clearAuth: jest.fn(),
  getAuth: jest.fn(),
}));

jest.mock('../../../src/services/api', () => ({
  getMe: jest.fn(),
  updateMe: jest.fn(),
  updateMyEmail: jest.fn(),
  isAuthError: jest.fn(() => false),
}));

jest.mock('../../../src/services/language', () => ({
  saveLanguage: jest.fn(),
}));

const me = {
  username: 'farm',
  email: 'farm@test.com',
  name: 'Farm',
  language: 'ca',
  notifications_enabled: true,
  weather_alerts_enabled: true,
};

const providerSession = {
  token: 'provider-token',
  refreshToken: null,
  username: 'farm',
  account_type: 'provider',
};

describe('provider profile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getMe as jest.Mock).mockResolvedValue(me);
    (updateMe as jest.Mock).mockResolvedValue(me);
  });

  it('does not show the garden alerts to a provider', async () => {
    (getAuth as jest.Mock).mockResolvedValue(providerSession);
    render(<ProfileScreen />);

    await waitFor(() =>
      expect(mockHeader).toHaveBeenLastCalledWith({ provider: true }),
    );
    expect(screen.queryByTestId('account-garden-alerts')).toBeNull();
    expect(mockGardenPicker).not.toHaveBeenCalled();

    // Name, email, password, language and log out stay.
    expect(await screen.findByText('Farm')).toBeTruthy();
    expect(screen.getByText('farm@test.com')).toBeTruthy();
    expect(screen.getByText('settings.changePassword')).toBeTruthy();
    expect(screen.getByText('settings.language')).toBeTruthy();
    expect(screen.getByText('settings.logout')).toBeTruthy();
  });

  it('goes back to the provider market when there is no previous screen', async () => {
    (getAuth as jest.Mock).mockResolvedValue(providerSession);
    render(<ProfileScreen />);
    await waitFor(() =>
      expect(mockHeader).toHaveBeenLastCalledWith({ provider: true }),
    );

    fireEvent.press(screen.getByTestId('profile-back'));

    expect(router.replace).toHaveBeenCalledWith('/provider/market');
  });

  it('keeps the garden alerts for a client', async () => {
    (getAuth as jest.Mock).mockResolvedValue({
      ...providerSession,
      account_type: 'client',
    });
    render(<ProfileScreen />);

    expect(await screen.findByTestId('account-garden-alerts')).toBeTruthy();
    expect(mockHeader).toHaveBeenLastCalledWith({ provider: false });
    expect(mockGardenPicker).toHaveBeenCalled();
  });

  it('hides the garden alerts switch only when asked', () => {
    const { rerender } = render(<AccountCard />);
    expect(screen.getByTestId('account-garden-alerts')).toBeTruthy();

    rerender(<AccountCard showGardenAlerts={false} />);
    expect(screen.queryByTestId('account-garden-alerts')).toBeNull();
    expect(screen.getByText('settings.notifications')).toBeTruthy();
  });
});
