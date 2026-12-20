import { router } from 'expo-router';

import {
  exchangeFacebookLoginTicket,
  exchangeGoogleLoginTicket,
  exchangeXLoginTicket,
  type SocialIntent,
} from './api_oauth';
import { getAuthSessionGeneration, setAuth } from './auth';
import { routeAfterAuth } from './routeAfterAuth';

export type SocialLoginProvider = 'google' | 'facebook' | 'x';

const pendingCompletions = new Map<string, Promise<void>>();

async function completeLogin(
  provider: SocialLoginProvider,
  ticket: string,
  intent: SocialIntent,
) {
  const session = getAuthSessionGeneration();
  const result =
    provider === 'google'
      ? await exchangeGoogleLoginTicket(ticket, intent)
      : provider === 'x'
        ? await exchangeXLoginTicket(ticket, intent)
        : await exchangeFacebookLoginTicket(ticket, intent);

  if (getAuthSessionGeneration() !== session) throw new Error('oauth.failed');

  if ('signup_token' in result) {
    router.replace({
      pathname: '/auth/social-signup',
      params: {
        signupToken: result.signup_token,
        name: result.name,
        email: result.email || '',
        provider,
      },
    });
    return;
  }

  await setAuth(result.username, result.access_token, result.refresh_token);
  await routeAfterAuth();
}

/** Shares an in-flight ticket exchange if OAuth returns through two app paths. */
export function completeSocialLogin(
  provider: SocialLoginProvider,
  ticket: string,
  intent: SocialIntent = 'login',
): Promise<void> {
  const key = `${provider}:${ticket}:${intent}`;
  const existing = pendingCompletions.get(key);
  if (existing) return existing;

  const completion = completeLogin(provider, ticket, intent).finally(() => {
    if (pendingCompletions.get(key) === completion) {
      pendingCompletions.delete(key);
    }
  });
  pendingCompletions.set(key, completion);
  return completion;
}
