import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import './modules.css';

export const VIEWS = ['fretboard', 'scales', 'chords', 'keys', 'ear', 'phrases', 'studio'] as const;
export type View = typeof VIEWS[number];

const parse = (hash: string): View => {
  const value = hash.replace(/^#\/?/, '');
  return (VIEWS as readonly string[]).includes(value) ? value as View : 'fretboard';
};

/** Hash-based module switch: works under the /GT_trainer/ project path and offline without a router. */
export function useHashView(): [View, (view: View) => void] {
  const [view, setView] = useState<View>(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setView(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [view, next => {
    if (next === view) return;
    window.location.hash = next === 'fretboard' ? '' : `/${next}`;
    setView(next);
    window.scrollTo({ top: 0 });
  }];
}

/** Visual grouping only; every view in VIEWS appears exactly once and the fretboard stays first. */
export const NAV_GROUPS: readonly { id: 'practice' | 'learn' | 'record'; views: readonly View[] }[] = [
  { id: 'practice', views: ['fretboard', 'ear'] },
  { id: 'learn', views: ['scales', 'chords', 'keys', 'phrases'] },
  { id: 'record', views: ['studio'] },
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
