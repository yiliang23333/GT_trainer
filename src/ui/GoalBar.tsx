import { useTranslation } from 'react-i18next';
import type { Goal } from '../practice/goals';
import { Icon } from './Icon';

export type GoalSave = 'idle' | 'saving' | 'saved' | 'error';

/** Progress of the running short practice, and its real result once finished. */
export function GoalBar({ goal, save, onExit, onRetry, onToday, onAgain }: {
  goal: Goal;
  save: GoalSave;
  onExit: () => void;
  onRetry: () => void;
  onToday: () => void;
  onAgain: () => void;
}) {
  const { t } = useTranslation();
  const name = t(`goal.kind.${goal.kind}`);
  if (!goal.result) {
    const shown = goal.kind === 'scale' ? 0 : goal.done;
    return (
      <section className="goal-bar" aria-label={t('goal.running', { name })} data-testid="goal-bar">
        <div className="goal-head">
          <p><Icon name="target" /><strong>{name}</strong> <span data-testid="goal-progress">{goal.kind === 'scale' ? t('goal.scaleHint') : t('goal.count', { done: shown, target: goal.target })}</span></p>
          <button type="button" className="link" onClick={onExit}>{t('goal.exit')}</button>
        </div>
        {goal.kind !== 'scale' && <progress max={goal.target} value={shown} aria-label={t('goal.count', { done: shown, target: goal.target })} />}
        {goal.focus && <p className="hint">{t('goal.focus', { notes: goal.focus.join(' · ') })}</p>}
      </section>
    );
  }
  const { total, correct } = goal.result;
  const average = goal.reactions.length ? Math.round(goal.reactions.reduce((sum, value) => sum + value, 0) / goal.reactions.length) : null;
  const missed = [...new Set(goal.misses)];
  return (
    <section className="goal-bar done" aria-labelledby="goal-done-title" data-testid="goal-result">
      <div className="goal-head">
        <h2 id="goal-done-title"><Icon name="check" />{t('goal.doneTitle', { name })}</h2>
      </div>
      <p className="goal-score" data-testid="goal-score">{t('goal.score', { correct, total, percent: total ? Math.round((correct / total) * 100) : 0 })}</p>
      {average !== null && <p>{t('goal.average', { ms: average })}</p>}
      {goal.kind !== 'ear' && <p>{missed.length ? t('goal.missed', { notes: missed.join(' · ') }) : t('goal.noMisses')}</p>}
      <p className="hint" role="status" data-testid="goal-save">{t(`goal.save.${save}`)}</p>
      <div className="btn-row">
        <button type="button" className="btn primary" onClick={onToday}>{t('goal.toToday')}</button>
        <button type="button" className="btn" onClick={onAgain}>{t('goal.again')}</button>
        {save === 'error' && <button type="button" className="btn" onClick={onRetry}>{t('goal.retry')}</button>}
      </div>
    </section>
  );
}
