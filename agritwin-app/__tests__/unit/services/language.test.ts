import i18n from 'i18next';
import { Platform } from 'react-native';

import { getMe, updateMe } from '../../../src/services/api';
import {
  applySavedLanguage,
  deviceLanguage,
  keepLanguageInNewAccount,
  saveLanguage,
} from '../../../src/services/language';

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
}));

jest.mock('i18next', () => {
  const instance = {
    language: 'ca',
    changeLanguage: jest.fn(async (language: string) => {
      instance.language = language;
    }),
  };
  return { __esModule: true, default: instance };
});

jest.mock('../../../src/services/api', () => ({
  getMe: jest.fn(),
  updateMe: jest.fn(),
}));

const mockedGetMe = getMe as jest.MockedFunction<typeof getMe>;
const mockedUpdateMe = updateMe as jest.MockedFunction<typeof updateMe>;

const me = {
  username: 'cinta',
  email: 'cinta@test.com',
  name: 'Cinta',
  language: 'ca',
  notifications_enabled: true,
  weather_alerts_enabled: false,
};

function setPlatform(os: string) {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
}

function setBrowserLanguages(languages: string[]) {
  Object.defineProperty(global, 'navigator', {
    value: { languages, language: languages[0] ?? '' },
    configurable: true,
  });
}

function setPhoneLocale(locale: string) {
  jest.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
    resolvedOptions: () => ({ locale }),
  } as unknown as Intl.DateTimeFormat);
}

describe('language', () => {
  const originalOS = Platform.OS;
  const originalNavigator = global.navigator;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockStore.clear();
    i18n.language = 'ca';
    setPlatform('ios');
  });

  afterAll(() => {
    setPlatform(originalOS);
    Object.defineProperty(global, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  describe('deviceLanguage', () => {
    it.each([
      ['es-ES', 'es'],
      ['it-IT', 'it'],
    ])('uses the phone language %s', (locale, expected) => {
      setPhoneLocale(locale);

      expect(deviceLanguage()).toBe(expected);
    });

    it('uses English when the phone language is not in the app', () => {
      setPhoneLocale('fr-FR');

      expect(deviceLanguage()).toBe('en');
    });

    it('uses the first browser language that the app has on the web', () => {
      setPlatform('web');
      setBrowserLanguages(['fr-FR', 'en-US', 'es']);

      expect(deviceLanguage()).toBe('en');
    });

    it('uses English on the web when no browser language is in the app', () => {
      setPlatform('web');
      setBrowserLanguages(['de-DE']);

      expect(deviceLanguage()).toBe('en');
    });
  });

  describe('saved language', () => {
    it('keeps the phone language on a new install', async () => {
      setPhoneLocale('es-ES');
      i18n.language = deviceLanguage();

      await applySavedLanguage();

      expect(i18n.changeLanguage).not.toHaveBeenCalled();
      expect(i18n.language).toBe('es');
    });

    it('uses the language the user chose before', async () => {
      await saveLanguage('it');

      await applySavedLanguage();

      expect(i18n.changeLanguage).toHaveBeenCalledWith('it');
    });

    it('saves and reads the language on the web', async () => {
      setPlatform('web');
      const storage = new Map<string, string>();
      Object.defineProperty(global, 'localStorage', {
        value: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, value: string) => storage.set(key, value),
        },
        configurable: true,
      });

      await saveLanguage('en');
      await applySavedLanguage();

      expect(storage.get('agritwin_language')).toBe('en');
      expect(i18n.changeLanguage).toHaveBeenCalledWith('en');
    });
  });

  describe('keepLanguageInNewAccount', () => {
    it('saves the language of the app in a new account', async () => {
      i18n.language = 'es';
      mockedGetMe.mockResolvedValue(me);

      await keepLanguageInNewAccount();

      expect(mockedUpdateMe).toHaveBeenCalledWith({
        name: 'Cinta',
        language: 'es',
        notifications_enabled: true,
        weather_alerts_enabled: false,
      });
    });
  });
});
