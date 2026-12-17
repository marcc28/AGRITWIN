import React from 'react';

import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import SocialSignupScreen from '../../../src/app/auth/social-signup';
import { completeSocialSignup } from '../../../src/services/api_oauth';
import { setAuth } from '../../../src/services/auth';
import { keepLanguageInNewAccount } from '../../../src/services/language';
import { routeAfterAuth } from '../../../src/services/routeAfterAuth';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('../../../src/services/api', () => ({
  getPrivacyPolicy: jest.fn(),
  getSecurityPolicy: jest.fn(),
}));

jest.mock('../../../src/services/api_oauth', () => ({
  completeSocialSignup: jest.fn(),
}));

jest.mock('../../../src/services/auth', () => ({
  setAuth: jest.fn(),
}));

jest.mock('../../../src/services/language', () => ({
  keepLanguageInNewAccount: jest.fn(),
}));

jest.mock('../../../src/services/routeAfterAuth', () => ({
  routeAfterAuth: jest.fn(),
}));

const mockedComplete = completeSocialSignup as jest.MockedFunction<
  typeof completeSocialSignup
>;

describe('SocialSignupScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useLocalSearchParams as jest.Mock).mockReturnValue({
      signupToken: 'ticket',
      email: 'cinta@test.com',
      name: 'Cinta',
      provider: 'Google',
    });
  });

  it('has a visible way back to the login', () => {
    render(<SocialSignupScreen />);

    expect(screen.getByText('signup.alreadyHaveAccount')).toBeTruthy();
    fireEvent.press(screen.getByTestId('social-signup-login'));

    expect(router.replace).toHaveBeenCalledWith('/auth/login');
  });

  it('keeps the language of the app in the new account', async () => {
    mockedComplete.mockResolvedValue({
      access_token: 'access',
      refresh_token: 'refresh',
    } as never);
    const order: string[] = [];
    (setAuth as jest.Mock).mockImplementation(async () => {
      order.push('auth');
    });
    (keepLanguageInNewAccount as jest.Mock).mockImplementation(async () => {
      order.push('language');
    });
    (routeAfterAuth as jest.Mock).mockImplementation(async () => {
      order.push('route');
    });

    render(<SocialSignupScreen />);
    fireEvent.changeText(
      screen.getByPlaceholderText('signup.username'),
      'cinta',
    );
    for (const checkbox of screen.getAllByRole('checkbox')) {
      fireEvent.press(checkbox);
    }
    fireEvent.press(screen.getByText('signup.signUp'));

    await waitFor(() => expect(routeAfterAuth).toHaveBeenCalled());
    expect(order).toEqual(['auth', 'language', 'route']);
  });
});
