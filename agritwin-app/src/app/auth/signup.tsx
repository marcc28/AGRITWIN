import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import Alert from '../../components/Alert';
import { authCardStyle } from '../../components/AuthScroll';
import LegalDocumentContent from '../../components/LegalDocumentContent';
import {
  getPrivacyPolicy,
  getSecurityPolicy,
  login,
  signup,
} from '../../services/api';
import { styles } from '../../styles/signup.styles';
import { Colors } from '../../constants/theme';
import { styles as fieldStyles } from '../../styles/create-field.styles';
import {
  wizardStyles,
  styles as providerStyles,
} from '../../styles/provider_signup.styles';
import { signupProvider } from '../../services/api_provider';
import { Ionicons } from '@expo/vector-icons';
import { Gradients } from '@/constants/colors';
import SocialLoginButtons from '@/components/SocialLoginButtons';
import { setAuth } from '@/services/auth';
import { keepLanguageInNewAccount } from '@/services/language';
import { routeAfterAuth } from '@/services/routeAfterAuth';

type SignupAccountType = 'client' | 'provider' | 'client_provider';

const providerErrorKeys: Record<string, string> = {
  PASSWORDS_DO_NOT_MATCH: 'providerSignup.errors.passwordMismatch',
  PRIVACY_TERMS_REQUIRED: 'providerSignup.errors.legalRequired',
  SECURITY_TERMS_REQUIRED: 'providerSignup.errors.legalRequired',
  TAX_ID_INVALID: 'providerSignup.errors.taxIdInvalid',
  EMAIL_ALREADY_REGISTERED: 'providerSignup.errors.emailTaken',
  USERNAME_ALREADY_REGISTERED: 'providerSignup.errors.usernameTaken',
  TAX_ID_ALREADY_REGISTERED: 'providerSignup.errors.taxIdTaken',
  REGISTRATION_CONFLICT: 'providerSignup.errors.registrationConflict',
};

