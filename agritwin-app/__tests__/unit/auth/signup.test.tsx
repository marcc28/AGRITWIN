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
import { signupProvider } from '../../../src/services/api_provider';

import { setAuth } from '../../../src/services/auth';
import { keepLanguageInNewAccount } from '../../../src/services/language';
import { routeAfterAuth } from '../../../src/services/routeAfterAuth';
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
jest.mock('../../../src/services/api_provider', () => ({
  signupProvider: jest.fn(),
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
const mockedSignupProvider = signupProvider as jest.MockedFunction<
  typeof signupProvider
>;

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
const selectProviderAccount = () => {
  fireEvent.press(screen.getByTestId('provider-account-checkbox'));
};

const selectClientProviderAccount = () => {
  fireEvent.press(screen.getByTestId('client-provider-account-checkbox'));
};

const fillProviderAccountStep = (
  password = 'Password123',
  passwordConfirm = password,
) => {
  fireEvent.changeText(screen.getByTestId('signup-username'), 'testprovider');
  fireEvent.changeText(
    screen.getByTestId('signup-email'),
    'PROVIDER@example.com',
  );
  fireEvent.changeText(screen.getByTestId('signup-password'), password);
  fireEvent.changeText(
    screen.getByTestId('signup-password-confirm'),
    passwordConfirm,
  );
  acceptBothPolicies();
};

const goToProviderDetails = () => {
  fireEvent.press(screen.getByTestId('signup-next-step'));
};

const fillProviderDetails = (taxId = '12345678Z') => {
  fireEvent.changeText(screen.getByTestId('provider-tax-id-input'), taxId);
  fireEvent.changeText(
    screen.getByTestId('provider-business-name-input'),
    '  Granja Test  ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-description-input'),
    '  Descripció de prova  ',
  );
};

const goToProviderContact = () => {
  fireEvent.press(screen.getByTestId('signup-next-step'));
};

const fillProviderContact = (phone = '612345678') => {
  fireEvent.changeText(screen.getByTestId('provider-phone-input'), phone);
  fireEvent.changeText(
    screen.getByTestId('provider-address-input'),
    '  Carrer Major 1  ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-postal-code-input'),
    ' 25001 ',
  );
  fireEvent.changeText(screen.getByTestId('provider-city-input'), ' Lleida ');
  fireEvent.changeText(
    screen.getByTestId('provider-province-input'),
    ' Lleida ',
  );
};

const startProviderWizard = (
  accountType: 'provider' | 'client_provider' = 'provider',
) => {
  render(<SignupScreen />);

  if (accountType === 'provider') {
    selectProviderAccount();
  } else {
    selectClientProviderAccount();
  }
};

const prepareValidProviderWizard = (
  accountType: 'provider' | 'client_provider' = 'provider',
) => {
  startProviderWizard(accountType);
  fillProviderAccountStep();
  goToProviderDetails();
  fillProviderDetails();
  goToProviderContact();
  fillProviderContact();
};

describe('SignupScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLogin.mockResolvedValue({
      access_token: 'signup-access',
      refresh_token: 'signup-refresh',
      account_type: 'client',
    } as never);
    mockedSetAuth.mockResolvedValue(undefined);
    mockedKeepLanguage.mockResolvedValue(undefined);
    mockedRouteAfterAuth.mockResolvedValue(undefined);
    mockedSignupProvider.mockResolvedValue({} as never);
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

    it('keeps provider registration inside the signup flow', () => {
      render(<SignupScreen />);
      fireEvent.press(screen.getByTestId('provider-account-checkbox'));
      expect(screen.getByTestId('signup-next-step')).toBeTruthy();
      expect(mockedRouterReplace).not.toHaveBeenCalledWith(
        '/auth/provider_signup',
      );
    });

    it('shows provider details as the next in-place signup step', () => {
      render(<SignupScreen />);
      fillValidSignupForm();
      acceptBothPolicies();
      fireEvent.press(screen.getByTestId('provider-account-checkbox'));
      expect(screen.getByTestId('signup-next-step')).toBeTruthy();
      fireEvent.press(screen.getByText('settings.fieldForm.next'));

      expect(screen.getByTestId('provider-tax-id-input')).toBeTruthy();
      expect(mockedRouterPush).not.toHaveBeenCalledWith(
        '/auth/provider_signup',
      );
      expect(mockedSignup).not.toHaveBeenCalled();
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

      fireEvent.press(screen.getByText('signup.legal.privacy'));

      expect(await screen.findByText('Privacy policy content')).toBeTruthy();
      expect(screen.getByText('signup.legal.version 1.0')).toBeTruthy();
      expect(mockedGetPrivacyPolicy).toHaveBeenCalledTimes(1);
    });

    it('opens the security policy and displays its content', async () => {
      mockedGetSecurityPolicy.mockResolvedValue({
        content: 'Security policy content',
        version: '2.0',
        document_type: 'security_policy',
      });

      render(<SignupScreen />);

      fireEvent.press(screen.getByText('signup.legal.security'));

      expect(await screen.findByText('Security policy content')).toBeTruthy();
      expect(screen.getByText('signup.legal.version 2.0')).toBeTruthy();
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
        await screen.findByText('signup.legal.loadError'),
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

      fireEvent.press(screen.getByText('signup.legal.privacy'));

      expect(await screen.findByText('Privacy policy content')).toBeTruthy();

      fireEvent.press(screen.getByText('signup.legal.close'));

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
describe('provider signup wizard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLogin.mockResolvedValue({
      access_token: 'signup-access',
      refresh_token: 'signup-refresh',
      account_type: 'client',
    } as never);
    mockedSetAuth.mockResolvedValue(undefined);
    mockedKeepLanguage.mockResolvedValue(undefined);
    mockedRouteAfterAuth.mockResolvedValue(undefined);
    mockedSignupProvider.mockResolvedValue({} as never);
  });

  it('shows the provider wizard when provider account is selected', () => {
    startProviderWizard();

    expect(screen.getByTestId('signup-next-step')).toBeTruthy();
    expect(screen.getByTestId('signup-username')).toBeTruthy();
  });

  it('shows the client-provider wizard', () => {
    startProviderWizard('client_provider');

    expect(screen.getByTestId('signup-next-step')).toBeTruthy();
    expect(
      screen.getByTestId('client-provider-account-checkbox').props
        .accessibilityState,
    ).toMatchObject({ checked: true });
  });

  it('toggles provider selection off', () => {
    render(<SignupScreen />);

    selectProviderAccount();
    selectProviderAccount();

    expect(screen.getByTestId('signup-button')).toBeTruthy();
  });

  it('toggles client-provider selection off', () => {
    render(<SignupScreen />);

    selectClientProviderAccount();
    selectClientProviderAccount();

    expect(screen.getByTestId('signup-button')).toBeTruthy();
  });

  it('shows provider account information on press', () => {
    render(<SignupScreen />);

    fireEvent.press(screen.getByTestId('provider-account-type-info'));

    expect(
      screen.getByText('providerSignup.accountType.providerInfoTitle'),
    ).toBeTruthy();

    expect(
      screen.getByText('providerSignup.accountType.providerInfo'),
    ).toBeTruthy();
  });

  it('hides provider account information when pressed again', () => {
    render(<SignupScreen />);

    const infoButton = screen.getByTestId('provider-account-type-info');

    fireEvent.press(infoButton);
    expect(
      screen.getByText('providerSignup.accountType.providerInfoTitle'),
    ).toBeTruthy();

    fireEvent.press(infoButton);

    expect(
      screen.queryByText('providerSignup.accountType.providerInfoTitle'),
    ).toBeNull();
  });

  it('shows client-provider information on hover', () => {
    render(<SignupScreen />);

    const infoButton = screen.getByTestId('client-provider-account-type-info');

    fireEvent(infoButton, 'hoverIn');

    expect(
      screen.getByText('providerSignup.accountType.clientProviderInfoTitle'),
    ).toBeTruthy();

    fireEvent(infoButton, 'hoverOut');

    expect(
      screen.queryByText('providerSignup.accountType.clientProviderInfoTitle'),
    ).toBeNull();
  });

  it('shows provider information on hover', () => {
    render(<SignupScreen />);

    const infoButton = screen.getByTestId('provider-account-type-info');

    fireEvent(infoButton, 'hoverIn');

    expect(
      screen.getByText('providerSignup.accountType.providerInfoTitle'),
    ).toBeTruthy();

    fireEvent(infoButton, 'hoverOut');

    expect(
      screen.queryByText('providerSignup.accountType.providerInfoTitle'),
    ).toBeNull();
  });

  it('does not advance when the provider account fields are empty', async () => {
    startProviderWizard();

    goToProviderDetails();

    expect(await screen.findByTestId('signup-error')).toBeTruthy();
    expect(screen.getByTestId('signup-username')).toBeTruthy();
  });

  it('does not advance when the provider password is shorter than 8 characters', async () => {
    startProviderWizard();

    fillProviderAccountStep('Short1', 'Short1');
    goToProviderDetails();

    expect(
      await screen.findByText('providerSignup.errors.passwordMinLength'),
    ).toBeTruthy();

    expect(screen.getByTestId('signup-username')).toBeTruthy();
  });

  it('does not advance when the provider passwords do not match', async () => {
    startProviderWizard();

    fillProviderAccountStep('Password123', 'Different123');
    goToProviderDetails();

    expect(
      await screen.findByText('signup.errors.passwordMismatch'),
    ).toBeTruthy();
  });

  it('does not advance when legal acceptance is missing', async () => {
    startProviderWizard();

    fireEvent.changeText(screen.getByTestId('signup-username'), 'testprovider');
    fireEvent.changeText(
      screen.getByTestId('signup-email'),
      'test@example.com',
    );
    fireEvent.changeText(screen.getByTestId('signup-password'), 'Password123');
    fireEvent.changeText(
      screen.getByTestId('signup-password-confirm'),
      'Password123',
    );

    goToProviderDetails();

    expect(await screen.findByText('signup.errors.legalRequired')).toBeTruthy();
  });

  it('does not advance when the tax ID is empty', async () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();

    goToProviderContact();

    expect(
      await screen.findByText('providerSignup.errors.requiredFields'),
    ).toBeTruthy();

    expect(screen.getByTestId('provider-tax-id-input')).toBeTruthy();
  });

  it('clears a provider error when a provider field changes', async () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();
    goToProviderContact();

    expect(await screen.findByTestId('signup-error')).toBeTruthy();

    fireEvent.changeText(
      screen.getByTestId('provider-tax-id-input'),
      '12345678Z',
    );

    await waitFor(() => {
      expect(screen.queryByTestId('signup-error')).toBeNull();
    });
  });

  it('moves backwards from provider details to account details', () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();

    fireEvent.press(screen.getByTestId('signup-previous-step'));

    expect(screen.getByTestId('signup-username')).toBeTruthy();
    expect(screen.getByTestId('signup-next-step')).toBeTruthy();
  });

  it('moves backwards from contact details to provider details', () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();
    fillProviderDetails();
    goToProviderContact();

    fireEvent.press(screen.getByTestId('signup-previous-step'));

    expect(screen.getByTestId('provider-tax-id-input')).toBeTruthy();
  });

  it('sanitizes phone, postal code, city and province inputs', () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();
    fillProviderDetails();
    goToProviderContact();

    const phoneInput = screen.getByTestId('provider-phone-input');
    const postalInput = screen.getByTestId('provider-postal-code-input');
    const cityInput = screen.getByTestId('provider-city-input');
    const provinceInput = screen.getByTestId('provider-province-input');

    fireEvent.changeText(phoneInput, '612abc345678901234');
    expect(phoneInput.props.value).toBe('61234567890123');

    fireEvent.changeText(postalInput, '   25001');
    expect(postalInput.props.value).toBe('25001');

    fireEvent.changeText(cityInput, 'L'.repeat(110));
    expect(cityInput.props.value).toHaveLength(100);

    fireEvent.changeText(provinceInput, 'P'.repeat(110));
    expect(provinceInput.props.value).toHaveLength(100);
  });

  it('does not submit when contact fields are empty', async () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();
    fillProviderDetails();
    goToProviderContact();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(
      await screen.findByText('providerSignup.errors.requiredFields'),
    ).toBeTruthy();

    expect(mockedSignupProvider).not.toHaveBeenCalled();
  });

  it('does not submit when the phone number is invalid', async () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();
    fillProviderDetails();
    goToProviderContact();
    fillProviderContact('12345');

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(
      await screen.findByText('providerSignup.errors.phoneLength'),
    ).toBeTruthy();

    expect(mockedSignupProvider).not.toHaveBeenCalled();
  });

  it('submits provider registration with normalized data', async () => {
    mockedSignupProvider.mockResolvedValue({} as never);

    prepareValidProviderWizard();

    // Sobreescrivim el NIF amb espais i guionets per provar-ne la normalització.
    fireEvent.press(screen.getByTestId('signup-previous-step'));
    fireEvent.changeText(
      screen.getByTestId('provider-tax-id-input'),
      '  ab-123456  ',
    );
    goToProviderContact();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() => {
      expect(mockedSignupProvider).toHaveBeenCalledTimes(1);
    });

    expect(mockedSignupProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'testprovider',
        email: 'provider@example.com',
        password: 'Password123',
        password_conf: 'Password123',
        account_type: 'provider',
        privacy_terms_accepted: true,
        security_terms_accepted: true,
        tax_id: 'AB123456',
        business_name: 'Granja Test',
        description: 'Descripció de prova',
        phone: '612345678',
        address: 'Carrer Major 1',
        postal_code: '25001',
        city: 'Lleida',
        province: 'Lleida',
      }),
    );

    await waitFor(() => {
      expect(mockedRouteAfterAuth).toHaveBeenCalledTimes(1);
    });
  });

  it('submits a client-provider account', async () => {
    mockedSignupProvider.mockResolvedValue({} as never);

    prepareValidProviderWizard('client_provider');

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() => {
      expect(mockedSignupProvider).toHaveBeenCalledWith(
        expect.objectContaining({
          account_type: 'client_provider',
        }),
      );
    });
  });

  it('does not leave provider details without a business name', async () => {
    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();

    fireEvent.changeText(
      screen.getByTestId('provider-tax-id-input'),
      '12345678Z',
    );
    fireEvent.changeText(
      screen.getByTestId('provider-business-name-input'),
      '   ',
    );

    goToProviderContact();

    expect(
      await screen.findByText('providerSignup.errors.requiredFields'),
    ).toBeTruthy();
    expect(screen.getByTestId('provider-business-name-input')).toBeTruthy();
    expect(screen.queryByTestId('provider-phone-input')).toBeNull();
    expect(mockedSignupProvider).not.toHaveBeenCalled();
  });

  it('sends null for optional business fields when they are empty', async () => {
    mockedSignupProvider.mockResolvedValue({} as never);

    startProviderWizard();

    fillProviderAccountStep();
    goToProviderDetails();

    fireEvent.changeText(
      screen.getByTestId('provider-tax-id-input'),
      '12345678Z',
    );
    fireEvent.changeText(
      screen.getByTestId('provider-business-name-input'),
      'Granja Test',
    );

    goToProviderContact();
    fillProviderContact();
    fireEvent.changeText(screen.getByTestId('provider-city-input'), '');

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() => {
      expect(mockedSignupProvider).toHaveBeenCalledWith(
        expect.objectContaining({
          business_name: 'Granja Test',
          description: null,
          city: null,
        }),
      );
    });
  });

  it('shows an error when provider registration fails with an Error', async () => {
    mockedSignupProvider.mockRejectedValue(
      new Error('Provider registration failed'),
    );

    prepareValidProviderWizard();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(
      await screen.findByText('Provider registration failed'),
    ).toBeTruthy();
  });

  it('shows the fallback when provider registration fails with a non-Error', async () => {
    mockedSignupProvider.mockRejectedValue('network failure');

    prepareValidProviderWizard();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(
      await screen.findByText('providerSignup.errors.createFailed'),
    ).toBeTruthy();
  });

  it.each([
    ['PASSWORDS_DO_NOT_MATCH', 'providerSignup.errors.passwordMismatch'],
    ['PRIVACY_TERMS_REQUIRED', 'providerSignup.errors.legalRequired'],
    ['SECURITY_TERMS_REQUIRED', 'providerSignup.errors.legalRequired'],
    ['TAX_ID_INVALID', 'providerSignup.errors.taxIdInvalid'],
    ['EMAIL_ALREADY_REGISTERED', 'providerSignup.errors.emailTaken'],
    ['USERNAME_ALREADY_REGISTERED', 'providerSignup.errors.usernameTaken'],
    ['TAX_ID_ALREADY_REGISTERED', 'providerSignup.errors.taxIdTaken'],
    ['REGISTRATION_CONFLICT', 'providerSignup.errors.registrationConflict'],
  ])(
    'maps provider API error %s to its translation key',
    async (apiError, expectedTranslation) => {
      mockedSignupProvider.mockRejectedValue(new Error(apiError));

      prepareValidProviderWizard();

      fireEvent.press(screen.getByTestId('provider-signup-button'));

      expect(await screen.findByText(expectedTranslation)).toBeTruthy();
    },
  );

  it('shows an error when automatic login after provider signup fails', async () => {
    mockedSignupProvider.mockResolvedValue({} as never);
    mockedLogin.mockRejectedValue(new Error('Provider login failed'));

    prepareValidProviderWizard();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(await screen.findByText('Provider login failed')).toBeTruthy();

    expect(mockedSetAuth).not.toHaveBeenCalled();
    expect(mockedRouteAfterAuth).not.toHaveBeenCalled();
  });

  it('shows the loading indicator while provider signup is pending', async () => {
    let resolveSignup!: (value: never) => void;

    mockedSignupProvider.mockReturnValue(
      new Promise((resolve) => {
        resolveSignup = resolve;
      }) as never,
    );

    prepareValidProviderWizard();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(screen.getByTestId('provider-signup-button')).toBeTruthy();

    await waitFor(() => {
      expect(mockedSignupProvider).toHaveBeenCalledTimes(1);
    });

    resolveSignup({} as never);

    await waitFor(() => {
      expect(mockedRouteAfterAuth).toHaveBeenCalledTimes(1);
    });
  });

  it('opens and closes the legal modal from the provider wizard', async () => {
    mockedGetPrivacyPolicy.mockResolvedValue({
      content: 'Provider privacy content',
      version: '3.0',
      document_type: 'privacy_policy',
    });

    startProviderWizard();

    fireEvent.press(screen.getByTestId('privacy-checkbox-open'));

    expect(await screen.findByText('Provider privacy content')).toBeTruthy();

    fireEvent.press(screen.getByText('signup.legal.close'));

    await waitFor(() => {
      expect(screen.queryByText('Provider privacy content')).toBeNull();
    });
  });

  it('does not navigate to login while loading', async () => {
    let resolveSignup!: (value: never) => void;

    mockedSignupProvider.mockReturnValue(
      new Promise((resolve) => {
        resolveSignup = resolve;
      }) as never,
    );

    prepareValidProviderWizard();

    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() => {
      expect(mockedSignupProvider).toHaveBeenCalledTimes(1);
    });

    fireEvent.press(screen.getByTestId('login-button'));

    expect(mockedRouterPush).not.toHaveBeenCalled();

    resolveSignup({} as never);

    await waitFor(() => {
      expect(mockedRouteAfterAuth).toHaveBeenCalledTimes(1);
    });
  });
});
