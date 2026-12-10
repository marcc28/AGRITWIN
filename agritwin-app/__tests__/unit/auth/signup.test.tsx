import React from 'react';

import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router } from 'expo-router';

import {
  signup,
  getPrivacyPolicy,
  getSecurityPolicy,
  login,
} from '../../../src/services/api';
import { setAuth } from '../../../src/services/auth';
import { keepLanguageInNewAccount } from '../../../src/services/language';
import { routeAfterAuth } from '../../../src/services/routeAfterAuth';
import {
  clearProviderSignupDraft,
  getProviderSignupDraft,
} from '../../../src/services/providerSignupDraft';

import SignupScreen from '../../../src/app/auth/signup';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
  },
}));

jest.mock('../../../src/services/api', () => ({
  signup: jest.fn(),
  getPrivacyPolicy: jest.fn(),
  getSecurityPolicy: jest.fn(),
  login: jest.fn(),
}));

jest.mock('../../../src/services/auth', () => ({ setAuth: jest.fn() }));
jest.mock('../../../src/services/language', () => ({
  keepLanguageInNewAccount: jest.fn(),
}));
jest.mock('../../../src/services/routeAfterAuth', () => ({
  routeAfterAuth: jest.fn(),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      changeLanguage: jest.fn(),
    },
  }),
}));

jest.mock('../../../src/components/Alert', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View, Text } =
    jest.requireActual<typeof import('react-native')>('react-native');

  return function Alert({
    title,
    children,
  }: {
    title: string;
    children: React.ReactNode;
  }) {
    return (
      <View>
        <Text>{title}</Text>
        <Text>{children}</Text>
      </View>
    );
  };
});

jest.mock('../../../assets/images/google.png', () => 'google.png');
jest.mock('../../../assets/images/instagram.png', () => 'instagram.png');
jest.mock('../../../assets/images/twitter.png', () => 'twitter.png');

const mockedSignup = signup as jest.MockedFunction<typeof signup>;

const mockedGetPrivacyPolicy = getPrivacyPolicy as jest.MockedFunction<
  typeof getPrivacyPolicy
>;

const mockedGetSecurityPolicy = getSecurityPolicy as jest.MockedFunction<
  typeof getSecurityPolicy
>;

const mockedRouterPush = router.push as jest.MockedFunction<typeof router.push>;
const mockedRouterReplace = router.replace as jest.MockedFunction<
  typeof router.replace
>;
const mockedLogin = login as jest.MockedFunction<typeof login>;
const mockedSetAuth = setAuth as jest.MockedFunction<typeof setAuth>;
const mockedKeepLanguage = keepLanguageInNewAccount as jest.MockedFunction<
  typeof keepLanguageInNewAccount
>;
const mockedRouteAfterAuth = routeAfterAuth as jest.MockedFunction<
  typeof routeAfterAuth
>;

const getLegalCheckbox = () => screen.getByTestId('legal-checkbox');

const setCheckbox = (
  checkbox: ReturnType<typeof screen.getByTestId>,
  checked: boolean,
) => {
  const currentValue = checkbox.props.accessibilityState?.checked ?? false;

  if (currentValue !== checked) {
    fireEvent.press(checkbox);
  }
};

const acceptBothPolicies = () => {
  setCheckbox(getLegalCheckbox(), true);
};

const fillValidSignupForm = () => {
  fireEvent.changeText(screen.getByTestId('signup-username'), 'testuser');
  fireEvent.changeText(screen.getByTestId('signup-email'), 'test@example.com');
  fireEvent.changeText(screen.getByTestId('signup-password'), 'Password123');
  fireEvent.changeText(
    screen.getByTestId('signup-password-confirm'),
    'Password123',
  );
};

