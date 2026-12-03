import { router } from 'expo-router';

import {
  exchangeFacebookLoginTicket,
  exchangeGoogleLoginTicket,
  exchangeXLoginTicket,
} from './api_oauth';
import { setAuth } from './auth';
import { routeAfterAuth } from './routeAfterAuth';

export type SocialLoginProvider = 'google' | 'facebook' | 'x';

const pendingCompletions = new Map<string, Promise<void>>();

async function completeLogin(provider: SocialLoginProvider, ticket: string) {
  const result =
    provider === 'google'
      ? await exchangeGoogleLoginTicket(ticket)
      : provider === 'x'
        ? await exchangeXLoginTicket(ticket)
        : await exchangeFacebookLoginTicket(ticket);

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
): Promise<void> {
  const key = `${provider}:${ticket}`;
  const existing = pendingCompletions.get(key);
  if (existing) return existing;

  const completion = completeLogin(provider, ticket).finally(() => {
    if (pendingCompletions.get(key) === completion) {
      pendingCompletions.delete(key);
    }
  });
  pendingCompletions.set(key, completion);
  return completion;
}
