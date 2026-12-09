import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { summarize, summarizeRuns, type Attempt } from '../practice/stats';
import { clearAttempts, loadAttempts } from '../storage/db';

export function StatsPanel({ onBack }: { onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let live = true;
    loadAttempts().then(rows => { if (live) setAttempts(rows); }, (error: unknown) => {
      console.error('Loading stats failed', error);
      if (live) setFailed(true);
    });
    return () => { live = false; };
  }, []);

  const clear = () => {
    clearAttempts().then(() => { setAttempts([]); setConfirming(false); }, (error: unknown) => {
      console.error('Clearing stats failed', error);
      setFailed(true);
    });
  };
  const ms = (value: number | null) => value === null ? t('stats.none') : t('stats.ms', { ms: value });
  const percent = (value: number | null) => value === null ? t('stats.none') : `${Math.round(value * 100)}%`;
  const all = attempts ? summarize(attempts) : null;
  const runs = attempts ? summarizeRuns(attempts).slice(0, 10) : [];
  const date = new Intl.DateTimeFormat(i18n.language === 'zh' ? 'zh-CN' : 'en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <section className="stats" aria-labelledby="stats-title">
      <div className="listen-head">
        <h1 id="stats-title">{t('stats.title')}</h1>
        <button className="link" onClick={onBack}>{t('stats.back')}</button>
      </div>
      <p className="hint">{t('stats.local')}</p>
      {failed && <p className="mic-alert" role="alert">{t('stats.loadError')}</p>}
      {!attempts && !failed && <p>{t('stats.loading')}</p>}
      {all && all.attempts === 0 && <p data-testid="stats-empty">{t('stats.empty')}</p>}
      {all && all.attempts > 0 && <>
        <dl className="stat-cards" data-testid="stats-summary">
          <div><dt>{t('stats.accuracy')}</dt><dd data-testid="stats-accuracy">{percent(all.accuracy)}</dd><small>{t('stats.attempts', { count: all.attempts, timeouts: all.timeouts })}</small></div>
          <div><dt>{t('stats.average')}</dt><dd>{ms(all.averageMs)}</dd></div>
          <div><dt>{t('stats.slowest')}</dt><dd>{all.slowest ? all.slowest.note : t('stats.none')}</dd><small>{all.slowest ? ms(all.slowest.averageMs) : ''}</small></div>
          <div><dt>{t('stats.missed')}</dt><dd data-testid="stats-missed">{all.mostMissed ? all.mostMissed.note : t('stats.none')}</dd><small>{all.mostMissed ? `${all.mostMissed.misses}/${all.mostMissed.attempts}` : ''}</small></div>
        </dl>
        {all.timing.early + all.timing.on + all.timing.late > 0 && <p className="hint" data-testid="stats-timing">{t('stats.timing', all.timing)}</p>}
        <h2>{t('stats.runs')}</h2>
        <ol className="runs" data-testid="stats-runs">
          {runs.map(run => <li key={run.runId}>{t('stats.run', {
            date: date.format(run.startedAt), mode: run.kind === 'fretboard' ? t(run.timed ? 'stats.timed' : 'stats.free') : t(`stats.kind.${run.kind}`), count: run.attempts, accuracy: percent(run.accuracy), average: ms(run.averageMs)
          })}</li>)}
        </ol>
        <h2>{t('stats.notes')}</h2>
        <div className="table-scroll">
          <table>
            <thead><tr><th scope="col">{t('stats.note')}</th><th scope="col">{t('stats.tries')}</th><th scope="col">{t('stats.misses')}</th><th scope="col">{t('stats.averageCol')}</th></tr></thead>
            <tbody>{all.notes.map(note => <tr key={note.note}><th scope="row">{note.note}</th><td>{note.attempts}</td><td>{note.misses}</td><td>{ms(note.averageMs)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="metro-actions">
          {confirming
            ? <><button className="danger" data-testid="confirm-clear" onClick={clear}>{t('stats.confirmClear')}</button><button className="secondary" onClick={() => setConfirming(false)}>{t('stats.cancel')}</button></>
            : <button className="secondary" data-testid="clear-stats" onClick={() => setConfirming(true)}>{t('stats.clear')}</button>}
        </div>
      </>}
    </section>
  );
}
