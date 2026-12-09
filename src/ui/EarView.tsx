import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chordsPlan, notesPlan, progressionPlan, type PlaybackPlan } from '../audio/schedule';
import { progressions } from '../content';
import { createEarQuestion, EAR_MODES, earSound, explain, recordAnswer, type EarMode, type EarQuestion, type EarScore } from '../practice/ear';
import { chordToMidis } from '../theory/keys';
import { AudioStatus } from './KeysView';
import { usePlayback } from './usePlayback';

function planFor(question: EarQuestion, option: string): PlaybackPlan {
  const sound = earSound(question, option);
  if (sound.kind === 'notes') return notesPlan(sound.midis, false);
  if (question.mode === 'progression') return progressionPlan(sound.symbols, 110, 2);
  return chordsPlan(sound.symbols.map(symbol => ({ label: symbol, midis: chordToMidis(symbol) })));
}

/** First question is fixed (F → A, major third) so the page renders deterministically. */
function firstRandom(): () => number {
  const values = [0.45, 0.3];
  return () => values.shift() ?? Math.random();
}

const EMPTY_SCORE: EarScore = { answered: 0, correct: 0, streak: 0 };

/** onAnswer lets a running short practice count each first answer. */
export function EarView({ onAnswer }: { onAnswer?: (correct: boolean, answer: string) => void } = {}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<EarMode>('interval');
  const [question, setQuestion] = useState<EarQuestion>(() => createEarQuestion('interval', firstRandom()));
  const [picked, setPicked] = useState<string | null>(null);
  const [heard, setHeard] = useState(false);
  const [scores, setScores] = useState<Record<EarMode, EarScore>>({ interval: EMPTY_SCORE, quality: EMPTY_SCORE, progression: EMPTY_SCORE });
  const playback = usePlayback();
  const score = scores[mode];

  const optionLabel = (option: string): string => {
    if (question.mode === 'interval') return `${option} · ${t(`content.intervals.${option}`)}`;
    if (question.mode === 'quality') return t(`content.chordTypes.${option}`);
    const item = progressions.find(progression => progression.id === option);
    return item ? t(item.nameKey) : option;
  };
  const play = (option: string, id: string) => { setHeard(true); void playback.play(id, planFor(question, option)); };
  const newQuestion = (nextMode: EarMode) => {
    playback.stop(); setMode(nextMode); setQuestion(createEarQuestion(nextMode, Math.random)); setPicked(null); setHeard(false);
  };
  const answer = (option: string) => {
    if (picked) return;
    setPicked(option);
    setScores(current => ({ ...current, [mode]: recordAnswer(current[mode], option === question.answer) }));
    onAnswer?.(option === question.answer, question.answer);
  };
  const info = explain(question);
  const correct = picked === question.answer;

  return (
    <div className="module">
      <p className="eyebrow">{t('ear.eyebrow')}</p>
      <h1>{t('ear.title')}</h1>
      <p className="hint">{t('ear.intro')}</p>
      <div className="btn-row" role="group" aria-label={t('ear.modeLabel')}>
        {EAR_MODES.map(item => <button key={item} type="button" className="btn" aria-pressed={mode === item} onClick={() => newQuestion(item)}>
          {t(`ear.mode.${item}`)}
        </button>)}
      </div>
      <AudioStatus status={playback.status} />
      <section className="card" aria-labelledby="ear-question">
        <h2 id="ear-question" data-testid="ear-prompt">{t(`ear.prompt.${question.mode}`, { root: question.root })}</h2>
        <p className="progress" data-testid="ear-score">{t('ear.score', { ...score })}</p>
        <div className="btn-row">
          <button type="button" className="btn primary" disabled={playback.status === 'unsupported'} data-testid="ear-play"
            onClick={() => play(question.answer, 'ear-question')}>{heard ? t('ear.replay') : t('ear.play')}</button>
          <button type="button" className="btn" onClick={() => newQuestion(mode)} disabled={!picked}>{t('common.next')}</button>
        </div>
        {!heard && !picked && <p className="hint">{t('ear.listenFirst')}</p>}
        <div className="option-grid" role="group" aria-label={t('ear.options')}>
          {question.options.map(option => {
            const state = picked ? option === question.answer ? 'is-answer' : option === picked ? 'is-wrong' : '' : '';
            return <button key={option} type="button" className={`btn ${state}`} aria-pressed={picked === option} aria-disabled={Boolean(picked)}
              onClick={() => answer(option)}>
              {picked && option === question.answer && <span aria-hidden="true">✓ </span>}
              {picked && option === picked && option !== question.answer && <span aria-hidden="true">✗ </span>}
              {optionLabel(option)}
            </button>;
          })}
        </div>
        <div aria-live="polite" data-testid="ear-result">
          {picked && <>
            <p className="status-line">{correct ? t('ear.right') : t('ear.wrong', { answer: optionLabel(question.answer) })}</p>
            <p>{t(`ear.explain.${question.mode}`, { answer: optionLabel(info.answer), detail: info.detail })}</p>
            {!correct && <div className="btn-row">
              <button type="button" className="btn small" onClick={() => play(question.answer, 'ear-answer')}>▶ {t('ear.hearAnswer')}</button>
              <button type="button" className="btn small" onClick={() => play(picked, 'ear-picked')}>▶ {t('ear.hearPicked')}</button>
            </div>}
          </>}
        </div>
      </section>
    </div>
  );
}
