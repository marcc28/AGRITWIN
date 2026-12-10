import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import Alert from '../../components/Alert';
import LegalDocumentContent from '../../components/LegalDocumentContent';
import {
  getPrivacyPolicy,
  getSecurityPolicy,
  login,
  signup,
} from '../../services/api';
import { styles } from '../../styles/signup.styles';
import { Gradients } from '@/constants/colors';
import SocialLoginButtons from '@/components/SocialLoginButtons';
import { setAuth } from '@/services/auth';
import { keepLanguageInNewAccount } from '@/services/language';
import { routeAfterAuth } from '@/services/routeAfterAuth';
import {
  clearProviderSignupDraft,
  setProviderSignupDraft,
} from '@/services/providerSignupDraft';

export default function SignupScreen() {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordconfirm, setPasswordConf] = useState('');
  const [email, setEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [providerSelected, setProviderSelected] = useState(false);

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
    setLegalTitle(type === 'privacy' ? 'Privacy Notice' : 'Security Policy');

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
          ? error.message
          : 'No s’ha pogut carregar el document',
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

  async function handleSignUp() {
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
      return;
    }

    // Email
    if (!isValidEmail(trimmedEmail)) {
      setErrorMessage(t('signup.errors.invalidEmail'));
      return;
    }

    // Contrasenyes
    if (trimmedPassword !== trimmedPasswordConf) {
      setErrorMessage(t('signup.errors.passwordMismatch'));
      return;
    }

    // Acceptació legal
    if (!legalAccepted) {
      setErrorMessage(t('signup.errors.legalRequired'));
      return;
    }

    if (providerSelected) {
      setProviderSignupDraft({
        username: trimmedUsername,
        email: trimmedEmail,
        password: trimmedPassword,
        passwordConf: trimmedPasswordConf,
        privacyAccepted: true,
        securityAccepted: true,
      });
      router.push('/auth/provider_signup');
      return;
    }

    clearProviderSignupDraft();

    try {
      setLoading(true);

      await signup(
        trimmedUsername,
        trimmedEmail,
        trimmedPassword,
        trimmedPasswordConf,
        legalAccepted,
        legalAccepted,
      );

      setSuccessMessage(t('signup.success'));
      const data = await login(trimmedUsername, trimmedPassword);
      await setAuth(
        trimmedUsername,
        data.access_token,
        data.refresh_token,
        data.account_type,
      );
      await keepLanguageInNewAccount();
      await routeAfterAuth();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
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
            <Alert variant="danger" title="Error">
              {errorMessage}
            </Alert>
          </View>
        )}

        {successMessage !== '' && (
          <View testID="signup-success-message">
            <Alert variant="success" title="Compte creat">
              {successMessage}
            </Alert>
          </View>
        )}

        {/* Username */}
        <TextInput
          testID="signup-username"
          style={styles.input}
          placeholder="Nom d'usuari"
          placeholderTextColor="#aaa"
          value={username}
          onChangeText={handleUsernameChange}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading}
        />

        {/* Password */}
        <TextInput
          testID="signup-password"
          style={styles.input}
          placeholder="Contrasenya"
          placeholderTextColor="#aaa"
          value={password}
          onChangeText={handlePasswordChange}
          secureTextEntry
          editable={!loading}
        />

        {/* Confirmació password */}
        <TextInput
          testID="signup-password-confirm"
          style={styles.input}
          placeholder="Repetir contrasenya"
          placeholderTextColor="#aaa"
          value={passwordconfirm}
          onChangeText={handlePasswordConfirmChange}
          secureTextEntry
          editable={!loading}
        />

        {/* Email */}
        <TextInput
          testID="signup-email"
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#aaa"
          value={email}
          onChangeText={handleEmailChange}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading}
        />

        {/* Legal i  Security */}
        {/* Acceptació legal */}
        <View style={styles.legalContainer}>
          <View style={styles.checkboxRow}>
            <Pressable
              testID="legal-checkbox"
              onPress={() => setLegalAccepted((current) => !current)}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityLabel="Acceptar Privacy Notice i Security Policy"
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
              He llegit i accepto la{' '}
              <Text
                testID="privacy-checkbox-open"
                style={styles.link}
                onPress={() => openLegalDocument('privacy')}
                accessibilityRole="link"
              >
                Privacy Notice
              </Text>{' '}
              <Text>&</Text>{' '}
              <Text
                testID="security-checkbox-open"
                style={styles.link}
                onPress={() => openLegalDocument('security')}
                accessibilityRole="link"
              >
                Security Policy
              </Text>
              .
            </Text>
          </View>
        </View>
        <View style={styles.providerContainer}>
          <View style={styles.checkboxRow}>
            <Pressable
              testID="provider-account-checkbox"
              onPress={() => setProviderSelected((current) => !current)}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityLabel={t('signup.createProviderAccount')}
              accessibilityState={{
                checked: providerSelected,
                disabled: loading,
              }}
            >
              <View
                style={[
                  styles.checkbox,
                  providerSelected && styles.checkboxChecked,
                ]}
              >
                {providerSelected && <Text style={styles.checkmark}>✓</Text>}
              </View>
            </Pressable>
            <Text style={styles.legalText}>
              {t('signup.createProviderAccount')}
            </Text>
          </View>
        </View>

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
          title={t('login.socialLogin')}
        />

        {/* Enllaç per iniciar sessió */}

        <View style={styles.signUpTextContainer}>
          <Pressable
            testID="provider-login-link"
            onPress={() => router.replace('/auth/provider_signup')}
            disabled={loading}
            accessibilityRole="button"
          >
            <Text style={styles.signUpLinkText}>
              {t('signup.createProviderAccount')}
            </Text>
          </Pressable>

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

        {/* =====================================================
          LEGAL MODAL
          ===================================================== */}

        <Modal
          visible={legalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={closeLegalDocument}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              {/* Header */}
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleContainer}>
                  <Text style={styles.modalTitle}>{legalTitle}</Text>

                  {legalVersion !== '' && (
                    <Text style={styles.modalVersion}>
                      Version {legalVersion}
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

              {/* Contingut */}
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
                  showsVerticalScrollIndicator={true}
                >
                  <LegalDocumentContent content={legalContent} />
                </ScrollView>
              )}

              {/* Footer */}
              <Pressable
                style={styles.modalButton}
                onPress={closeLegalDocument}
              >
                <Text style={styles.modalButtonText}>Tancar</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}
