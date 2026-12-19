// Runs first: three needs it before any 3D view is created.
import '../polyfills/finalizationRegistry';

import { useEffect, useState } from 'react';
import { Appearance, Platform, View } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';

import AgritwinLoadingScreen from '../components/AgritwinLoadingScreen';
import GardenChatButton from '../components/garden-chat/GardenChatButton';

import {
  isProviderAccount,
  isProviderRoute,
  PROVIDER_MARKET_ROUTE,
} from '../services/accountType';
import { isAuthError } from '../services/api';
import { setupAppFocusRefetch } from '../services/appFocus';
import { clearAuth, getAuth, refreshAuth } from '../services/auth';
import { getCurrentField } from '../services/currentField';
import { applySavedLanguage } from '../services/language';
import {
  getCachedGardenPickerFields,
  loadGardenPickerFields,
} from '../services/gardenPicker';
import { preloadAppData } from '../services/queries';
import { queryClient } from '../services/queryClient';
import { persistOptions } from '../services/queryPersistence';
import {
  registerPushToken,
  setupNotifications,
} from '../services/pushNotifications';
import '../../i18n';
import { styles } from '@/styles/RootLayout.styles';

// Keep native screens in the light palette while returning from external
// checkout browsers. app.json also declares a light interface.
if (Platform.OS !== 'web') {
  Appearance.setColorScheme('light');
}

export default function RootLayout() {
  // Expo's generated route type narrows this to a one-item tuple here, while
  // nested routes (for example market/edit/[id]) return multiple segments.
  const segments = useSegments() as string[];
  const { t } = useTranslation();
  // The single loading screen of the app: shown while the session is
  // checked and, the first time, while all the data is loaded.
  const [preparing, setPreparing] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);

  useEffect(() => setupAppFocusRefetch(), []);
  useEffect(() => setupNotifications(), []);

  useEffect(() => {
    let active = true;

    async function checkAuth() {
      try {
        await routeBySession();
      } finally {
        if (active) {
          setLoadingProgress(1);
          setPreparing(false);
        }
      }
    }

    async function routeBySession() {
      await applySavedLanguage();
      let auth = await getAuth();
      if (active) setLoadingProgress(0.25);

      if (!auth?.token && auth?.refreshToken) {
        try {
          await refreshAuth();
          auth = await getAuth();
        } catch {
          await clearAuth();
          router.replace('/auth/login');
          return;
        }
      }

      if (!active) return;

      // A provider uses the market and their own products, not the client
      // garden screens. Keep this check here as well as in routeAfterAuth so
      // persisted sessions behave the same as a fresh login.
      if (auth?.token && isProviderAccount(auth.account_type)) {
        if (!isProviderRoute(segments)) {
          router.replace(PROVIDER_MARKET_ROUTE);
        }
        return;
      }

      if (auth?.token && auth.username) {
        void registerPushToken(auth.username);
      }

      const inAuthGroup = segments[0] === 'auth';
      const onCreateField = segments[0] === 'create-field';

      if (auth?.token && inAuthGroup) {
        await sendToApp();
        return;
      }

      if (auth?.token && !onCreateField) {
        await keepCreateFieldIfNeeded();
        return;
      }

      if (!auth?.token && !inAuthGroup) {
        router.replace('/auth/login');
      }
    }

    async function sendToApp() {
      // With the gardens saved from the last session the app opens at once;
      // the list is refreshed in the background.
      const cached = await getCachedGardenPickerFields();
      if (active) setLoadingProgress(0.5);
      if (!active) {
        return;
      }
      if (cached) {
        router.replace(
          cached.length === 0 ? '/create-field' : '/field-selection',
        );
        loadGardenPickerFields().catch(async (error: unknown) => {
          if (isAuthError(error)) {
            await clearAuth();
            router.replace('/auth/login');
          }
        });
        return;
      }

      // Nothing saved yet (first start or after logout): everything is
      // loaded once behind the loading screen, then every page is instant.
      setPreparing(true);
      try {
        const fields = await loadGardenPickerFields();
        if (active) setLoadingProgress(0.65);
        const current = await getCurrentField().catch(() => null);
        await preloadAppData(current?.id ?? null, i18next.language);
        if (active) setLoadingProgress(0.9);
        if (!active) {
          return;
        }
        router.replace(
          fields.length === 0 ? '/create-field' : '/field-selection',
        );
      } catch (error) {
        if (isAuthError(error)) {
          await clearAuth();
          router.replace('/auth/login');
          return;
        }
        router.replace('/field-selection');
      }
    }

    async function keepCreateFieldIfNeeded() {
      try {
        let fields = await loadGardenPickerFields();
        // A list saved before the first garden existed must not send the
        // user back to the form. Ask the server once before doing that.
        if (fields.length === 0) {
          fields = await loadGardenPickerFields(true);
        }
        if (!active) {
          return;
        }
        if (fields.length === 0) {
          router.replace('/create-field');
        }
      } catch (error) {
        if (isAuthError(error)) {
          await clearAuth();
          router.replace('/auth/login');
        }
      }
    }

    void checkAuth().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [segments]);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          presentation: 'card',
        }}
      />
      {/* Garden chat, reachable from every screen of the app (#393). */}
      {preparing ? null : <GardenChatButton segments={segments} />}
      {preparing ? (
        <View style={styles.loadingContainer}>
          <AgritwinLoadingScreen
            label={t('startup.loading')}
            progress={loadingProgress}
          />
        </View>
      ) : null}
    </PersistQueryClientProvider>
  );
}
