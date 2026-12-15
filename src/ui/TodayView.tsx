import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GOAL_TARGET, todayProgress, weakNotes, type Completion, type Goal, type GoalKind } from '../practice/goals';
import type { Attempt } from '../practice/stats';
import { loadAttempts, loadCompletions } from '../storage/db';
import type { NoteName } from '../theory/fretboard';
import { Icon } from './Icon';
import { BackupPanel } from './BackupPanel';
import './today.css';

type Data = { status: 'loading' } | { status: 'error' } | { status: 'ready'; attempts: Attempt[]; completions: Completion[] };
export type TodayLink = 'tuner' | 'free' | 'studio' | 'stats';

/** Home: one clear next step, finite short practices and only real, locally stored progress. */
export function TodayView({ goal, reachable, onStart, onResume, onOpen }: {
  goal: Goal | null;
  reachable: readonly NoteName[];
  onStart: (kind: GoalKind, focus?: NoteName[]) => void;
  onResume: () => void;
  onOpen: (link: TodayLink) => void;
}) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<Data>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([loadAttempts(), loadCompletions(8)]).then(
      ([attempts, completions]) => { if (alive) setData({ status: 'ready', attempts, completions }); },
      (error: unknown) => { console.error('Loading progress failed', error); if (alive) setData({ status: 'error' }); }
    );
    return () => { alive = false; };
  }, [attempt]);

  const running = goal && !goal.result ? goal : null;
  const ready = data.status === 'ready' ? data : null;
  const today = ready ? todayProgress(ready.completions, ready.attempts, Date.now()) : null;
  const weak = ready ? weakNotes(ready.attempts, reachable) : null;
  const time = (value: number) => new Date(value).toLocaleString(i18n.language === 'zh' ? 'zh-CN' : 'en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="today">
      <section className="today-hero" aria-labelledby="today-title">
        <p className="eyebrow">{t('today.eyebrow')}</p>
        <h1 id="today-title">{t('today.title')}</h1>
        {running ? <>
          <p>{t('today.resumeText', { name: t(`goal.kind.${running.kind}`), done: running.done, target: running.target })}</p>
          <button type="button" className="btn primary big" data-testid="today-resume" onClick={onResume}><Icon name="play" />{t('today.resume')}</button>
        </> : <>
          <p>{t('today.mainText', { count: GOAL_TARGET.fretboard })}</p>
          <button type="button" className="btn primary big" data-testid="today-start" onClick={() => onStart('fretboard')}><Icon name="fretboard" />{t('today.start', { count: GOAL_TARGET.fretboard })}</button>
        </>}
        <p className="today-summary" data-testid="today-summary" aria-live="polite">
          {data.status === 'loading' ? t('today.loading')
            : data.status === 'error' ? <>{t('today.loadError')} <button type="button" className="link inline" onClick={() => setAttempt(value => value + 1)}>{t('today.retry')}</button></>
            : today && (today.answers || today.completions) ? t('today.progress', { ...today })
            : t('today.emptyToday')}
        </p>
      </section>

      <section aria-labelledby="today-short">
        <h2 id="today-short">{t('today.shortTitle')}</h2>
        <div className="today-grid">
          <article className="today-card">
            <h3><Icon name="target" />{t('goal.kind.weak')}</h3>
            {!weak ? <p className="hint">{t('today.loading')}</p>
              : weak.status === 'insufficient' ? <p className="hint" data-testid="weak-status">{t('today.weakNeed', { have: weak.have, need: weak.need })}</p>
              : weak.status === 'none' ? <p className="hint" data-testid="weak-status">{t('today.weakNone', { checked: weak.checked })}</p>
              : <>
                <p data-testid="weak-status">{t('today.weakNotes', { notes: weak.notes.join(' · '), checked: weak.checked })}</p>
                <button type="button" className="btn" data-testid="today-weak" onClick={() => onStart('weak', weak.notes)}>{t('today.weakStart', { count: GOAL_TARGET.weak })}</button>
              </>}
          </article>
          <article className="today-card">
            <h3><Icon name="play" />{t('goal.kind.scale')}</h3>
            <p className="hint">{t('today.scaleText')}</p>
            <button type="button" className="btn" data-testid="today-scale" onClick={() => onStart('scale')}>{t('today.scaleStart')}</button>
          </article>
          <article className="today-card">
            <h3><Icon name="ear" />{t('goal.kind.ear')}</h3>
            <p className="hint">{t('today.earText', { count: GOAL_TARGET.ear })}</p>
            <button type="button" className="btn" data-testid="today-ear" onClick={() => onStart('ear')}>{t('today.earStart', { count: GOAL_TARGET.ear })}</button>
          </article>
        </div>
      </section>

      <section aria-labelledby="today-quick">
        <h2 id="today-quick">{t('today.quickTitle')}</h2>
        <div className="today-links">
          <button type="button" className="btn" data-testid="today-tuner" onClick={() => onOpen('tuner')}><Icon name="headphones" />{t('today.tuner')}</button>
          <button type="button" className="btn" data-testid="today-free" onClick={() => onOpen('free')}><Icon name="fretboard" />{t('today.free')}</button>
          <button type="button" className="btn" data-testid="today-studio" onClick={() => onOpen('studio')}><Icon name="library" />{t('today.studio')}</button>
          <button type="button" className="btn" data-testid="today-stats" onClick={() => onOpen('stats')}><Icon name="stats" />{t('stats.open')}</button>
        </div>
      </section>

      <section aria-labelledby="today-recent">
        <h2 id="today-recent">{t('today.recentTitle')}</h2>
        {ready && ready.completions.length > 0 ? <ul className="today-recent" data-testid="today-recent">
          {ready.completions.map(item => <li key={item.id}>
            <span><Icon name="check" /><strong>{t(`goal.kind.${item.kind}`)}</strong></span>
            <span>{t('today.recentScore', { correct: item.correct, total: item.total })}</span>
            <time dateTime={new Date(item.completedAt).toISOString()}>{time(item.completedAt)}</time>
          </li>)}
        </ul> : <p className="hint" data-testid="today-recent-empty">{data.status === 'ready' ? t('today.recentEmpty') : ''}</p>}
        <p className="hint">{t('today.localNote')}</p>
      </section>
      <BackupPanel />
    </div>
  );
}
