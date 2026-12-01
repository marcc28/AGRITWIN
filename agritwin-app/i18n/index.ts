import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import ca from './locales/ca.json';
import es from './locales/es.json';
import en from './locales/en.json';
import it from './locales/it.json';
import { DEFAULT_LANGUAGE, deviceLanguage } from '../src/services/language';

i18n
  .use(initReactI18next)
  .init({
    compatibilityJSON: 'v4',
    resources: {
      ca: { translation: ca },
      es: { translation: es },
      en: { translation: en },
      it: { translation: it },
    },
    lng: deviceLanguage(),
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: {
      escapeValue: false,
    },
  })
  .catch((error: unknown) => {
    console.error('Error inicialitzant i18n:', error);
  });

export default i18n;
