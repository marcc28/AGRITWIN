import {
  Image,
  ImageStyle,
  Platform,
  Pressable,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import * as WebBrowser from 'expo-web-browser';

import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { getAuthSessionGeneration, setAuth } from '../services/auth';
import { routeAfterAuth } from '../services/routeAfterAuth';
import { completeSocialLogin } from '../services/complete_social_login';
import {
  beginSocialLoginFlow,
  bindSocialLoginFlow,
  endSocialLoginFlow,
} from '../services/socialLoginFlow';
import {
  exchangeFacebookLoginTicket,
  exchangeGoogleLoginTicket,
  exchangeXLoginTicket,
} from '../services/api_oauth';
import * as Linking from 'expo-linking';
const API_URL = process.env.EXPO_PUBLIC_API_URL;

WebBrowser.maybeCompleteAuthSession();

type SocialLoginStyles = {
  socialContainer: StyleProp<ViewStyle>;
  socialTitle: StyleProp<TextStyle>;
  socialAccounts: StyleProp<ViewStyle>;
  socialButton: StyleProp<ViewStyle>;
  socialIcon: StyleProp<ImageStyle>;
};

type Props = {
  styles: SocialLoginStyles;
  loading: boolean;
  onLoadingChange: (loading: boolean) => void;
  onError: (message: string) => void;
  title: string;
  mode?: 'login' | 'signup';
};

export const SOCIAL_EMAIL_EXISTS = 'socialEmailExists';

function isExistingAccount(error: unknown) {
  return (
    error instanceof Error &&
    /already belongs to an AgriTwin account/i.test(error.message)
  );
}

export default function SocialLoginButtons({
  styles,
  loading,
  onLoadingChange,
  onError,
  title,
  mode = 'login',
}: Props) {
  const { t } = useTranslation();
  const launchOAuthLogin = async (provider: 'google' | 'x' | 'facebook') => {
    const session = getAuthSessionGeneration();
    let flowId: string | undefined;
    try {
      onLoadingChange(true);
      onError('');

      const intent = mode === 'signup' ? 'signup' : 'login';
      if (Platform.OS !== 'web')
        flowId = beginSocialLoginFlow(provider, intent);
      const redirectUri = Linking.createURL('auth/oauth-callback', {
        queryParams: { provider, intent, ...(flowId ? { flowId } : {}) },
      });
      const loginPath =
        provider === 'google'
          ? 'login'
          : provider === 'x'
            ? 'x/login'
            : 'facebook/login';
      const loginUrl = new URL(`${API_URL}/api/v1/${loginPath}`);
      loginUrl.searchParams.set('app_redirect_uri', redirectUri);

      const result = await WebBrowser.openAuthSessionAsync(
        loginUrl.toString(),
        redirectUri,
      );
      if (result.type !== 'success') {
        return;
      }

      const ticket = new URL(result.url).searchParams.get('ticket');
      if (!ticket) {
        throw new Error(
          t('oauth.ticketMissing', { provider: providerLabel(provider) }),
        );
      }

      // On native, the auth session returns the callback URL directly on iOS,
      // while Android may also route the same URL through Expo Router.
      if (Platform.OS !== 'web') {
        const callback = new URL(result.url);
        if (
          callback.searchParams.get('flowId') !== flowId ||
          !bindSocialLoginFlow(flowId, provider, intent, ticket)
        ) {
          throw new Error(t('oauth.failed'));
        }
        await completeSocialLogin(provider, ticket, intent);
        return;
      }

      const authResult =
        provider === 'google'
          ? await exchangeGoogleLoginTicket(ticket, intent)
          : provider === 'x'
            ? await exchangeXLoginTicket(ticket, intent)
            : await exchangeFacebookLoginTicket(ticket, intent);

      if (getAuthSessionGeneration() !== session)
        throw new Error(t('oauth.failed'));

      if ('signup_token' in authResult) {
        router.push({
          pathname: '/auth/social-signup',
          params: {
            signupToken: authResult.signup_token,
            name: authResult.name,
            email: authResult.email || '',
            provider,
          },
        });
        return;
      }

      await setAuth(
        authResult.username,
        authResult.access_token,
        authResult.refresh_token,
      );
      await routeAfterAuth();
    } catch (error) {
      console.error(`${provider} login error:`, error);
      if (isExistingAccount(error)) {
        if (mode === 'signup') {
          router.replace({
            pathname: '/auth/login',
            params: { notice: SOCIAL_EMAIL_EXISTS },
          });
          return;
        }
        onError(SOCIAL_EMAIL_EXISTS);
        return;
      }

      onError(
        error instanceof Error
          ? t(error.message)
          : t('oauth.authFailed', { provider: providerLabel(provider) }),
      );
    } finally {
      if (flowId) endSocialLoginFlow(flowId);
      onLoadingChange(false);
    }
  };

  function providerLabel(provider: 'google' | 'x' | 'facebook') {
    return provider === 'x'
      ? 'X'
      : provider === 'google'
        ? 'Google'
        : 'Facebook';
  }

  return (
    <View style={styles.socialContainer}>
      <Text style={styles.socialTitle}>{title}</Text>

      <View style={styles.socialAccounts}>
        {/* Google */}
        <Pressable
          testID="google-button"
          style={styles.socialButton}
          disabled={loading}
          onPress={() => launchOAuthLogin('google')}
        >
          <Image
            source={require('../../assets/images/google.png')}
            style={styles.socialIcon}
            resizeMode="contain"
          />
        </Pressable>

        {/* Facebook */}
        <Pressable
          testID="facebook-button"
          style={styles.socialButton}
          disabled={loading}
          onPress={() => launchOAuthLogin('facebook')}
        >
          <Image
            source={require('../../assets/images/facebook_inverted.png')}
            style={styles.socialIcon}
            resizeMode="contain"
          />
        </Pressable>

        {/* Twitter */}
        <Pressable
          testID="x-button"
          style={styles.socialButton}
          disabled={loading}
          onPress={() => launchOAuthLogin('x')}
        >
          <Image
            source={require('../../assets/images/twitter.png')}
            style={styles.socialIcon}
            resizeMode="contain"
          />
        </Pressable>
      </View>
    </View>
  );
}
