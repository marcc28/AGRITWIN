import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { clearCurrentField } from './currentField';
import { clearGardenChats } from './gardenChat';
import { clearQueryCache } from './queryPersistence';

const TOKEN_KEY = 'agritwin_access_token';
const REFRESH_TOKEN_KEY = 'agritwin_refresh_token';
const USERNAME_KEY = 'agritwin_username';
const ACCOUNT_TYPE_KEY = 'agritwin_account_type';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

async function setItem(key: string, value: string) {
  if (Platform.OS === 'web') {
    localStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
}

async function getItem(key: string) {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key);
  }

  return await SecureStore.getItemAsync(key);
}

async function removeItem(key: string) {
  if (Platform.OS === 'web') {
    localStorage.removeItem(key);
  } else {
    await SecureStore.deleteItemAsync(key);
  }
}

let expiredSessionCleanup: Promise<void> | null = null;

async function expireSession(expectedSession = authSession) {
  if (authSession !== expectedSession) return;
  expiredSessionCleanup ??= (async () => {
    try {
      await clearAuth();
    } finally {
      if (authSession === expectedSession + 1) router.replace('/auth/login');
    }
  })().finally(() => {
    expiredSessionCleanup = null;
  });

  await expiredSessionCleanup;
}

export type Auth = {
  token: string | null;
  refreshToken: string | null;
  username: string | null;
  account_type?: string | null;
};

/**
 * Every API call needs the token. Reading the secure store is slow on a
 * phone, so the credentials are read once and kept in memory until they
 * change (setAuth / refreshAuth / clearAuth).
 */
let authInMemory: Promise<Auth | null> | null = null;
// Bumps when the account changes or the session is cleared. A request started
// for one account must not be retried with the next account's token.
let authSession = 0;

export function getAuthSessionGeneration(): number {
  return authSession;
}

// Serialize native storage mutations so an older asynchronous write cannot
// finish after a newer account installation or logout.
let mutationQueue: Promise<void> = Promise.resolve();
function mutateAuth<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(operation);
  mutationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
function assertSession(session: number) {
  if (authSession !== session)
    throw new Error('Session changed during request');
}

/** Forgets the credentials kept in memory (they stay in the secure store). */
export function resetAuthCache() {
  authInMemory = null;
}

// Guardar els tokens
export async function setAuth(
  username: string,
  accessToken: string,
  refreshToken: string | undefined,
  account_type = 'client',
) {
  const session = ++authSession;
  resetAuthCache();
  await mutateAuth(async () => {
    assertSession(session);
    const previousUsername = await getItem(USERNAME_KEY);
    if (previousUsername && previousUsername !== username) {
      await clearCurrentField();
      await clearQueryCache();
      clearGardenChats();
    }
    assertSession(session);
    try {
      await setItem(USERNAME_KEY, username);
      await setItem(TOKEN_KEY, accessToken);
      await setItem(ACCOUNT_TYPE_KEY, account_type);
      if (refreshToken) await setItem(REFRESH_TOKEN_KEY, refreshToken);
      else await removeItem(REFRESH_TOKEN_KEY);
    } finally {
      resetAuthCache();
    }
  });
}

async function readAuth(): Promise<Auth | null> {
  const token = await getItem(TOKEN_KEY);
  const refreshToken = await getItem(REFRESH_TOKEN_KEY);
  const username = await getItem(USERNAME_KEY);
  const account_type = await getItem(ACCOUNT_TYPE_KEY);

  if (!token && !refreshToken) {
    return null;
  }

  return {
    token,
    refreshToken,
    username,
    account_type,
  };
}

// Recuperar els tokens
export async function getAuth(): Promise<Auth | null> {
  await mutationQueue;
  if (!authInMemory) {
    const reading = readAuth();
    authInMemory = reading;
    // A failed read must not be remembered.
    reading.catch(() => {
      if (authInMemory === reading) {
        authInMemory = null;
      }
    });
  }
  return authInMemory;
}

