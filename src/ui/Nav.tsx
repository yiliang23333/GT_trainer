import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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

export function ModuleNav({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  const { t } = useTranslation();
  return (
    <nav className="module-nav" aria-label={t('nav.label')}>
      {VIEWS.map(item => (
        <button key={item} type="button" aria-current={view === item ? 'page' : undefined} onClick={() => onChange(item)}>
          {t(`nav.${item}`)}
        </button>
      ))}
    </nav>
  );
}
