import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ActivityIndicator,
  Alert as NativeAlert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';

import Alert from '../../components/Alert';
import LegalDocumentContent from '../../components/LegalDocumentContent';
import { getPrivacyPolicy, getSecurityPolicy, login } from '../../services/api';

import { signupProvider } from '../../services/api_provider';

import { Gradients, Colors } from '../../constants/theme';
import { styles } from '../../styles/provider_signup.styles';
import { setAuth } from '@/services/auth';
import { keepLanguageInNewAccount } from '@/services/language';
import { routeAfterAuth } from '@/services/routeAfterAuth';

type AccountType = 'provider' | 'client_provider';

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
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConf, setPasswordConf] = useState('');

  const [taxId, setTaxId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const [alsoClient, setAlsoClient] = useState(false);
  const [accountInfoHovered, setAccountInfoHovered] = useState(false);
  const [accountInfoPinned, setAccountInfoPinned] = useState(false);
  const accountInfoVisible = accountInfoHovered || accountInfoPinned;

  const accountType: AccountType = alsoClient ? 'client_provider' : 'provider';

  // Consentiments legals
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [securityAccepted, setSecurityAccepted] = useState(false);

  // Estat general
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Modal dels documents legals
  const [legalVisible, setLegalVisible] = useState(false);
  const [legalTitle, setLegalTitle] = useState('');
  const [legalContent, setLegalContent] = useState('');
  const [legalVersion, setLegalVersion] = useState('');
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalError, setLegalError] = useState('');
  // Obrir i carregar un document legal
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

  // Actualitzar camps
  function updateField(setter: (value: string) => void, value: string) {
    setter(value);

    if (errorMessage) {
      setErrorMessage('');
    }
  }

  // Checkbox reutilitzable per al tipus de compte
  function renderCheckbox(
    testID: string,
    checked: boolean,
    onPress: () => void,
    label: string,
  ) {
    return (
      <Pressable
        testID={testID}
        style={styles.checkboxRow}
        onPress={onPress}
        disabled={loading}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled: loading }}
      >
        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
          {checked && <Text style={styles.checkmark}>✓</Text>}
        </View>

        <Text style={styles.checkboxText}>{label}</Text>
      </Pressable>
    );
  }

  // Registre
  async function handleSignUp() {
    setErrorMessage('');

    if (
      !username.trim() ||
      !email.trim() ||
      !password ||
      !passwordConf ||
      !taxId.trim()
    ) {
      setErrorMessage(t('providerSignup.errors.requiredFields'));
      return;
    }

    if (phone && !/^\d{9}$/.test(phone)) {
      setErrorMessage(t('providerSignup.errors.phoneLength'));
      return;
    }

    if (password !== passwordConf) {
      setErrorMessage(t('providerSignup.errors.passwordMismatch'));
      return;
    }

    if (password.length < 8) {
      setErrorMessage(t('providerSignup.errors.passwordMinLength'));
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage(t('providerSignup.errors.invalidEmail'));
      return;
    }

    if (!privacyAccepted || !securityAccepted) {
      setErrorMessage(t('providerSignup.errors.legalRequired'));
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
        phone: phone || null,
        address: address.trim() || null,
      });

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
  return (
    <KeyboardAvoidingView
      style={styles.providerScreen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.providerScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.providerContainer}>
          <Text style={styles.heading}>AgriTwin</Text>

          <Text style={styles.providerSubtitle}>
            {t('providerSignup.title')}
          </Text>

          <Text style={styles.providerIntro}>{t('providerSignup.intro')}</Text>

          {errorMessage !== '' && (
            <View testID="provider-signup-error">
              <Alert variant="danger" title={t('providerSignup.errorTitle')}>
                {errorMessage}
              </Alert>
            </View>
          )}

          {/* DADES DEL COMPTE */}
          <Text style={styles.providerSectionTitle}>
            {t('providerSignup.sections.account')}
          </Text>

          <TextInput
            testID="provider-username-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.username')}
            placeholderTextColor={Colors.light.textMuted}
            value={username}
            onChangeText={(value) => updateField(setUsername, value)}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          <TextInput
            testID="provider-email-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.email')}
            placeholderTextColor={Colors.light.textMuted}
            value={email}
            onChangeText={(value) => updateField(setEmail, value)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          <TextInput
            testID="provider-password-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.password')}
            placeholderTextColor={Colors.light.textMuted}
            value={password}
            onChangeText={(value) => updateField(setPassword, value)}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading}
          />

          <TextInput
            testID="provider-password-confirm-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.passwordConfirmation')}
            placeholderTextColor={Colors.light.textMuted}
            value={passwordConf}
            onChangeText={(value) => updateField(setPasswordConf, value)}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading}
          />

          {/* DADES DEL PROVEÏDOR */}
          <Text style={styles.providerSectionTitle}>
            {t('providerSignup.sections.provider')}
          </Text>

          <Text style={styles.providerFieldHint}>
            {t('providerSignup.fields.taxIdHint')}
          </Text>

          <TextInput
            testID="provider-tax-id-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.taxId')}
            placeholderTextColor={Colors.light.textMuted}
            value={taxId}
            onChangeText={(value) => updateField(setTaxId, value)}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!loading}
          />

          <TextInput
            testID="provider-business-name-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.businessName')}
            placeholderTextColor={Colors.light.textMuted}
            value={businessName}
            onChangeText={(value) => updateField(setBusinessName, value)}
            editable={!loading}
          />

          <TextInput
            testID="provider-description-input"
            style={[styles.input, styles.providerMultilineInput]}
            placeholder={t('providerSignup.fields.description')}
            placeholderTextColor={Colors.light.textMuted}
            value={description}
            onChangeText={(value) => updateField(setDescription, value)}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            editable={!loading}
          />

          <TextInput
            testID="provider-phone-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.phone')}
            placeholderTextColor={Colors.light.textMuted}
            value={phone}
            onChangeText={(value) =>
              updateField(setPhone, value.replace(/\D/g, '').slice(0, 9))
            }
            keyboardType="phone-pad"
            maxLength={9}
            accessibilityLabel={t('providerSignup.fields.phone')}
            editable={!loading}
          />

          <TextInput
            testID="provider-address-input"
            style={styles.input}
            placeholder={t('providerSignup.fields.address')}
            placeholderTextColor={Colors.light.textMuted}
            value={address}
            onChangeText={(value) => updateField(setAddress, value)}
            editable={!loading}
          />

          {/* DOCUMENTS LEGALS */}
          <Text style={styles.providerSectionTitle}>
            {t('providerSignup.legal.sectionTitle')}
          </Text>

          <View style={styles.legalContainer}>
            <View style={styles.checkboxRow}>
              <Pressable
                testID="legal-checkbox"
                onPress={() => {
                  const newValue = !(privacyAccepted && securityAccepted);

                  setPrivacyAccepted(newValue);
                  setSecurityAccepted(newValue);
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
                    styles.checkbox,
                    privacyAccepted &&
                      securityAccepted &&
                      styles.checkboxChecked,
                  ]}
                >
                  {privacyAccepted && securityAccepted && (
                    <Text style={styles.checkmark}>✓</Text>
                  )}
                </View>
              </Pressable>

              <Text style={styles.legalText}>
                {t('providerSignup.legal.acceptPrefix')}{' '}
                <Text
                  testID="privacy-checkbox-open"
                  style={styles.legalLink}
                  onPress={() => openLegalDocument('privacy')}
                  accessibilityRole="link"
                >
                  {t('providerSignup.legal.privacy')}
                </Text>{' '}
                {t('providerSignup.legal.acceptJoin')}{' '}
                <Text
                  testID="security-checkbox-open"
                  style={styles.legalLink}
                  onPress={() => openLegalDocument('security')}
                  accessibilityRole="link"
                >
                  {t('providerSignup.legal.security')}
                </Text>
                .
              </Text>
            </View>
          </View>

          {/* TIPUS DE COMPTE */}
          <View style={styles.providerAccountTypeSection}>
            <View style={styles.accountTypeHeader}>
              <Text style={styles.providerAccountTypeTitle}>
                {t('providerSignup.accountType.title')}
              </Text>
            </View>

            {renderCheckbox(
              'also-client-checkbox',
              alsoClient,
              () => setAlsoClient((previous) => !previous),
              t('providerSignup.accountType.alsoClient'),
            )}

            <Text style={styles.providerAccountTypeHint}>
              {alsoClient
                ? t('providerSignup.accountType.clientProviderHint')
                : t('providerSignup.accountType.providerOnlyHint')}
            </Text>

            <View style={styles.accountTypeSelectedRow}>
              {accountInfoVisible && (
                <View
                  testID="provider-account-type-popover"
                  accessibilityRole="text"
                  style={styles.accountInfoPopover}
                >
                  <Text style={styles.accountInfoPopoverTitle}>
                    {alsoClient
                      ? t('providerSignup.accountType.clientProviderInfoTitle')
                      : t('providerSignup.accountType.providerInfoTitle')}
                  </Text>
                  <Text style={styles.accountInfoPopoverText}>
                    {alsoClient
                      ? t('providerSignup.accountType.clientProviderInfo')
                      : t('providerSignup.accountType.providerInfo')}
                  </Text>
                </View>
              )}

              <Text style={styles.providerAccountTypeSelected}>
                {alsoClient
                  ? t('providerSignup.accountType.selectedClientProvider')
                  : t('providerSignup.accountType.selectedProvider')}
              </Text>

              <View style={styles.accountInfoAnchor}>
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
                  style={styles.accountInfoButton}
                  hitSlop={8}
                >
                  <Image
                    source={require('@assets/images/info.png')}
                    style={styles.accountInfoIcon}
                    resizeMode="contain"
                  />
                </Pressable>
              </View>
            </View>
          </View>
          {/* BOTÓ DE REGISTRE */}
          <View style={styles.providerSignupButtonContainer}>
            <Pressable
              testID="provider-signup-button"
              style={styles.buttonWrapper}
              onPress={handleSignUp}
              disabled={loading}
            >
              <LinearGradient colors={Gradients.primary} style={styles.button}>
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>
                    {t('providerSignup.submit')}
                  </Text>
                )}
              </LinearGradient>
            </Pressable>
          </View>

          {/* TORNAR AL LOGIN */}
          <View style={styles.signUpTextContainer}>
            <Text style={styles.signUpNormalText}>
              {t('providerSignup.alreadyHaveAccount')}
            </Text>

            <Pressable
              testID="provider-back-to-login"
              onPress={() => router.replace('/auth/login')}
              disabled={loading}
            >
              <Text style={styles.signUpLinkText}>
                {t('providerSignup.login')}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* MODAL DELS DOCUMENTS LEGALS */}
      <Modal
        visible={legalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeLegalDocument}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* CAPÇALERA */}
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleContainer}>
                <Text style={styles.modalTitle}>{legalTitle}</Text>

                {legalVersion !== '' && (
                  <Text style={styles.modalVersion}>
                    {t('providerSignup.legal.version', {
                      version: legalVersion,
                    })}
                  </Text>
                )}
              </View>

              <Pressable
                onPress={closeLegalDocument}
                style={styles.modalCloseButton}
                accessibilityRole="button"
                accessibilityLabel={t('providerSignup.legal.closeDocument')}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            {/* CONTINGUT */}
            {legalLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" />
                <Text style={styles.modalLoadingText}>
                  {t('providerSignup.legal.loading')}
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

            {/* PEU */}
            <Pressable style={styles.modalButton} onPress={closeLegalDocument}>
              <Text style={styles.modalButtonText}>
                {t('providerSignup.legal.close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
