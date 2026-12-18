import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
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
import { styles } from '../../styles/login.styles';
import { login } from '../../services/api';
import { setAuth } from '../../services/auth';
import { routeAfterAuth } from '../../services/routeAfterAuth';
import { Gradients } from '../../constants/theme';
import SocialLoginButtons from '../../components/SocialLoginButtons';
import AgritwinLoadingScreen from '../../components/AgritwinLoadingScreen';

const SOCIAL_EMAIL_EXISTS = 'socialEmailExists';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ notice?: string | string[] }>();
  const notice = Array.isArray(params.notice)
    ? params.notice[0]
    : params.notice;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (notice === SOCIAL_EMAIL_EXISTS) {
      setErrorMessage(t('login.errors.socialEmailExists'));
    }
  }, [notice, t]);

  function showError(message: string) {
    setErrorMessage(
      message === SOCIAL_EMAIL_EXISTS
        ? t('login.errors.socialEmailExists')
        : message,
    );
  }

  async function handleLogin() {
    setErrorMessage('');

    const trimmedUsername = username.trim();
    const trimmedPassword = password.trim();

    if (!trimmedUsername && !trimmedPassword) {
      setErrorMessage(t('login.errors.usernameAndPassword'));
      return;
    }

    if (!trimmedUsername) {
      setErrorMessage(t('login.errors.username'));
      return;
    }

    if (!trimmedPassword) {
      setErrorMessage(t('login.errors.password'));
      return;
    }

    try {
      setLoading(true);
      setLoginLoading(true);
      setLoadingProgress(0.1);

      const data = await login(trimmedUsername, trimmedPassword);

      setLoadingProgress(0.55);
      await setAuth(
        data.username || trimmedUsername,
        data.access_token,
        data.refresh_token,
        data.account_type,
      );
      setLoadingProgress(0.75);

      await routeAfterAuth();
    } catch (error) {
      const message =
        error instanceof Error
          ? t(error.message)
          : t('login.errors.invalidCredentials');

      showError(message);
    } finally {
      setLoading(false);
      setLoginLoading(false);
    }
  }

  function handleSignUp() {
    router.push('/auth/signup');
  }

  function handleUsernameChange(value: string) {
    setUsername(value);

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

  if (loginLoading) {
    return (
      <AgritwinLoadingScreen
        label={t('login.loggingIn')}
        progress={loadingProgress}
      />
    );
  }

  return (
    <AuthScroll>
      <View style={[styles.container, authCardStyle(width)]}>
        <Text testID="login-title" style={styles.heading}>
          AgriTwin
        </Text>

        <Text testID="login-subtitle" style={styles.subtitle}>
          {t('login.title')}
        </Text>

        {errorMessage !== '' && (
          <View testID="login-error">
            <Alert variant="danger" title={t('common.error')}>
              {errorMessage}
            </Alert>
          </View>
        )}

        <TextInput
          testID="username-input"
          style={styles.input}
          placeholder={t('login.username')}
          placeholderTextColor="#aaa"
          value={username}
          onChangeText={handleUsernameChange}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading}
        />

        <TextInput
          testID="password-input"
          style={styles.input}
          placeholder={t('login.password')}
          placeholderTextColor="#aaa"
          value={password}
          onChangeText={handlePasswordChange}
          secureTextEntry
          editable={!loading}
        />

        <View style={styles.loginButtonContainer}>
          <Pressable
            testID="login-button"
            style={styles.buttonWrapper}
            onPress={handleLogin}
            disabled={loading}
          >
            <LinearGradient colors={Gradients.primary} style={styles.button}>
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>{t('login.logIn')}</Text>
              )}
            </LinearGradient>
          </Pressable>
        </View>
        <View testID="social-login" style={styles.socialContainer}>
          <SocialLoginButtons
            styles={styles}
            loading={loading}
            onLoadingChange={setLoading}
            onError={showError}
            title={t('login.socialLogin')}
          />
        </View>
        {/* FORGOT PASSWORD */}
        <Pressable
          testID="forgot-password-link"
          onPress={() => router.push('/auth/forgot-password')}
          disabled={loading}
        >
          <Text style={styles.linkText}>{t('login.forgotPassword')}</Text>
        </Pressable>
        <View style={styles.signUpTextContainer}>
          <Text style={styles.signUpNormalText}>{t('login.noAccount')} </Text>
          <Pressable
            testID="signup-button"
            onPress={handleSignUp}
            disabled={loading}
          >
            <Text style={styles.signUpLinkText}>{t('login.signUp')}</Text>
          </Pressable>
        </View>
      </View>
    </AuthScroll>
  );
}
