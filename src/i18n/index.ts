import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { loadPrefs } from '../storage/prefs';
import en from './en.json';
import enModules from './en.modules.json';
import practiceEn from './practice.en.json';
import practiceZh from './practice.zh.json';
import studioEn from './studio.en.json';
import studioZh from './studio.zh.json';
import zh from './zh.json';
import zhModules from './zh.modules.json';

// Theory-module strings (*.modules.json), practice-tool strings (practice.*.json: metronome,
// drills, stats) and Studio strings (studio.*.json) live in their own files and are merged into
// the default namespace.
void i18n.use(initReactI18next).init({
  resources: {
    zh: { translation: { ...zh, ...zhModules, ...practiceZh, ...studioZh } },
    en: { translation: { ...en, ...enModules, ...practiceEn, ...studioEn } }
  },
  lng: loadPrefs().prefs.lang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
});

export default i18n;
