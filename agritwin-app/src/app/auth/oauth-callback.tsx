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

import Alert from '../../components/Alert';
import { completeSocialLogin } from '../../services/complete_social_login';

WebBrowser.maybeCompleteAuthSession();

export default function SocialOAuthCallbackScreen() {
  const { provider, ticket, intent } = useLocalSearchParams<{
    provider: string;
    ticket: string;
    intent?: string;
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
      setErrorMessage('El retorn social no ha inclòs el tiquet de sessió.');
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
          throw new Error('Proveïdor social no vàlid.');
        }

        await completeSocialLogin(provider, ticket, socialIntent);
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'No s’ha pogut iniciar sessió.',
        );
      }
    }

    void finishLogin();
  }, [provider, ticket, socialIntent]);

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
          <Alert variant="danger" title="Error">
            {errorMessage}
          </Alert>
          <Pressable onPress={() => router.replace('/auth/login')}>
            <Text>Torna a iniciar sessió</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator size="large" />
          <Text>Finalitzant la sessió amb {label}...</Text>
        </>
      )}
    </View>
  );
}
