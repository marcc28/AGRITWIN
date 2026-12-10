import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router } from 'expo-router';

import ProviderSignupScreen from '../../../src/app/auth/provider_signup';
import {
  getPrivacyPolicy,
  getSecurityPolicy,
  login,
} from '../../../src/services/api';
import { signupProvider } from '../../../src/services/api_provider';
import { setAuth } from '../../../src/services/auth';
import { keepLanguageInNewAccount } from '../../../src/services/language';
import { routeAfterAuth } from '../../../src/services/routeAfterAuth';
import {
  clearProviderSignupDraft,
  setProviderSignupDraft,
} from '../../../src/services/providerSignupDraft';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn() },
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('../../../src/services/api', () => ({
  getPrivacyPolicy: jest.fn(),
  getSecurityPolicy: jest.fn(),
  login: jest.fn(),
}));

jest.mock('../../../src/services/api_provider', () => ({
  signupProvider: jest.fn(),
}));

jest.mock('../../../src/services/auth', () => ({ setAuth: jest.fn() }));
jest.mock('../../../src/services/language', () => ({
  keepLanguageInNewAccount: jest.fn(),
}));
jest.mock('../../../src/services/routeAfterAuth', () => ({
  routeAfterAuth: jest.fn(),
}));

jest.mock('../../../src/components/Alert', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View, Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return function MockAlert({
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

jest.mock('../../../src/components/LegalDocumentContent', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return ({ content }: { content: string }) => <Text>{content}</Text>;
});

const mockedSignupProvider = signupProvider as jest.MockedFunction<
  typeof signupProvider
>;
const mockedLogin = login as jest.MockedFunction<typeof login>;
const mockedSetAuth = setAuth as jest.MockedFunction<typeof setAuth>;
const mockedKeepLanguage = keepLanguageInNewAccount as jest.MockedFunction<
  typeof keepLanguageInNewAccount
>;
const mockedRouteAfterAuth = routeAfterAuth as jest.MockedFunction<
  typeof routeAfterAuth
>;

const goToNextStep = () => {
  fireEvent.press(screen.getByText('settings.fieldForm.next'));
};

const fillAccountStep = () => {
  fireEvent.changeText(
    screen.getByTestId('provider-username-input'),
    '  proveidor_test  ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-email-input'),
    ' TEST@EXAMPLE.COM ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-password-input'),
    'Test123456!',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-password-confirm-input'),
    'Test123456!',
  );
  fireEvent.press(screen.getByTestId('legal-checkbox'));
  goToNextStep();
};

const fillProviderStep = () => {
  fireEvent.changeText(
    screen.getByTestId('provider-tax-id-input'),
    ' 12345678-l ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-business-name-input'),
    ' Explotació Test ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-description-input'),
    ' Fruita i verdura ',
  );
  goToNextStep();
};

const fillContactStep = (phone = '600123456') => {
  fireEvent.changeText(screen.getByTestId('provider-phone-input'), phone);
  fireEvent.changeText(
    screen.getByTestId('provider-address-input'),
    ' Tàrrega, Lleida ',
  );
  fireEvent.changeText(
    screen.getByTestId('provider-postal-code-input'),
    '25300',
  );
  fireEvent.changeText(screen.getByTestId('provider-city-input'), 'Tàrrega');
  fireEvent.changeText(screen.getByTestId('provider-province-input'), 'Lleida');
};

const fillForm = (phone = '600123456') => {
  fillAccountStep();
  fillProviderStep();
  fillContactStep(phone);
  goToNextStep();
};

