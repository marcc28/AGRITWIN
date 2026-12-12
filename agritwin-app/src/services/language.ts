import * as SecureStore from 'expo-secure-store';
import i18n from 'i18next';
import { Platform } from 'react-native';

import { getMe, updateMe } from './api';

const LANGUAGE_KEY = 'agritwin_language';

export const SUPPORTED_LANGUAGES = ['ca', 'es', 'en', 'it'] as const;
export const DEFAULT_LANGUAGE = 'en';

type Language = (typeof SUPPORTED_LANGUAGES)[number];

function supported(value: string | null | undefined): Language | null {
  const code = value?.slice(0, 2).toLowerCase();
  return SUPPORTED_LANGUAGES.find((language) => language === code) ?? null;
}

function phoneLocales(): string[] {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    return [...(navigator.languages ?? []), navigator.language];
  }
  try {
    return [Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return [];
  }
}

/** The phone language when the app has it, otherwise English. */
export function deviceLanguage(): Language {
  for (const locale of phoneLocales()) {
    const language = supported(locale);
    if (language) {
      return language;
    }
  }
  return DEFAULT_LANGUAGE;
}

async function readSaved(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage === 'undefined'
      ? null
      : localStorage.getItem(LANGUAGE_KEY);
  }
  return SecureStore.getItemAsync(LANGUAGE_KEY);
}

/** Remembers the language the user chose on this phone. */
export async function saveLanguage(value: string): Promise<void> {
  const language = supported(value);
  if (!language) {
    return;
  }
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem(LANGUAGE_KEY, language);
    } else {
      await SecureStore.setItemAsync(LANGUAGE_KEY, language);
    }
  } catch {
    // The language still changes; it is only not remembered.
  }
}

/**
 * Uses the language the user chose before. On a new install there is none
 * and the phone language stays.
 */
export async function applySavedLanguage(): Promise<void> {
  const saved = supported(await readSaved().catch(() => null));
  if (saved && saved !== i18n.language) {
    await i18n.changeLanguage(saved);
  }
}

/**
 * A new account starts with the language the app already shows, so opening
 * the profile later does not change it to the default one.
 */
export async function keepLanguageInNewAccount(): Promise<void> {
  try {
    const me = await getMe();
    const language = supported(i18n.language) ?? DEFAULT_LANGUAGE;
    if (me.language === language) {
      return;
    }
    await updateMe({
      name: me.name,
      language,
      notifications_enabled: me.notifications_enabled,
      weather_alerts_enabled: me.weather_alerts_enabled,
    });
  } catch {
    // The user can still change it in the profile.
  }
}
