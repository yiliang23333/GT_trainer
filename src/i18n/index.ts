import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import zh from './zh.json';
import practiceEn from './practice.en.json';
import practiceZh from './practice.zh.json';

// Practice-tool strings (metronome, drills, stats) live in their own files and are merged
// into the default namespace so keys stay simple.
void i18n.use(initReactI18next).init({
  resources: { zh: { translation: { ...zh, ...practiceZh } }, en: { translation: { ...en, ...practiceEn } } },
  lng: 'zh',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
});

export default i18n;