export default function SignupScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordconfirm, setPasswordConf] = useState('');
  const [email, setEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [selectedAccountType, setSelectedAccountType] =
    useState<SignupAccountType>('client');
  const providerSelected = selectedAccountType !== 'client';
  const [providerStep, setProviderStep] = useState(0);
  const [taxId, setTaxId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [accountInfoHovered, setAccountInfoHovered] = useState(false);
  const [accountInfoPinned, setAccountInfoPinned] = useState(false);
  const [accountInfoType, setAccountInfoType] = useState<
    'provider' | 'client_provider'
  >('provider');
  const accountInfoVisible = accountInfoHovered || accountInfoPinned;
  const providerClientMessage =
    selectedAccountType === 'provider'
      ? t('providerSignup.accountType.providerInfo')
      : selectedAccountType === 'client_provider'
        ? t('providerSignup.accountType.clientProviderInfo')
        : '';

  // -----------------------------
  // Legal document modal
  // -----------------------------

  const [legalVisible, setLegalVisible] = useState(false);
  const [legalTitle, setLegalTitle] = useState('');
  const [legalContent, setLegalContent] = useState('');
  const [legalVersion, setLegalVersion] = useState('');
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalError, setLegalError] = useState('');

  async function openLegalDocument(type: 'privacy' | 'security') {
    setLegalVisible(true);
    setLegalLoading(true);
    setLegalError('');
    setLegalContent('');
    setLegalVersion('');

    // Mostrem el títol immediatament
    setLegalTitle(
      type === 'privacy'
        ? t('signup.legal.privacy')
        : t('signup.legal.security'),
    );

    try {
      const document =
        type === 'privacy'
          ? await getPrivacyPolicy()
          : await getSecurityPolicy();

      setLegalContent(document.content);
      setLegalVersion(document.version);
    } catch (error) {
      console.error('Error loading legal document:', error);

      setLegalError(
        error instanceof Error
          ? t(error.message)
          : t('signup.legal.loadError'),
      );
    } finally {
      setLegalLoading(false);
    }
  }

  function closeLegalDocument() {
    setLegalVisible(false);
  }

  function isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  // -----------------------------
  // Signup
  // -----------------------------

  function validateSignupForm() {
    setErrorMessage('');

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    const trimmedPasswordConf = passwordconfirm.trim();

    // Camps obligatoris
    if (
      !trimmedUsername ||
      !trimmedEmail ||
      !trimmedPassword ||
      !trimmedPasswordConf
    ) {
      setErrorMessage(t('signup.errors.requiredFields'));
      return null;
    }

    // Email
    if (!isValidEmail(trimmedEmail)) {
      setErrorMessage(t('signup.errors.invalidEmail'));
      return null;
    }

    // Contrasenyes
    if (trimmedPassword !== trimmedPasswordConf) {
      setErrorMessage(t('signup.errors.passwordMismatch'));
      return null;
    }

    // Acceptació legal
    if (!legalAccepted) {
      setErrorMessage(t('signup.errors.legalRequired'));
      return null;
    }

    return {
      username: trimmedUsername,
      email: trimmedEmail,
      password: trimmedPassword,
      passwordConf: trimmedPasswordConf,
    };
  }

  function updateProviderField(setter: (value: string) => void, value: string) {
    setter(value);
    if (errorMessage) setErrorMessage('');
  }

  function validateProviderAccount() {
    const account = validateSignupForm();
    if (!account) return false;
    if (account.password.length < 8) {
      setErrorMessage(t('providerSignup.errors.passwordMinLength'));
      return false;
    }
    return true;
  }

  function changeProviderStep(target: number) {
    if (target > providerStep) {
      if (providerStep === 0 && !validateProviderAccount()) return;
      if (providerStep === 1 && (!taxId.trim() || !businessName.trim())) {
        setErrorMessage(t('providerSignup.errors.requiredFields'));
        return;
      }
      if (
        providerStep === 2 &&
        (!phone.trim() ||
          !address.trim() ||
          !postalCode.trim() ||
          !province.trim())
      ) {
        setErrorMessage(t('providerSignup.errors.requiredFields'));
        return;
      }
      if (providerStep === 2 && !/^\d{9,14}$/.test(phone)) {
        setErrorMessage(t('providerSignup.errors.phoneLength'));
        return;
      }
    }
    setErrorMessage('');
    setProviderStep(target);
  }

  async function handleProviderSignUp() {
    setErrorMessage('');
    if (!validateProviderAccount()) {
      setProviderStep(0);
      return;
    }
    if (!taxId.trim() || !businessName.trim()) {
      setErrorMessage(t('providerSignup.errors.requiredFields'));
      setProviderStep(1);
      return;
    }
    if (
      !phone.trim() ||
      !address.trim() ||
      !postalCode.trim() ||
      !province.trim()
    ) {
      setErrorMessage(t('providerSignup.errors.requiredFields'));
      setProviderStep(2);
      return;
    }
    if (!/^\d{9,14}$/.test(phone)) {
      setErrorMessage(t('providerSignup.errors.phoneLength'));
      setProviderStep(2);
      return;
    }

    try {
      setLoading(true);
      await signupProvider({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password: password.trim(),
        password_conf: passwordconfirm.trim(),
        account_type: selectedAccountType as 'provider' | 'client_provider',
        privacy_terms_accepted: legalAccepted,
        security_terms_accepted: legalAccepted,
        tax_id: taxId.trim().toUpperCase().replace(/[\s-]/g, ''),
        business_name: businessName.trim(),
        description: description.trim() || null,
        phone: phone.trim(),
        address: address.trim(),
        postal_code: postalCode.trim(),
        city: city.trim() || null,
        province: province.trim(),
      });
      const data = await login(username.trim(), password.trim());
      await setAuth(
        username.trim(),
        data.access_token,
        data.refresh_token,
        data.account_type,
      );
      await keepLanguageInNewAccount();
      await routeAfterAuth();
    } catch (error) {
      const errorKey =
        error instanceof Error ? providerErrorKeys[error.message] : undefined;
      setErrorMessage(
        errorKey
          ? t(errorKey)
          : error instanceof Error
            ? t(error.message)
            : t('providerSignup.errors.createFailed'),
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp() {
    const account = validateSignupForm();
    if (!account) return;

    try {
      setLoading(true);

      await signup(
        account.username,
        account.email,
        account.password,
        account.passwordConf,
        legalAccepted,
        legalAccepted,
      );

      setSuccessMessage(t('signup.success'));
      const data = await login(account.username, account.password);
      await setAuth(
        account.username,
        data.access_token,
        data.refresh_token,
        data.account_type,
      );
      await keepLanguageInNewAccount();
      await routeAfterAuth();
    } catch (error) {
      const message =
        error instanceof Error
          ? t(error.message)
          : t('signup.errors.createFailed');

      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  }

  // -----------------------------
  // Navigation
  // -----------------------------

  function handleLogIn() {
    if (!loading) {
      router.push('/auth/login');
    }
  }

  // -----------------------------
  // Input handlers
  // -----------------------------

  function handleUsernameChange(value: string) {
    setUsername(value);

    if (errorMessage) {
      setErrorMessage('');
    }
  }

  function handleEmailChange(value: string) {
    setEmail(value);

    if (errorMessage) {
      setErrorMessage('');
    }
  }

  function handlePasswordChange(value: string) {
    setPassword(value);

    if (errorMessage) {
      setErrorMessage('');
    }
  }

  function handlePasswordConfirmChange(value: string) {
    setPasswordConf(value);

    if (errorMessage) {
      setErrorMessage('');
    }
  }

  function renderSignupFields() {
    return (
      <>
        <TextInput
          testID="signup-username"
          style={styles.input}
          placeholder={t('signup.username')}
          placeholderTextColor="#aaa"
          value={username}
          onChangeText={handleUsernameChange}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading}
        />
        <TextInput
          testID="signup-password"
          style={styles.input}
          placeholder={t('signup.password')}
          placeholderTextColor="#aaa"
          value={password}
          onChangeText={handlePasswordChange}
          secureTextEntry
          editable={!loading}
        />
        <TextInput
          testID="signup-password-confirm"
          style={styles.input}
          placeholder={t('signup.passwordConfirmation')}
          placeholderTextColor="#aaa"
          value={passwordconfirm}
          onChangeText={handlePasswordConfirmChange}
          secureTextEntry
          editable={!loading}
        />
        <TextInput
          testID="signup-email"
          style={styles.input}
          placeholder={t('signup.email')}
          placeholderTextColor="#aaa"
          value={email}
          onChangeText={handleEmailChange}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading}
        />

        <View style={styles.legalContainer}>
          <View style={styles.checkboxRow}>
            <Pressable
              testID="legal-checkbox"
              onPress={() => setLegalAccepted((current) => !current)}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityLabel={t('providerSignup.legal.accessibility')}
              accessibilityState={{
                checked: legalAccepted,
                disabled: loading,
              }}
            >
              <View
                style={[
                  styles.checkbox,
                  legalAccepted && styles.checkboxChecked,
                ]}
              >
                {legalAccepted && <Text style={styles.checkmark}>✓</Text>}
              </View>
            </Pressable>
            <Text style={styles.legalText}>
              {t('providerSignup.legal.acceptPrefix')}{' '}
              <Text
                testID="privacy-checkbox-open"
                style={styles.link}
                onPress={() => openLegalDocument('privacy')}
                accessibilityRole="link"
              >
                {t('signup.legal.privacy')}
              </Text>{' '}
              {t('providerSignup.legal.acceptJoin')}{' '}
              <Text
                testID="security-checkbox-open"
                style={styles.link}
                onPress={() => openLegalDocument('security')}
                accessibilityRole="link"
              >
                {t('signup.legal.security')}
              </Text>
              .
            </Text>
          </View>
        </View>
        <View style={styles.providerContainer}>
          <View style={styles.checkboxRow}>
            <Pressable
              testID="provider-account-checkbox"
              onPress={() => {
                const nextType =
                  selectedAccountType === 'provider' ? 'client' : 'provider';
                setSelectedAccountType(nextType);
                setProviderStep(0);
              }}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityLabel={t('signup.createProviderAccount')}
              accessibilityState={{
                checked: selectedAccountType === 'provider',
                disabled: loading,
              }}
            >
              <View
                style={[
                  styles.checkbox,
                  selectedAccountType === 'provider' && styles.checkboxChecked,
                ]}
              >
                {selectedAccountType === 'provider' && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </View>
            </Pressable>
            <Text style={styles.legalText}>
              {t('signup.createProviderAccount')}
            </Text>

            <Pressable
              testID="provider-account-type-info"
              accessibilityRole="button"
              accessibilityLabel={t('providerSignup.accountType.infoButton')}
              onHoverIn={() => {
                setAccountInfoType('provider');
                setAccountInfoHovered(true);
              }}
              onHoverOut={() => setAccountInfoHovered(false)}
              onPress={() => {
                setAccountInfoType('provider');
                setAccountInfoPinned((visible) =>
                  accountInfoType === 'provider' ? !visible : true,
                );
              }}
            >
              <Text style={styles.providerLinkText}>
                {t('providerSignup.accountType.infoButton')}
              </Text>
            </Pressable>
          </View>
          {selectedAccountType === 'provider' &&
          providerClientMessage !== '' ? (
            <View testID="signup-provider-info">
              <Alert
                variant="info"
                title={t('providerSignup.accountType.providerInfoTitle')}
              >
                {providerClientMessage}
              </Alert>
            </View>
          ) : null}
          {accountInfoVisible && accountInfoType === 'provider' ? (
            <View style={providerStyles.accountInfoPopover}>
              <Text style={providerStyles.accountInfoPopoverTitle}>
                {t('providerSignup.accountType.providerInfoTitle')}
              </Text>
              <Text style={providerStyles.accountInfoPopoverText}>
                {t('providerSignup.accountType.providerInfo')}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.clientProviderContainer}>
          <View style={styles.checkboxRow}>
            <Pressable
              testID="client-provider-account-checkbox"
              onPress={() => {
                const nextType =
                  selectedAccountType === 'client_provider'
                    ? 'client'
                    : 'client_provider';
                setSelectedAccountType(nextType);
                setProviderStep(0);
              }}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityLabel={t('signup.createClientProviderAccount')}
              accessibilityState={{
                checked: selectedAccountType === 'client_provider',
                disabled: loading,
              }}
            >
              <View
                style={[
                  styles.checkbox,
                  selectedAccountType === 'client_provider' &&
                    styles.checkboxChecked,
                ]}
              >
                {selectedAccountType === 'client_provider' && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </View>
            </Pressable>
            <Text style={styles.legalText}>
              {t('signup.createClientProviderAccount')}
            </Text>
            <Pressable
              testID="client-provider-account-type-info"
              accessibilityRole="button"
              accessibilityLabel={t('providerSignup.accountType.infoButton')}
              onHoverIn={() => {
                setAccountInfoType('client_provider');
                setAccountInfoHovered(true);
              }}
              onHoverOut={() => setAccountInfoHovered(false)}
              onPress={() => {
                setAccountInfoType('client_provider');
                setAccountInfoPinned((visible) =>
                  accountInfoType === 'client_provider' ? !visible : true,
                );
              }}
            >
              <Text style={styles.providerLinkText}>
                {t('providerSignup.accountType.infoButton')}
              </Text>
            </Pressable>
          </View>
          {selectedAccountType === 'client_provider' &&
          providerClientMessage !== '' ? (
            <View testID="signup-client-provider-info">
              <Alert
                variant="info"
                title={t('providerSignup.accountType.clientProviderInfoTitle')}
              >
                {providerClientMessage}
              </Alert>
            </View>
          ) : null}
          {accountInfoVisible && accountInfoType === 'client_provider' ? (
            <View style={providerStyles.accountInfoPopover}>
              <Text style={providerStyles.accountInfoPopoverTitle}>
                {t('providerSignup.accountType.clientProviderInfoTitle')}
              </Text>
              <Text style={providerStyles.accountInfoPopoverText}>
                {t('providerSignup.accountType.clientProviderInfo')}
              </Text>
            </View>
          ) : null}
        </View>
      </>
    );
  }

  const providerSteps = ['account', 'provider', 'contact'] as const;

  function renderProviderInput(
    testID: string,
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    options: {
      multiline?: boolean;
      keyboardType?: 'phone-pad' | 'default';
    } = {},
  ) {
    return (
      <>
        <Text style={fieldStyles.label}>{label}</Text>
        <TextInput
          testID={testID}
          style={[
            fieldStyles.input,
            options.multiline && providerStyles.providerMultilineInput,
          ]}
          placeholder={label}
          placeholderTextColor={Colors.light.textMuted}
          value={value}
          onChangeText={onChangeText}
          multiline={options.multiline}
          numberOfLines={options.multiline ? 4 : 1}
          textAlignVertical={options.multiline ? 'top' : 'auto'}
          keyboardType={options.keyboardType}
          editable={!loading}
        />
      </>
    );
  }

  function renderProviderWizard() {
    const activeStep = providerSteps[providerStep];
    const stepText = t(`providerSignup.steps.${activeStep}.title`);
    const navigation = (
      <View style={wizardStyles.navigation}>
        {providerStep > 0 ? (
          <Pressable
            testID="signup-previous-step"
            accessibilityRole="button"
            onPress={() => changeProviderStep(providerStep - 1)}
            disabled={loading}
            style={wizardStyles.previousButton}
          >
            <Ionicons
              name="arrow-back"
              size={18}
              color={Colors.light.primaryDark}
            />
            <Text style={wizardStyles.previousText}>
              {t('settings.fieldForm.previous')}
            </Text>
          </Pressable>
        ) : null}
        {providerStep < providerSteps.length - 1 ? (
          <Pressable
            testID="signup-next-step"
            accessibilityRole="button"
            onPress={() => changeProviderStep(providerStep + 1)}
            disabled={loading}
            style={[
              fieldStyles.primaryButton,
              wizardStyles.nextButton,
              loading && { opacity: 0.6 },
            ]}
          >
            <Text style={fieldStyles.primaryText}>
              {t('settings.fieldForm.next')}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={18}
              color={Colors.light.surface}
            />
          </Pressable>
        ) : (
          <Pressable
            testID="provider-signup-button"
            accessibilityRole="button"
            onPress={() => void handleProviderSignUp()}
            disabled={loading}
            style={[
              fieldStyles.primaryButton,
              wizardStyles.nextButton,
              loading && { opacity: 0.6 },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={Colors.light.surface} />
            ) : (
              <Text style={fieldStyles.primaryText}>
                {t('providerSignup.submit')}
              </Text>
            )}
          </Pressable>
        )}
      </View>
    );

    return (
      <View style={fieldStyles.screen}>
        <ScrollView
          style={fieldStyles.scroll}
          contentContainerStyle={fieldStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              providerStep === 0 ? styles.container : fieldStyles.container,
              providerStep === 0 ? authCardStyle(width) : null,
            ]}
          >
            {providerStep === 0 ? (
              <>
                <Text style={styles.heading}>AgriTwin</Text>
                <Text testID="signup-title" style={styles.subtitle}>
                  {t('signup.title')}
                </Text>
                <Text style={fieldStyles.subtitle}>
                  {t(`providerSignup.steps.${activeStep}.hint`)}
                </Text>
                <Text style={fieldStyles.cardTitle}>
                  {t(`providerSignup.sections.${activeStep}`)}
                </Text>
                {errorMessage !== '' ? (
                  <View testID="signup-error">
                    <Alert variant="danger" title={t('common.error')}>
                      {errorMessage}
                    </Alert>
                  </View>
                ) : null}
                {renderSignupFields()}
                {navigation}
              </>
            ) : (
              <>
                <View style={fieldStyles.topRow}>
                  <Text style={fieldStyles.brand}>AGRITWIN</Text>
                  <View style={fieldStyles.topChip}>
                    <Text style={fieldStyles.topChipText} numberOfLines={1}>
                      {t(`providerSignup.sections.${activeStep}`)}
                    </Text>
                  </View>
                </View>
                <Text style={fieldStyles.eyebrow}>
                  {t('providerSignup.title')}
                </Text>
                <Text style={fieldStyles.title}>{stepText}</Text>
                <Text style={fieldStyles.subtitle}>
                  {t(`providerSignup.steps.${activeStep}.hint`)}
                </Text>
                <View style={wizardStyles.progress}>
                  {providerSteps.slice(1).map((step, index) => (
                    <View
                      key={step}
                      style={[
                        wizardStyles.progressSegment,
                        index <= providerStep - 1 &&
                          wizardStyles.progressSegmentActive,
                      ]}
                    />
                  ))}
                </View>
                <View style={fieldStyles.card}>
                  <View style={fieldStyles.cardHeader}>
                    <Text style={fieldStyles.cardTitle}>
                      {t(`providerSignup.sections.${activeStep}`)}
                    </Text>
                  </View>
                  {providerStep === 1 ? (
                    <>
                      {renderProviderInput(
                        'provider-tax-id-input',
                        t('providerSignup.fields.taxId'),
                        taxId,
                        (value) => updateProviderField(setTaxId, value),
                      )}
                      {renderProviderInput(
                        'provider-business-name-input',
                        t('providerSignup.fields.businessName'),
                        businessName,
                        (value) => updateProviderField(setBusinessName, value),
                      )}
                      {renderProviderInput(
                        'provider-description-input',
                        t('providerSignup.fields.description'),
                        description,
                        (value) => updateProviderField(setDescription, value),
                        { multiline: true },
                      )}
                    </>
                  ) : (
                    <>
                      {renderProviderInput(
                        'provider-phone-input',
                        t('providerSignup.fields.phone'),
                        phone,
                        (value) =>
                          updateProviderField(
                            setPhone,
                            value.replace(/\D/g, '').slice(0, 14),
                          ),
                        { keyboardType: 'phone-pad' },
                      )}
                      {renderProviderInput(
                        'provider-address-input',
                        t('providerSignup.fields.address'),
                        address,
                        (value) => updateProviderField(setAddress, value),
                      )}
                      {renderProviderInput(
                        'provider-postal-code-input',
                        t('providerSignup.fields.postalCode'),
                        postalCode,
                        (value) =>
                          updateProviderField(
                            setPostalCode,
                            value.trimStart().slice(0, 10),
                          ),
                      )}
                      {renderProviderInput(
                        'provider-city-input',
                        t('providerSignup.fields.city'),
                        city,
                        (value) =>
                          updateProviderField(setCity, value.slice(0, 100)),
                      )}
                      {renderProviderInput(
                        'provider-province-input',
                        t('providerSignup.fields.province'),
                        province,
                        (value) =>
                          updateProviderField(setProvince, value.slice(0, 100)),
                      )}
                    </>
                  )}
                  {errorMessage !== '' ? (
                    <View testID="signup-error">
                      <Alert variant="danger" title={t('common.error')}>
                        {errorMessage}
                      </Alert>
                    </View>
                  ) : null}
                  {navigation}
                </View>
              </>
            )}
            <View style={styles.signUpTextContainer}>
              <Text style={styles.signUpNormalText}>
                {t('signup.alreadyHaveAccount')}
              </Text>

              <Pressable
                testID="login-button"
                onPress={handleLogIn}
                disabled={loading}
                accessibilityRole="button"
              >
                <Text style={styles.signUpLinkText}> {t('signup.logIn')}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
        {renderLegalModal()}
      </View>
    );
  }

  function renderLegalModal() {
    return (
      <Modal
        visible={legalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeLegalDocument}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleContainer}>
                <Text style={styles.modalTitle}>{legalTitle}</Text>
                {legalVersion !== '' && (
                  <Text style={styles.modalVersion}>
                    {t('signup.legal.version')} {legalVersion}
                  </Text>
                )}
              </View>
              <Pressable
                onPress={closeLegalDocument}
                style={styles.modalCloseButton}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>
            {legalLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" />
                <Text style={styles.modalLoadingText}>
                  Carregant document...
                </Text>
              </View>
            ) : legalError !== '' ? (
              <View style={styles.modalError}>
                <Text style={styles.modalErrorText}>{legalError}</Text>
              </View>
            ) : (
              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator
              >
                <LegalDocumentContent content={legalContent} />
              </ScrollView>
            )}
            <Pressable style={styles.modalButton} onPress={closeLegalDocument}>
              <Text style={styles.modalButtonText}>
                {t('signup.legal.close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    );
  }

  if (providerSelected) return renderProviderWizard();

  return (
    <View style={styles.screen}>
      <View style={styles.container}>
        {/* Títol */}
        <Text style={styles.heading}>AgriTwin</Text>

        <Text testID="signup-title" style={styles.subtitle}>
          {t('signup.title')}
        </Text>

        {/* Error */}
        {errorMessage !== '' && (
          <View testID="signup-error">
            <Alert variant="danger" title={t('common.error')}>
              {errorMessage}
            </Alert>
          </View>
        )}

        {successMessage !== '' && (
          <View testID="signup-success-message">
            <Alert variant="success" title={t('signup.createdTitle')}>
              {successMessage}
            </Alert>
          </View>
        )}

        {renderSignupFields()}

        {/* Botó principal Sign Up */}
        <View style={styles.buttonsContainer}>
          <Pressable
            testID="signup-button"
            style={styles.buttonWrapper}
            onPress={handleSignUp}
            disabled={loading}
          >
            <LinearGradient colors={Gradients.primary} style={styles.button}>
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>{t('signup.signUp')}</Text>
              )}
            </LinearGradient>
          </Pressable>
        </View>

        {/* Login social */}
        <SocialLoginButtons
          styles={styles}
          loading={loading}
          onLoadingChange={setLoading}
          onError={setErrorMessage}
          mode="signup"
          title={t('signup.socialLogin')}
        />

        {/* Enllaç per iniciar sessió */}

        <View style={styles.signUpTextContainer}>
          <Text style={styles.signUpNormalText}>
            {t('signup.alreadyHaveAccount')}
          </Text>

          <Pressable
            testID="login-button"
            onPress={handleLogIn}
            disabled={loading}
            accessibilityRole="button"
          >
            <Text style={styles.signUpLinkText}> {t('signup.logIn')}</Text>
          </Pressable>
        </View>

        {renderLegalModal()}
      </View>
    </View>
  );
}
