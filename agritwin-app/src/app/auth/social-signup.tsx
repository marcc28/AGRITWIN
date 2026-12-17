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
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import Alert from '../../components/Alert';
import { AuthScroll, authCardStyle } from '../../components/AuthScroll';
import LegalDocumentContent from '../../components/LegalDocumentContent';
import { getPrivacyPolicy, getSecurityPolicy } from '../../services/api';
import { completeSocialSignup } from '../../services/api_oauth';
import { setAuth } from '../../services/auth';
import { keepLanguageInNewAccount } from '../../services/language';
import { routeAfterAuth } from '../../services/routeAfterAuth';
import { styles } from '../../styles/signup.styles';
import { Gradients } from '@/constants/colors';

export default function SocialSignupScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { signupToken, email, name, provider } = useLocalSearchParams<{
    signupToken: string;
    email: string;
    name: string;
    provider: string;
  }>();

  const [username, setUsername] = useState('');
  const [signupEmail, setSignupEmail] = useState(email || '');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [legalAccepted, setLegalAccepted] = useState(false);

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
        error instanceof Error ? t(error.message) : t('signup.legal.loadError'),
      );
    } finally {
      setLegalLoading(false);
    }
  }

  function closeLegalDocument() {
    setLegalVisible(false);
  }

  // -----------------------------
  // Social signup
  // -----------------------------

  async function handleSignUp() {
    setErrorMessage('');

    const trimmedUsername = username.trim();

    if (!signupToken) {
      setErrorMessage(t('signup.social.invalid'));
      return;
    }

    if (!trimmedUsername) {
      setErrorMessage(t('signup.social.usernameRequired'));
      return;
    }

    if (!email && !signupEmail.trim()) {
      setErrorMessage(t('signup.social.emailRequired'));
      return;
    }

    if (!legalAccepted) {
      setErrorMessage(t('signup.errors.legalRequired'));
      return;
    }

    try {
      setLoading(true);

      const result = await completeSocialSignup(
        signupToken,
        trimmedUsername,
        legalAccepted,
        legalAccepted,
        signupEmail.trim() || undefined,
      );

      await setAuth(trimmedUsername, result.access_token, result.refresh_token);
      await keepLanguageInNewAccount();

      await routeAfterAuth();
    } catch (error) {
      const message =
        error instanceof Error ? t(error.message) : t('signup.social.failed');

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
      router.replace('/auth/login');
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

  return (
    <>
      <AuthScroll>
        <View style={[styles.container, authCardStyle(width)]}>
          {/* Títol */}

          <Text style={styles.heading}>AgriTwin</Text>

          <Text style={styles.subtitle}>
            {t('signup.social.completeWith', {
              provider: provider || t('signup.social.providerFallback'),
            })}
          </Text>

          {/* Error */}

          {errorMessage !== '' && (
            <View testID="social-signup-error">
              <Alert variant="danger" title={t('common.error')}>
                {errorMessage}
              </Alert>
            </View>
          )}

          {/* Informació del compte Google */}

          <Text style={styles.legalText}>
            {t('signup.social.welcome', { name: name ? `, ${name}` : '' })}
          </Text>

          <Text style={styles.label}>{t('signup.email')}</Text>

          <TextInput
            style={styles.input}
            value={email || signupEmail}
            editable={!email && !loading}
            selectTextOnFocus={Boolean(email)}
            onChangeText={setSignupEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder={t('signup.social.emailPlaceholder')}
          />

          {/* Username */}

          <TextInput
            testID="social-signup-username"
            style={styles.input}
            placeholder={t('signup.username')}
            placeholderTextColor="#aaa"
            value={username}
            onChangeText={handleUsernameChange}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          {/* Legal */}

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
                >
                  {t('signup.legal.privacy')}
                </Text>{' '}
                {t('providerSignup.legal.acceptJoin')}{' '}
                <Text
                  testID="security-checkbox-open"
                  style={styles.link}
                  onPress={() => openLegalDocument('security')}
                >
                  {t('signup.legal.security')}
                </Text>
                .
              </Text>
            </View>
          </View>

          {/* Botons */}

          <View style={styles.buttonsContainer}>
            {/* Sign Up */}

            <Pressable
              testID="social-signup-button"
              style={styles.buttonWrapper}
              onPress={handleSignUp}
              disabled={loading}
            >
              <LinearGradient colors={Gradients.primary} style={styles.button}>
                <Text style={styles.buttonText}>
                  {loading ? t('signup.creatingAccount') : t('signup.signUp')}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>

          <View style={styles.signUpTextContainer}>
            <Text style={styles.signUpNormalText}>
              {t('signup.alreadyHaveAccount')}
            </Text>

            <Pressable
              testID="social-signup-login"
              onPress={handleLogIn}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.signUpLinkText}> {t('signup.logIn')}</Text>
            </Pressable>
          </View>
        </View>
      </AuthScroll>

      {/* LEGAL MODAL */}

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
                    {t('signup.legal.version', { version: legalVersion })}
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

            {/* Content */}

            {legalLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" />

                <Text style={styles.modalLoadingText}>
                  {t('signup.legal.loading')}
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

            <Pressable style={styles.modalButton} onPress={closeLegalDocument}>
              <Text style={styles.modalButtonText}>
                {t('signup.legal.close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
