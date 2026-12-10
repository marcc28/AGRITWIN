import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import Alert from '../../components/Alert';
import LegalDocumentContent from '../../components/LegalDocumentContent';
import { FieldFormSteps } from '../../components/FieldFormSteps';
import { getPrivacyPolicy, getSecurityPolicy, login } from '../../services/api';
import { signupProvider } from '../../services/api_provider';
import { Colors } from '../../constants/theme';
import { styles as fieldStyles } from '../../styles/create-field.styles';
import { styles as providerStyles } from '../../styles/provider_signup.styles';
import { setAuth } from '@/services/auth';
import { keepLanguageInNewAccount } from '@/services/language';
import { routeAfterAuth } from '@/services/routeAfterAuth';
import {
  clearProviderSignupDraft,
  getProviderSignupDraft,
} from '@/services/providerSignupDraft';

type AccountType = 'provider' | 'client_provider';
type ProviderStep = 'account' | 'provider' | 'contact' | 'accountType';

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

export default function ProviderSignupScreen() {
  const { t } = useTranslation();
  const [signupDraft] = useState(() => getProviderSignupDraft());
  const steps: ProviderStep[] = signupDraft
    ? ['provider', 'contact', 'accountType']
    : ['account', 'provider', 'contact', 'accountType'];
  const [step, setStep] = useState(0);

  const [username, setUsername] = useState(signupDraft?.username ?? '');
  const [email, setEmail] = useState(signupDraft?.email ?? '');
  const [password, setPassword] = useState(signupDraft?.password ?? '');
  const [passwordConf, setPasswordConf] = useState(
    signupDraft?.passwordConf ?? '',
  );
  const [taxId, setTaxId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');

  const [alsoClient, setAlsoClient] = useState(false);
  const [accountInfoHovered, setAccountInfoHovered] = useState(false);
  const [accountInfoPinned, setAccountInfoPinned] = useState(false);
  const accountInfoVisible = accountInfoHovered || accountInfoPinned;
  const accountType: AccountType = alsoClient ? 'client_provider' : 'provider';

  const [privacyAccepted, setPrivacyAccepted] = useState(
    signupDraft?.privacyAccepted ?? false,
  );
  const [securityAccepted, setSecurityAccepted] = useState(
    signupDraft?.securityAccepted ?? false,
  );
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [legalVisible, setLegalVisible] = useState(false);
  const [legalTitle, setLegalTitle] = useState('');
  const [legalContent, setLegalContent] = useState('');
  const [legalVersion, setLegalVersion] = useState('');
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalError, setLegalError] = useState('');

  const providerStepIndex = steps.indexOf('provider');

  function updateField(setter: (value: string) => void, value: string) {
    setter(value);
    if (errorMessage) setErrorMessage('');
  }

  function validateAccount() {
    if (!username.trim() || !email.trim() || !password || !passwordConf) {
      setErrorMessage(t('providerSignup.errors.requiredFields'));
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage(t('providerSignup.errors.invalidEmail'));
      return false;
    }
    if (password !== passwordConf) {
      setErrorMessage(t('providerSignup.errors.passwordMismatch'));
      return false;
    }
    if (password.length < 8) {
      setErrorMessage(t('providerSignup.errors.passwordMinLength'));
      return false;
    }
    return true;
  }

  function validateProvider() {
    if (!taxId.trim()) {
      setErrorMessage(t('providerSignup.errors.requiredFields'));
      return false;
    }
    return true;
  }

  function validateContact() {
    if (
      !phone.trim() ||
      !address.trim() ||
      !postalCode.trim() ||
      !province.trim()
    ) {
      setErrorMessage(t('providerSignup.errors.requiredFields'));
      return false;
    }
    if (!/^\d{9,14}$/.test(phone)) {
      setErrorMessage(t('providerSignup.errors.phoneLength'));
      return false;
    }
    return true;
  }

  function changeStep(target: number) {
    if (target > step) {
      if (!signupDraft && steps[step] === 'account' && !validateAccount()) {
        return;
      }
      if (steps[step] === 'provider' && !validateProvider()) return;
      if (steps[step] === 'contact' && !validateContact()) return;
    }
    setErrorMessage('');
    setStep(target);
  }

  async function openLegalDocument(type: 'privacy' | 'security') {
    setLegalVisible(true);
    setLegalLoading(true);
    setLegalError('');
    setLegalContent('');
    setLegalVersion('');
    setLegalTitle(
      type === 'privacy'
        ? t('providerSignup.legal.privacy')
        : t('providerSignup.legal.security'),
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
      setLegalError(t('providerSignup.legal.loadError'));
    } finally {
      setLegalLoading(false);
    }
  }

  function closeLegalDocument() {
    setLegalVisible(false);
  }

  function renderCheckbox(
    testID: string,
    checked: boolean,
    onPress: () => void,
    label: string,
  ) {
    return (
      <Pressable
        testID={testID}
        style={providerStyles.checkboxRow}
        onPress={onPress}
        disabled={loading}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled: loading }}
      >
        <View
          style={[
            providerStyles.checkbox,
            checked && providerStyles.checkboxChecked,
          ]}
        >
          {checked ? <Text style={providerStyles.checkmark}>✓</Text> : null}
        </View>
        <Text style={providerStyles.checkboxText}>{label}</Text>
      </Pressable>
    );
  }

  async function handleSignUp() {
    setErrorMessage('');

    if (!signupDraft && !validateAccount()) {
      setStep(steps.indexOf('account'));
      return;
    }
    if (!validateProvider()) {
      setStep(providerStepIndex);
      return;
    }
    if (!validateContact()) {
      setStep(steps.indexOf('contact'));
      return;
    }
    if (!privacyAccepted || !securityAccepted) {
      setErrorMessage(t('providerSignup.errors.legalRequired'));
      if (!signupDraft) setStep(steps.indexOf('account'));
      return;
    }

    try {
      setLoading(true);
      await signupProvider({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        password_conf: passwordConf,
        account_type: accountType,
        privacy_terms_accepted: privacyAccepted,
        security_terms_accepted: securityAccepted,
        tax_id: taxId.trim().toUpperCase().replace(/[\s-]/g, ''),
        business_name: businessName.trim() || null,
        description: description.trim() || null,
        phone,
        address: address.trim(),
        postal_code: postalCode.trim(),
        city: city.trim() || null,
        province: province.trim(),
      });
      clearProviderSignupDraft();

      const data = await login(username.trim(), password);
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
      setErrorMessage(t(errorKey ?? 'providerSignup.errors.createFailed'));
    } finally {
      setLoading(false);
    }
  }

  const activeStep = steps[step];

  return (
    <>
      <FieldFormSteps
        steps={steps.map((key) => ({
          title: t(`providerSignup.steps.${key}.title`),
          hint: t(`providerSignup.steps.${key}.hint`),
        }))}
        currentStep={step}
        onStepChange={changeStep}
        disabled={loading}
        error={errorMessage}
        header={
          <>
            <View style={fieldStyles.topRow}>
              <Text style={fieldStyles.brand}>AGRITWIN</Text>
              <View style={fieldStyles.topChip}>
                <Text style={fieldStyles.topChipText} numberOfLines={1}>
                  {username.trim() || t('providerSignup.sections.provider')}
                </Text>
              </View>
            </View>

            <Pressable
              testID="provider-back-to-signup"
              style={fieldStyles.backRow}
              onPress={() =>
                router.canGoBack()
                  ? router.back()
                  : router.replace('/auth/signup')
              }
              disabled={loading}
            >
              <Ionicons
                name="chevron-back"
                size={18}
                color={Colors.light.textSecondary}
              />
              <Text style={fieldStyles.backText}>
                {t('providerSignup.backToAccount')}
              </Text>
            </Pressable>

            <Text style={fieldStyles.eyebrow}>{t('providerSignup.title')}</Text>
            <Text style={fieldStyles.title}>{t('providerSignup.intro')}</Text>
          </>
        }
        finalAction={
          <Pressable
            testID="provider-signup-button"
            accessibilityRole="button"
            style={[fieldStyles.primaryButton, loading && { opacity: 0.6 }]}
            onPress={() => void handleSignUp()}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={Colors.light.surface} />
            ) : (
              <Text style={fieldStyles.primaryText}>
                {t('providerSignup.submit')}
              </Text>
            )}
          </Pressable>
        }
      >
        {activeStep === 'account' ? (
          <View style={fieldStyles.card}>
            <Text style={fieldStyles.cardTitle}>
              {t('providerSignup.sections.account')}
            </Text>
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.username')}
            </Text>
            <TextInput
              testID="provider-username-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.username')}
              placeholderTextColor={Colors.light.textMuted}
              value={username}
              onChangeText={(value) => updateField(setUsername, value)}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.email')}
            </Text>
            <TextInput
              testID="provider-email-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.email')}
              placeholderTextColor={Colors.light.textMuted}
              value={email}
              onChangeText={(value) => updateField(setEmail, value)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.password')}
            </Text>
            <TextInput
              testID="provider-password-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.password')}
              placeholderTextColor={Colors.light.textMuted}
              value={password}
              onChangeText={(value) => updateField(setPassword, value)}
              secureTextEntry
              autoCapitalize="none"
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.passwordConfirmation')}
            </Text>
            <TextInput
              testID="provider-password-confirm-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.passwordConfirmation')}
              placeholderTextColor={Colors.light.textMuted}
              value={passwordConf}
              onChangeText={(value) => updateField(setPasswordConf, value)}
              secureTextEntry
              autoCapitalize="none"
              editable={!loading}
            />
            {!signupDraft ? (
              <View style={providerStyles.legalContainer}>
                <View style={providerStyles.checkboxRow}>
                  <Pressable
                    testID="legal-checkbox"
                    onPress={() => {
                      const nextValue = !(privacyAccepted && securityAccepted);
                      setPrivacyAccepted(nextValue);
                      setSecurityAccepted(nextValue);
                      setErrorMessage('');
                    }}
                    disabled={loading}
                    accessibilityRole="checkbox"
                    accessibilityLabel={t('providerSignup.legal.accessibility')}
                    accessibilityState={{
                      checked: privacyAccepted && securityAccepted,
                      disabled: loading,
                    }}
                  >
                    <View
                      style={[
                        providerStyles.checkbox,
                        privacyAccepted && securityAccepted
                          ? providerStyles.checkboxChecked
                          : null,
                      ]}
                    >
                      {privacyAccepted && securityAccepted ? (
                        <Text style={providerStyles.checkmark}>✓</Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <Text style={providerStyles.legalText}>
                    {t('providerSignup.legal.acceptPrefix')}{' '}
                    <Text
                      testID="privacy-checkbox-open"
                      style={providerStyles.legalLink}
                      onPress={() => void openLegalDocument('privacy')}
                      accessibilityRole="link"
                    >
                      {t('providerSignup.legal.privacy')}
                    </Text>{' '}
                    {t('providerSignup.legal.acceptJoin')}{' '}
                    <Text
                      testID="security-checkbox-open"
                      style={providerStyles.legalLink}
                      onPress={() => void openLegalDocument('security')}
                      accessibilityRole="link"
                    >
                      {t('providerSignup.legal.security')}
                    </Text>
                    .
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {activeStep === 'provider' ? (
          <View style={fieldStyles.card}>
            <View style={fieldStyles.cardHeader}>
              <Text style={fieldStyles.cardTitle}>
                {t('providerSignup.sections.provider')}
              </Text>
            </View>

            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.taxId')}
            </Text>
            <TextInput
              testID="provider-tax-id-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.taxId')}
              placeholderTextColor={Colors.light.textMuted}
              value={taxId}
              onChangeText={(value) => updateField(setTaxId, value)}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.businessName')}
            </Text>
            <TextInput
              testID="provider-business-name-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.businessName')}
              placeholderTextColor={Colors.light.textMuted}
              value={businessName}
              onChangeText={(value) => updateField(setBusinessName, value)}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.description')}
            </Text>
            <TextInput
              testID="provider-description-input"
              style={[fieldStyles.input, providerStyles.providerMultilineInput]}
              placeholder={t('providerSignup.fields.description')}
              placeholderTextColor={Colors.light.textMuted}
              value={description}
              onChangeText={(value) => updateField(setDescription, value)}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              editable={!loading}
            />
          </View>
        ) : null}

        {activeStep === 'contact' ? (
          <View style={fieldStyles.card}>
            <Text style={fieldStyles.cardTitle}>
              {t('providerSignup.sections.contact')}
            </Text>
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.phone')}
            </Text>
            <TextInput
              testID="provider-phone-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.phone')}
              placeholderTextColor={Colors.light.textMuted}
              value={phone}
              onChangeText={(value) =>
                updateField(setPhone, value.replace(/\D/g, '').slice(0, 14))
              }
              keyboardType="phone-pad"
              maxLength={14}
              accessibilityLabel={t('providerSignup.fields.phone')}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.address')}
            </Text>
            <TextInput
              testID="provider-address-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.address')}
              placeholderTextColor={Colors.light.textMuted}
              value={address}
              onChangeText={(value) => updateField(setAddress, value)}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.postalCode')}
            </Text>
            <TextInput
              testID="provider-postal-code-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.postalCode')}
              placeholderTextColor={Colors.light.textMuted}
              value={postalCode}
              onChangeText={(value) =>
                updateField(setPostalCode, value.trimStart().slice(0, 10))
              }
              maxLength={10}
              autoCapitalize="characters"
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.city')}
            </Text>
            <TextInput
              testID="provider-city-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.city')}
              placeholderTextColor={Colors.light.textMuted}
              value={city}
              onChangeText={(value) =>
                updateField(setCity, value.slice(0, 100))
              }
              maxLength={100}
              editable={!loading}
            />
            <Text style={fieldStyles.label}>
              {t('providerSignup.fields.province')}
            </Text>
            <TextInput
              testID="provider-province-input"
              style={fieldStyles.input}
              placeholder={t('providerSignup.fields.province')}
              placeholderTextColor={Colors.light.textMuted}
              value={province}
              onChangeText={(value) =>
                updateField(setProvince, value.slice(0, 100))
              }
              maxLength={100}
              editable={!loading}
            />
          </View>
        ) : null}

        {activeStep === 'accountType' ? (
          <View style={fieldStyles.card}>
            <View style={providerStyles.providerAccountTypeSection}>
              <View style={providerStyles.accountTypeHeader}>
                <Text style={providerStyles.providerAccountTypeTitle}>
                  {t('providerSignup.accountType.title')}
                </Text>
              </View>
              {renderCheckbox(
                'also-client-checkbox',
                alsoClient,
                () => setAlsoClient((current) => !current),
                t('providerSignup.accountType.alsoClient'),
              )}
              <Text style={providerStyles.providerAccountTypeHint}>
                {alsoClient
                  ? t('providerSignup.accountType.clientProviderHint')
                  : t('providerSignup.accountType.providerOnlyHint')}
              </Text>
              <View style={providerStyles.accountTypeSelectedRow}>
                {accountInfoVisible ? (
                  <View
                    testID="provider-account-type-popover"
                    accessibilityRole="text"
                    style={providerStyles.accountInfoPopover}
                  >
                    <Text style={providerStyles.accountInfoPopoverTitle}>
                      {alsoClient
                        ? t(
                            'providerSignup.accountType.clientProviderInfoTitle',
                          )
                        : t('providerSignup.accountType.providerInfoTitle')}
                    </Text>
                    <Text style={providerStyles.accountInfoPopoverText}>
                      {alsoClient
                        ? t('providerSignup.accountType.clientProviderInfo')
                        : t('providerSignup.accountType.providerInfo')}
                    </Text>
                  </View>
                ) : null}
                <Text style={providerStyles.providerAccountTypeSelected}>
                  {alsoClient
                    ? t('providerSignup.accountType.selectedClientProvider')
                    : t('providerSignup.accountType.selectedProvider')}
                </Text>
                <View style={providerStyles.accountInfoAnchor}>
                  <Pressable
                    testID="provider-account-type-info"
                    accessibilityRole="button"
                    accessibilityLabel={t(
                      'providerSignup.accountType.infoButton',
                    )}
                    accessibilityState={{ expanded: accountInfoVisible }}
                    onHoverIn={() => setAccountInfoHovered(true)}
                    onHoverOut={() => setAccountInfoHovered(false)}
                    onPress={() => setAccountInfoPinned((visible) => !visible)}
                    style={providerStyles.accountInfoButton}
                    hitSlop={8}
                  >
                    <Image
                      source={require('@assets/images/info.png')}
                      style={providerStyles.accountInfoIcon}
                      resizeMode="contain"
                    />
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        ) : null}
      </FieldFormSteps>

      <Modal
        visible={legalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeLegalDocument}
      >
        <View style={providerStyles.modalOverlay}>
          <View style={providerStyles.modalContainer}>
            <View style={providerStyles.modalHeader}>
              <View style={providerStyles.modalTitleContainer}>
                <Text style={providerStyles.modalTitle}>{legalTitle}</Text>
                {legalVersion ? (
                  <Text style={providerStyles.modalVersion}>
                    {t('providerSignup.legal.version', {
                      version: legalVersion,
                    })}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={closeLegalDocument}
                style={providerStyles.modalCloseButton}
                accessibilityRole="button"
                accessibilityLabel={t('providerSignup.legal.closeDocument')}
              >
                <Text style={providerStyles.modalCloseText}>✕</Text>
              </Pressable>
            </View>
            {legalLoading ? (
              <View style={providerStyles.modalLoading}>
                <ActivityIndicator size="large" />
                <Text style={providerStyles.modalLoadingText}>
                  {t('providerSignup.legal.loading')}
                </Text>
              </View>
            ) : legalError ? (
              <View style={providerStyles.modalError}>
                <Text style={providerStyles.modalErrorText}>{legalError}</Text>
              </View>
            ) : (
              <ScrollView
                style={providerStyles.modalScroll}
                contentContainerStyle={providerStyles.modalScrollContent}
                showsVerticalScrollIndicator
              >
                <LegalDocumentContent content={legalContent} />
              </ScrollView>
            )}
            <Pressable
              style={providerStyles.modalButton}
              onPress={closeLegalDocument}
            >
              <Text style={providerStyles.modalButtonText}>
                {t('providerSignup.legal.close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