describe('SignupScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearProviderSignupDraft();
    mockedLogin.mockResolvedValue({
      access_token: 'signup-access',
      refresh_token: 'signup-refresh',
      account_type: 'client',
    } as never);
    mockedSetAuth.mockResolvedValue(undefined);
    mockedKeepLanguage.mockResolvedValue(undefined);
    mockedRouteAfterAuth.mockResolvedValue(undefined);
  });

  describe('rendering', () => {
    it('renders the signup screen correctly', () => {
      render(<SignupScreen />);

      expect(screen.getByText('AgriTwin')).toBeTruthy();
      expect(screen.getByTestId('signup-title')).toBeTruthy();
      expect(screen.getByTestId('signup-username')).toBeTruthy();
      expect(screen.getByTestId('signup-password')).toBeTruthy();
      expect(screen.getByTestId('signup-password-confirm')).toBeTruthy();
      expect(screen.getByTestId('signup-email')).toBeTruthy();

      expect(getLegalCheckbox()).toBeTruthy();

      expect(screen.getByTestId('login-button')).toBeTruthy();
      expect(screen.getByTestId('signup-button')).toBeTruthy();
    });
  });

  describe('form validation', () => {
    it('shows an error when fields are empty', async () => {
      render(<SignupScreen />);

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByTestId('signup-error')).toBeTruthy();
      expect(mockedSignup).not.toHaveBeenCalled();
    });

    it('shows an error when passwords do not match', async () => {
      render(<SignupScreen />);

      fireEvent.changeText(screen.getByTestId('signup-username'), 'testuser');
      fireEvent.changeText(
        screen.getByTestId('signup-email'),
        'test@example.com',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-password'),
        'Password123',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-password-confirm'),
        'DifferentPassword',
      );

      acceptBothPolicies();

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByTestId('signup-error')).toBeTruthy();
      expect(mockedSignup).not.toHaveBeenCalled();
    });

    it('requires both legal policies to be accepted', async () => {
      render(<SignupScreen />);

      fillValidSignupForm();

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByTestId('signup-error')).toBeTruthy();
      expect(mockedSignup).not.toHaveBeenCalled();
    });

    it('rejects an invalid email', async () => {
      render(<SignupScreen />);

      fireEvent.changeText(screen.getByTestId('signup-username'), 'testuser');
      fireEvent.changeText(screen.getByTestId('signup-email'), 'invalid-email');
      fireEvent.changeText(
        screen.getByTestId('signup-password'),
        'Password123',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-password-confirm'),
        'Password123',
      );

      acceptBothPolicies();

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByTestId('signup-error')).toBeTruthy();
      expect(mockedSignup).not.toHaveBeenCalled();
    });
  });

  describe('successful signup', () => {
    it('calls signup with the correct data', async () => {
      mockedSignup.mockResolvedValue({
        id: 1,
        username: 'testuser',
        email: 'test@example.com',
        password: 'Password123',
      } as never);

      render(<SignupScreen />);

      fireEvent.changeText(
        screen.getByTestId('signup-username'),
        '  testuser  ',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-email'),
        '  test@example.com  ',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-password'),
        'Password123',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-password-confirm'),
        'Password123',
      );

      acceptBothPolicies();

      fireEvent.press(screen.getByTestId('signup-button'));

      await waitFor(() => {
        expect(mockedSignup).toHaveBeenCalledTimes(1);
      });

      expect(mockedSignup).toHaveBeenCalledWith(
        'testuser',
        'test@example.com',
        'Password123',
        'Password123',
        true,
        true,
      );
    });

    it('shows the success message after signup', async () => {
      mockedSignup.mockResolvedValue({
        id: 1,
        username: 'testuser',
        email: 'test@example.com',
      } as never);

      render(<SignupScreen />);

      fillValidSignupForm();
      acceptBothPolicies();

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByTestId('signup-success-message')).toBeTruthy();
    });

    it('keeps the success message visible after successful signup', async () => {
      mockedSignup.mockResolvedValue({
        id: 1,
        username: 'testuser',
        email: 'test@example.com',
      } as never);

      render(<SignupScreen />);

      fillValidSignupForm();
      acceptBothPolicies();

      fireEvent.press(screen.getByTestId('signup-button'));

      await waitFor(() => {
        expect(screen.getByTestId('signup-success-message')).toBeTruthy();
      });
      expect(mockedRouterPush).not.toHaveBeenCalled();
    });

    it('logs the new user in, stores the session and routes into the app', async () => {
      mockedSignup.mockResolvedValue({} as never);
      render(<SignupScreen />);

      fillValidSignupForm();
      acceptBothPolicies();
      fireEvent.press(screen.getByTestId('signup-button'));

      await waitFor(() =>
        expect(mockedRouteAfterAuth).toHaveBeenCalledTimes(1),
      );
      expect(mockedLogin).toHaveBeenCalledWith('testuser', 'Password123');
      expect(mockedSetAuth).toHaveBeenCalledWith(
        'testuser',
        'signup-access',
        'signup-refresh',
        'client',
      );
      expect(mockedKeepLanguage).toHaveBeenCalledTimes(1);
    });

    it('shows an error when the automatic login after signup fails', async () => {
      mockedSignup.mockResolvedValue({} as never);
      mockedLogin.mockRejectedValue(new Error('Automatic login failed'));
      render(<SignupScreen />);

      fillValidSignupForm();
      acceptBothPolicies();
      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByText('Automatic login failed')).toBeTruthy();
      expect(mockedSetAuth).not.toHaveBeenCalled();
      expect(mockedRouteAfterAuth).not.toHaveBeenCalled();
    });
  });

  describe('signup errors', () => {
    it('shows the API error message when signup fails', async () => {
      mockedSignup.mockRejectedValue(new Error('Aquest usuari ja existeix'));

      render(<SignupScreen />);

      fillValidSignupForm();
      fireEvent.changeText(
        screen.getByTestId('signup-username'),
        'existinguser',
      );
      fireEvent.changeText(
        screen.getByTestId('signup-email'),
        'existing@example.com',
      );

      acceptBothPolicies();

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByText('Aquest usuari ja existeix')).toBeTruthy();

      expect(mockedRouterPush).not.toHaveBeenCalled();
    });
  });

  describe('navigation', () => {
    it('navigates to login when Log In is pressed', () => {
      render(<SignupScreen />);

      fireEvent.press(screen.getByTestId('login-button'));

      expect(mockedRouterPush).toHaveBeenCalledWith('/auth/login');
    });

    it('toggles the provider account selection', () => {
      render(<SignupScreen />);
      fireEvent.press(screen.getByTestId('provider-account-checkbox'));
      expect(
        screen.getByTestId('provider-account-checkbox').props
          .accessibilityState,
      ).toMatchObject({ checked: true });
    });

    it('keeps the direct provider registration link working', () => {
      render(<SignupScreen />);
      fireEvent.press(screen.getByTestId('provider-login-link'));
      expect(mockedRouterReplace).toHaveBeenCalledWith('/auth/provider_signup');
    });

    it('sends provider selections to the provider form with the first-step data', async () => {
      render(<SignupScreen />);
      fillValidSignupForm();
      acceptBothPolicies();
      fireEvent.press(screen.getByTestId('provider-account-checkbox'));
      fireEvent.press(screen.getByTestId('signup-button'));

      await waitFor(() =>
        expect(mockedRouterPush).toHaveBeenCalledWith('/auth/provider_signup'),
      );
      expect(mockedSignup).not.toHaveBeenCalled();
      expect(getProviderSignupDraft()).toEqual({
        username: 'testuser',
        email: 'test@example.com',
        password: 'Password123',
        passwordConf: 'Password123',
        privacyAccepted: true,
        securityAccepted: true,
      });
    });

    it('keeps client registration on the normal signup endpoint', async () => {
      mockedSignup.mockResolvedValue({} as never);
      render(<SignupScreen />);
      fillValidSignupForm();
      acceptBothPolicies();
      fireEvent.press(screen.getByTestId('signup-button'));

      await waitFor(() => expect(mockedSignup).toHaveBeenCalledTimes(1));
      expect(mockedRouterPush).not.toHaveBeenCalledWith(
        '/auth/provider_signup',
      );
      expect(getProviderSignupDraft()).toBeNull();
    });
  });

  describe('legal documents', () => {
    it('opens the privacy policy and displays its content', async () => {
      mockedGetPrivacyPolicy.mockResolvedValue({
        content: 'Privacy policy content',
        version: '1.0',
        document_type: 'privacy_policy',
      });

      render(<SignupScreen />);

      fireEvent.press(screen.getByText('Privacy Notice'));

      expect(await screen.findByText('Privacy policy content')).toBeTruthy();
      expect(screen.getByText('Version 1.0')).toBeTruthy();
      expect(mockedGetPrivacyPolicy).toHaveBeenCalledTimes(1);
    });

    it('opens the security policy and displays its content', async () => {
      mockedGetSecurityPolicy.mockResolvedValue({
        content: 'Security policy content',
        version: '2.0',
        document_type: 'security_policy',
      });

      render(<SignupScreen />);

      fireEvent.press(screen.getByText('Security Policy'));

      expect(await screen.findByText('Security policy content')).toBeTruthy();
      expect(screen.getByText('Version 2.0')).toBeTruthy();
      expect(mockedGetSecurityPolicy).toHaveBeenCalledTimes(1);
    });

    it('shows a generic message when loading a legal document rejects without an Error', async () => {
      mockedGetPrivacyPolicy.mockRejectedValue('document unavailable');
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      render(<SignupScreen />);
      fireEvent.press(screen.getByTestId('privacy-checkbox-open'));

      expect(
        await screen.findByText('No s’ha pogut carregar el document'),
      ).toBeTruthy();
      consoleErrorSpy.mockRestore();
    });

    it('shows an error when the privacy policy cannot be loaded', async () => {
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      mockedGetPrivacyPolicy.mockRejectedValue(
        new Error('Error carregant Privacy Policy'),
      );

      render(<SignupScreen />);

      fireEvent.press(screen.getByTestId('privacy-checkbox-open'));

      expect(
        await screen.findByText('Error carregant Privacy Policy'),
      ).toBeTruthy();

      expect(mockedGetPrivacyPolicy).toHaveBeenCalledTimes(1);

      consoleErrorSpy.mockRestore();
    });

    it('closes the legal modal', async () => {
      mockedGetPrivacyPolicy.mockResolvedValue({
        content: 'Privacy policy content',
        version: '1.0',
        document_type: 'privacy_policy',
      });

      render(<SignupScreen />);

      fireEvent.press(screen.getByText('Privacy Notice'));

      expect(await screen.findByText('Privacy policy content')).toBeTruthy();

      fireEvent.press(screen.getByText('Tancar'));

      await waitFor(() => {
        expect(screen.queryByText('Privacy policy content')).toBeNull();
      });
    });
  });

  describe('input behaviour', () => {
    it('clears an error when the user starts typing', async () => {
      render(<SignupScreen />);

      fireEvent.press(screen.getByTestId('signup-button'));

      expect(await screen.findByTestId('signup-error')).toBeTruthy();

      fireEvent.changeText(screen.getByTestId('signup-username'), 'testuser');

      await waitFor(() => {
        expect(screen.queryByTestId('signup-error')).toBeNull();
      });
    });

    it('allows the legal checkbox to be toggled', () => {
      render(<SignupScreen />);

      fireEvent.press(getLegalCheckbox());

      expect(getLegalCheckbox().props.accessibilityState).toMatchObject({
        checked: true,
      });

      fireEvent.press(getLegalCheckbox());

      expect(getLegalCheckbox().props.accessibilityState).toMatchObject({
        checked: false,
      });
    });

    it.each([
      ['signup-email', 'test@example.com'],
      ['signup-password', 'Password123'],
      ['signup-password-confirm', 'Password123'],
    ])('clears an error when %s changes', async (testId, value) => {
      render(<SignupScreen />);
      fireEvent.press(screen.getByTestId('signup-button'));
      expect(await screen.findByTestId('signup-error')).toBeTruthy();
      fireEvent.changeText(screen.getByTestId(testId), value);
      await waitFor(() =>
        expect(screen.queryByTestId('signup-error')).toBeNull(),
      );
    });

    it('uses the fallback when the signup flow throws a non-Error value', async () => {
      mockedSignup.mockRejectedValue('network failure');
      render(<SignupScreen />);
      fillValidSignupForm();
      acceptBothPolicies();
      fireEvent.press(screen.getByTestId('signup-button'));

      expect(
        await screen.findByText('signup.errors.createFailed'),
      ).toBeTruthy();
    });
  });
});
