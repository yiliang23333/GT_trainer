import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import bravuraWoff from '@coderline/alphatab/font/Bravura.woff?url';
import bravuraWoff2 from '@coderline/alphatab/font/Bravura.woff2?url';

type RenderState = 'loading' | 'ready' | 'failed';

/**
 * Renders alphaTex with alphaTab (loaded on demand, display only: no worker, no alphaTab player).
 * Any load or render failure reports `failed` so the caller keeps the plain-text tab as the fallback.
 */
export function AlphaTabScore({ tex, label, onState }: { tex: string; label: string; onState?: (state: RenderState) => void }) {
  const { t } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RenderState>('loading');

  useEffect(() => {
    let disposed = false;
    let api: { destroy(): void } | null = null;
    const report = (next: RenderState) => { if (!disposed) { setState(next); onState?.(next); } };
    report('loading');
    import('@coderline/alphatab').then(alphaTab => {
      if (disposed || !host.current) return;
      const settings = new alphaTab.Settings();
      settings.core.useWorkers = false;
      settings.core.enableLazyLoading = false;
      settings.core.smuflFontSources = new Map([
        [alphaTab.FontFileFormat.Woff2, bravuraWoff2],
        [alphaTab.FontFileFormat.Woff, bravuraWoff]
      ]);
      settings.player.playerMode = alphaTab.PlayerMode.Disabled;
      settings.display.scale = 0.9;
      settings.display.staveProfile = alphaTab.StaveProfile.Tab;
      const created = new alphaTab.AlphaTabApi(host.current, settings);
      api = created;
      created.renderFinished.on(() => report('ready'));
      created.error.on(() => report('failed'));
      created.tex(tex);
    }).catch(() => report('failed'));
    return () => { disposed = true; api?.destroy(); };
  }, [tex, onState]);

  return (
    <div className="alphatab-wrap" data-state={state}>
      {state === 'loading' && <p className="hint">{t('phrases.loadingScore')}</p>}
      <div ref={host} className="alphatab-host" role="img" aria-label={label} hidden={state === 'failed'} data-testid="alphatab-host" />
    </div>
  );
}
