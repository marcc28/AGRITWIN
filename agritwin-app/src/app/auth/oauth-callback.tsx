import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';

import Alert from '../../components/Alert';
import { completeSocialLogin } from '../../services/complete_social_login';
import { bindSocialLoginFlow } from '../../services/socialLoginFlow';

WebBrowser.maybeCompleteAuthSession();

export default function SocialOAuthCallbackScreen() {
  const { t } = useTranslation();
  const { provider, ticket, intent, flowId } = useLocalSearchParams<{
    provider: string;
    ticket: string;
    intent?: string;
    flowId?: string;
  }>();
  const socialIntent = intent === 'signup' ? 'signup' : 'login';
  const processedTicket = useRef<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const label =
    provider === 'x' ? 'X' : provider === 'google' ? 'Google' : 'Facebook';

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }
    if (!ticket || !provider) {
      setErrorMessage(t('oauth.missingTicket'));
      return;
    }
    if (processedTicket.current === ticket) return;
    processedTicket.current = ticket;

    async function finishLogin() {
      try {
        if (
          provider !== 'google' &&
          provider !== 'x' &&
          provider !== 'facebook'
        ) {
          throw new Error(t('oauth.invalidProvider'));
        }

        if (!bindSocialLoginFlow(flowId, provider, socialIntent, ticket)) {
          throw new Error(t('oauth.failed'));
        }
        await completeSocialLogin(provider, ticket, socialIntent);
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? t(error.message) : t('oauth.failed'),
        );
      }
    }

    void finishLogin();
  }, [provider, ticket, socialIntent, flowId, t]);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 16,
        padding: 24,
      }}
    >
      {errorMessage ? (
        <>
          <Alert variant="danger" title={t('common.error')}>
            {errorMessage}
          </Alert>
          <Pressable onPress={() => router.replace('/auth/login')}>
            <Text>{t('oauth.retry')}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator size="large" />
          <Text>{t('oauth.finishing', { provider: label })}</Text>
        </>
      )}
    </View>
  );
}