// Renovar l'access token
export async function refreshAuth() {
  const session = authSession;
  await mutationQueue;
  assertSession(session);
  const refreshToken = await getItem(REFRESH_TOKEN_KEY);

  assertSession(session);
  if (!refreshToken) {
    await expireSession(session);
    throw new Error('No refresh token available');
  }

  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not configured');
  }

  const response = await fetch(`${API_URL.replace(/\/$/, '')}/api/v1/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      refresh_token: refreshToken,
    }).toString(),
  });

  if (authSession !== session) {
    throw new Error('Session changed during refresh');
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      await expireSession(session);
    }

    throw new Error(`Token refresh failed: ${response.status}`);
  }

  const data = await response.json();

  if (authSession !== session) {
    throw new Error('Session changed during refresh');
  }

  if (!data.access_token) {
    await expireSession(session);
    throw new Error('Refresh response does not contain access_token');
  }

  const username = await getItem(USERNAME_KEY);
  const account_type = await getItem(ACCOUNT_TYPE_KEY);
  await mutateAuth(async () => {
    assertSession(session);
    resetAuthCache();
    try {
      await setItem(TOKEN_KEY, data.access_token);
      if (data.refresh_token)
        await setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    } finally {
      resetAuthCache();
    }
  });
  assertSession(session);

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    username,
    account_type,
  };
}

let refreshInFlight: ReturnType<typeof refreshAuth> | null = null;

/** Sends an authenticated request and refreshes/retries once after a 401. */
export async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  accessToken?: string,
): Promise<Response> {
  const headers = new Headers(init.headers);
  const headerToken = headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const hasAuthorization = Boolean(accessToken ?? headerToken);

  if (!hasAuthorization) {
    return fetch(input, init);
  }

  // The stored token is canonical, so callers holding an older token still
  // automatically use the latest value after another request refreshes it.
  const session = authSession;
  const started = await getAuth();
  assertSession(session);
  const token = started?.token ?? accessToken ?? headerToken;
  if (!token) return fetch(input, init);

  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(input, { ...init, headers });

  assertSession(session);
  if (response.status !== 401) {
    return response;
  }

  // Logout or a different account happened while this request was in flight.
  assertSession(session);

  // A concurrent request may already have refreshed the shared token.
  const currentAuth = await getAuth();
  assertSession(session);
  if (currentAuth?.token && currentAuth.token !== token) {
    headers.set('Authorization', `Bearer ${currentAuth.token}`);
    const response = await fetch(input, { ...init, headers });
    assertSession(session);
    if (response.status === 401) {
      await expireSession(session);
    }
    return response;
  }

  try {
    refreshInFlight ??= refreshAuth().finally(() => {
      refreshInFlight = null;
    });
    const refreshed = await refreshInFlight;
    assertSession(session);
    headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
    const retryResponse = await fetch(input, { ...init, headers });
    assertSession(session);
    if (retryResponse.status === 401) {
      await expireSession(session);
    }
    return retryResponse;
  } catch {
    // A refresh may have deliberately expired this session. Preserve its 401,
    // but do not deliver an obsolete auth failure into a replacement account.
    if (authSession !== session && (await getAuth()) !== null)
      assertSession(session);
    // Keep the original 401 so the calling service can handle it as usual.
    return response;
  }
}

// Eliminar tota la informació d'autenticació
export async function clearAuth() {
  authSession += 1;
  resetAuthCache();
  await mutateAuth(async () => {
    try {
      await removeItem(TOKEN_KEY);
      await removeItem(REFRESH_TOKEN_KEY);
      await removeItem(USERNAME_KEY);
      await removeItem(ACCOUNT_TYPE_KEY);
      await clearCurrentField();
      await clearQueryCache();
      clearGardenChats();
    } finally {
      resetAuthCache();
    }
  });
}