describe('ProviderSignupScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearProviderSignupDraft();
    mockedSignupProvider.mockResolvedValue({} as never);
    mockedLogin.mockResolvedValue({
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      account_type: 'provider',
    } as never);
    mockedSetAuth.mockResolvedValue(undefined);
    mockedKeepLanguage.mockResolvedValue(undefined);
    mockedRouteAfterAuth.mockResolvedValue(undefined);
  });

  it('renders the account step and returns to the initial signup form', () => {
    render(<ProviderSignupScreen />);

    expect(screen.getByTestId('provider-username-input')).toBeTruthy();
    expect(screen.queryByTestId('provider-tax-id-input')).toBeNull();
    expect(screen.getByText('settings.fieldForm.next')).toBeTruthy();

    fireEvent.press(screen.getByTestId('provider-back-to-signup'));
    expect(router.replace).toHaveBeenCalledWith('/auth/signup');
  });

  it('shows account type information for provider and client-provider roles', () => {
    render(<ProviderSignupScreen />);
    fillForm();

    fireEvent.press(screen.getByTestId('provider-account-type-info'));
    expect(screen.getByTestId('provider-account-type-popover')).toBeTruthy();
    expect(
      screen.getByText('providerSignup.accountType.providerInfo'),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('also-client-checkbox'));
    expect(
      screen.getByText('providerSignup.accountType.clientProviderInfo'),
    ).toBeTruthy();
  });

  it('opens the account information popover on hover and on touch', () => {
    render(<ProviderSignupScreen />);
    fillForm();
    const infoButton = screen.getByTestId('provider-account-type-info');

    fireEvent(infoButton, 'hoverIn');
    expect(screen.getByTestId('provider-account-type-popover')).toBeTruthy();
    fireEvent(infoButton, 'hoverOut');
    expect(screen.queryByTestId('provider-account-type-popover')).toBeNull();

    fireEvent.press(infoButton);
    expect(screen.getByTestId('provider-account-type-popover')).toBeTruthy();
  });

  it('validates the phone length before calling the registration API', async () => {
    render(<ProviderSignupScreen />);
    fillAccountStep();
    fillProviderStep();
    fillContactStep('60012345');
    goToNextStep();

    expect(
      await screen.findByText('providerSignup.errors.phoneLength'),
    ).toBeTruthy();
    expect(mockedSignupProvider).not.toHaveBeenCalled();
  });

  it('posts normalized provider data and completes login/session setup', async () => {
    render(<ProviderSignupScreen />);
    fillForm();
    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() =>
      expect(mockedSignupProvider).toHaveBeenCalledWith({
        username: 'proveidor_test',
        email: 'test@example.com',
        password: 'Test123456!',
        password_conf: 'Test123456!',
        account_type: 'provider',
        privacy_terms_accepted: true,
        security_terms_accepted: true,
        tax_id: '12345678L',
        business_name: 'Explotació Test',
        description: 'Fruita i verdura',
        phone: '600123456',
        address: 'Tàrrega, Lleida',
        postal_code: '25300',
        city: 'Tàrrega',
        province: 'Lleida',
      }),
    );
    expect(mockedLogin).toHaveBeenCalledWith('proveidor_test', 'Test123456!');
    expect(mockedSetAuth).toHaveBeenCalledWith(
      'proveidor_test',
      'access-token',
      'refresh-token',
      'provider',
    );
    expect(mockedKeepLanguage).toHaveBeenCalledTimes(1);
    expect(mockedRouteAfterAuth).toHaveBeenCalledTimes(1);
  });

  it('uses the first-step account details and registers it as a provider', async () => {
    setProviderSignupDraft({
      username: 'step_one_user',
      email: 'step-one@example.com',
      password: 'Test123456!',
      passwordConf: 'Test123456!',
      privacyAccepted: true,
      securityAccepted: true,
    });
    render(<ProviderSignupScreen />);

    expect(screen.queryByTestId('provider-username-input')).toBeNull();
    expect(screen.queryByTestId('provider-email-input')).toBeNull();
    fireEvent.press(screen.getByTestId('provider-back-to-signup'));
    expect(router.back).toHaveBeenCalledTimes(1);
    fireEvent.changeText(
      screen.getByTestId('provider-tax-id-input'),
      '12345678L',
    );
    goToNextStep();
    fireEvent.changeText(
      screen.getByTestId('provider-phone-input'),
      '600123456',
    );
    fireEvent.changeText(
      screen.getByTestId('provider-address-input'),
      'Test address',
    );
    fireEvent.changeText(
      screen.getByTestId('provider-postal-code-input'),
      '08001',
    );
    fireEvent.changeText(
      screen.getByTestId('provider-province-input'),
      'Barcelona',
    );
    goToNextStep();
    expect(screen.getByTestId('also-client-checkbox')).toBeTruthy();
    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() =>
      expect(mockedSignupProvider).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'step_one_user',
          email: 'step-one@example.com',
          account_type: 'provider',
          tax_id: '12345678L',
          privacy_terms_accepted: true,
          security_terms_accepted: true,
        }),
      ),
    );
  });

  it('registers the combined client and provider account when selected', async () => {
    render(<ProviderSignupScreen />);
    fillForm();
    fireEvent.press(screen.getByTestId('also-client-checkbox'));
    fireEvent.press(screen.getByTestId('provider-signup-button'));

    await waitFor(() =>
      expect(mockedSignupProvider).toHaveBeenCalledWith(
        expect.objectContaining({ account_type: 'client_provider' }),
      ),
    );
  });

  it('shows a translated validation error returned by the provider API', async () => {
    mockedSignupProvider.mockRejectedValue(new Error('TAX_ID_INVALID'));
    render(<ProviderSignupScreen />);
    fillForm();
    fireEvent.press(screen.getByTestId('provider-signup-button'));

    expect(
      await screen.findByText('providerSignup.errors.taxIdInvalid'),
    ).toBeTruthy();
    expect(mockedLogin).not.toHaveBeenCalled();
    expect(mockedRouteAfterAuth).not.toHaveBeenCalled();
  });

  it('loads the selected legal document in the modal', async () => {
    jest
      .mocked(getPrivacyPolicy)
      .mockResolvedValue({ content: 'Policy text', version: '1' } as never);
    render(<ProviderSignupScreen />);
    fireEvent.press(screen.getByTestId('privacy-checkbox-open'));

    await waitFor(() => expect(getPrivacyPolicy).toHaveBeenCalledTimes(1));
    expect(
      screen.getAllByText('providerSignup.legal.privacy').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('Policy text')).toBeTruthy();
  });
});
