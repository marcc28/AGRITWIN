import i18n from 'i18next';

const APP_LANGUAGES = ['ca', 'es', 'en', 'it'];

/** Language the screens are showing, limited to the ones the app speaks. */
export function requestLanguage(): string {
  const code = String(i18n.resolvedLanguage || i18n.language || 'en')
    .slice(0, 2)
    .toLowerCase();
  return APP_LANGUAGES.includes(code) ? code : 'en';
}
