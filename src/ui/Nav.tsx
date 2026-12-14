import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { Icon } from './Icon';
import { studioHasUnsaved } from './studioGuard';
import './modules.css';

export const VIEWS = ['today', 'fretboard', 'scales', 'chords', 'keys', 'harmony', 'ear', 'phrases', 'jam', 'studio', 'songs'] as const;
export type View = typeof VIEWS[number];

const parse = (hash: string): View => {
  const value = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  return (VIEWS as readonly string[]).includes(value) ? value as View : 'today';
};

/**
 * Hash-based module switch: works under the /GT_trainer/ project path and offline without a router.
 * An empty or unknown hash opens Today; the note-finding practice lives at #/fretboard.
 */
const hashFor = (view: View) => view === 'today' ? '' : `/${view}`;

/** Parameters after ? in the hash (e.g. #/jam?phrase=id), used for cross-module links. */
export function hashQuery(): URLSearchParams {
  const index = window.location.hash.indexOf('?');
  return new URLSearchParams(index >= 0 ? window.location.hash.slice(index + 1) : '');
}

/** Views that own the shared Studio audio engine and may hold unsaved audio. */
const AUDIO_VIEWS: readonly View[] = ['studio', 'jam'];
const mayLeave = (from: View, to: View) =>
  !AUDIO_VIEWS.includes(from) || to === from || !studioHasUnsaved() || window.confirm(i18next.t('library.leaveConfirm'));

export function useHashView(): [View, (view: View) => void] {
  const [view, setView] = useState<View>(() => parse(window.location.hash));
  // Updated synchronously so the hashchange caused by our own switch is recognised as a no-op.
  const current = useRef(view);
  useEffect(() => {
    const onChange = () => {
      const next = parse(window.location.hash);
      if (next === current.current) return;
      // Browser Back/Forward already moved the URL: if the user cancels, put Studio back in the address bar.
      if (!mayLeave(current.current, next)) { window.location.hash = hashFor(current.current); return; }
      current.current = next;
      setView(next);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [view, next => {
    if (next === current.current || !mayLeave(current.current, next)) return;
    current.current = next;
    window.location.hash = hashFor(next);
    setView(next);
    window.scrollTo({ top: 0 });
  }];
}

/** Visual grouping only; every view in VIEWS appears exactly once and Today stays first. */
export const NAV_GROUPS: readonly { id: 'practice' | 'learn' | 'record'; views: readonly View[] }[] = [
  { id: 'practice', views: ['today', 'fretboard', 'ear'] },
  { id: 'learn', views: ['scales', 'chords', 'keys', 'harmony', 'phrases'] },
  { id: 'record', views: ['jam', 'studio', 'songs'] },
];

export function ModuleNav({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  const { t } = useTranslation();
  return (
    <nav className="module-nav" aria-label={t('nav.label')}>
      {NAV_GROUPS.map(group => (
        <div key={group.id} className="nav-group" role="group" aria-labelledby={`nav-group-${group.id}`}>
          <p className="nav-group-label" id={`nav-group-${group.id}`}>{t(`nav.group.${group.id}`)}</p>
          {group.views.map(item => (
            <button key={item} type="button" aria-label={t(`nav.${item}`)} aria-current={view === item ? 'page' : undefined} onClick={() => onChange(item)}>
              <Icon name={item} />
              <span className="nav-full" aria-hidden="true">{t(`nav.${item}`)}</span>
              <span className="nav-short" aria-hidden="true">{t(`nav.short.${item}`)}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
