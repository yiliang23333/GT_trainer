import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import enModules from './en.modules.json';
import zh from './zh.json';
import zhModules from './zh.modules.json';

// Module strings live in *.modules.json so the original note-finding strings can evolve independently.
void i18n.use(initReactI18next).init({
  resources: { zh: { translation: { ...zh, ...zhModules } }, en: { translation: { ...en, ...enModules } } },
  lng: 'zh',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
});

export default i18n;
