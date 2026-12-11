import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { loadPrefs } from '../storage/prefs';
import audioEn from './audio.en.json';
import audioZh from './audio.zh.json';
import songsEn from './songs.en.json';
import songsZh from './songs.zh.json';
import en from './en.json';
import enModules from './en.modules.json';
import jamEn from './jam.en.json';
import jamZh from './jam.zh.json';
import practiceEn from './practice.en.json';
import practiceZh from './practice.zh.json';
import studioEn from './studio.en.json';
import studioZh from './studio.zh.json';
import zh from './zh.json';
import zhModules from './zh.modules.json';

// Theory-module strings (*.modules.json), practice-tool strings (practice.*.json: metronome,
// drills, stats), Studio strings (studio.*.json) Jam strings (jam.*.json) and audio bar/amp strings (audio.*.json) and imported-stem strings (songs.*.json) live in their own files and are merged into
// the default namespace.
void i18n.use(initReactI18next).init({
  resources: {
    zh: { translation: { ...zh, ...zhModules, ...practiceZh, ...studioZh, ...jamZh, ...audioZh, ...songsZh } },
    en: { translation: { ...en, ...enModules, ...practiceEn, ...studioEn, ...jamEn, ...audioEn, ...songsEn } }
  },
  lng: loadPrefs().prefs.lang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
});

export default i18n;
