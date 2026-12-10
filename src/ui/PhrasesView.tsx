import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { phrasePlan } from '../audio/schedule';
import { PHRASE_BEATS_PER_BAR, PHRASE_PARTS, phrases, STYLES, type PhraseDef, type PhrasePart, type Style } from '../content';
import { clampJamBpm } from '../audio/jamPattern';
import { getScale } from '../theory/scales';
import { phraseNotes, toAlphaTex, toTextTab } from '../theory/tab';
import { isLessonStep, LESSON_STEPS, loadPhraseProgress, parsePhraseBpm, PHRASE_MAX_BPM, PHRASE_MIN_BPM, savePhraseProgress, type LessonStep, type PhraseProgress } from '../storage/phraseProgress';
import { AlphaTabScore } from './AlphaTabScore';
import { Icon } from './Icon';
import { AudioStatus } from './KeysView';
import { hashQuery } from './Nav';
import { usePlayback } from './usePlayback';
import './phrases.css';

type ScoreState = 'loading' | 'ready' | 'failed';

const KNOWN_IDS = new Set(phrases.map(item => item.id));
/** Slow practice starts at about 60% of the written tempo (never below the slider minimum). */
export const slowTempo = (bpm: number) => Math.max(40, Math.round((bpm * 0.6) / 4) * 4);

function defaultTempo(phrase: PhraseDef, step: LessonStep): number {
  return step === 'listen' ? phrase.bpm : slowTempo(phrase.bpm);
}

/** One explicit practice tempo per lesson: the address (?bpm, e.g. back from Jam) wins, then the saved lesson, then the step default. */
function initialLesson(stored: PhraseProgress): { phrase: PhraseDef; step: LessonStep; bpm: number } {
  const query = hashQuery();
  const linked = phrases.find(item => item.id === query.get('id'));
  const linkedBpm = parsePhraseBpm(query.get('bpm'));
  if (linked) {
    const raw = query.get('step');
    const step = isLessonStep(raw) ? raw : 'listen';
    const saved = stored.current?.id === linked.id && stored.current.step === step ? stored.current.bpm : undefined;
    return { phrase: linked, step, bpm: linkedBpm ?? saved ?? defaultTempo(linked, step) };
  }
  const resumed = stored.current ? phrases.find(item => item.id === stored.current?.id) : undefined;
  if (resumed && stored.current) return { phrase: resumed, step: stored.current.step, bpm: stored.current.bpm ?? defaultTempo(resumed, stored.current.step) };
  return { phrase: phrases[0]!, step: 'listen', bpm: phrases[0]!.bpm };
}

export function PhrasesView() {
  const { t } = useTranslation();
  const [loaded] = useState(() => loadPhraseProgress(KNOWN_IDS));
  const [progress, setProgress] = useState<PhraseProgress>(loaded.progress);
  const [storageOk, setStorageOk] = useState(loaded.ok);
  const [start] = useState(() => initialLesson(loaded.progress));
  const [phraseId, setPhraseId] = useState(start.phrase.id);
  const [step, setStep] = useState<LessonStep>(start.step);
  const phrase = phrases.find(item => item.id === phraseId) ?? phrases[0]!;
  const part = phrase.part;
  const style = phrase.style;
  const inPart = phrases.filter(item => item.part === part);
  const visible = inPart.filter(item => item.style === style);
  const [tempo, setTempo] = useState<number>(start.bpm);
  const [scoreState, setScoreState] = useState<ScoreState>('loading');
  const playback = usePlayback();
  const onScoreState = useCallback((state: ScoreState) => setScoreState(state), []);

  const jamBpm = clampJamBpm(tempo);
  const tex = useMemo(() => toAlphaTex(phrase.events, phrase.bpm, PHRASE_BEATS_PER_BAR), [phrase]);
  const textTab = useMemo(() => toTextTab(phrase.events, PHRASE_BEATS_PER_BAR).join('\n'), [phrase]);
  const notes = useMemo(() => phraseNotes(phrase.events).notes, [phrase]);
  const scale = getScale(phrase.root, phrase.scale);
  const playing = playback.playingId === `phrase-${phrase.id}`;
  const practised = progress.practised.includes(phrase.id);
  const prerequisite = phrase.prerequisite ? phrases.find(item => item.id === phrase.prerequisite) : undefined;
  const order = phrases.filter(item => item.part === part);
  const next = order[order.indexOf(phrase) + 1] ?? phrases.find(item => item.part > part);
  const stepIndex = LESSON_STEPS.indexOf(step);

  // Keep the address and the saved position on the same lesson, so Back/refresh/deep links return here.
  useEffect(() => {
    const target = `#/phrases?id=${encodeURIComponent(phrase.id)}&step=${step}&bpm=${tempo}`;
    if (window.location.hash !== target) window.history.replaceState(window.history.state, '', target);
  }, [phrase.id, step, tempo]);

  const persist = (value: PhraseProgress) => {
    setProgress(value);
    setStorageOk(savePhraseProgress(value));
  };
  useEffect(() => {
    const current = progress.current;
    if (current?.id === phrase.id && current.step === step && current.bpm === tempo) return;
    persist({ ...progress, current: { id: phrase.id, step, bpm: tempo } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phrase.id, step, tempo]);

  // Never let notes scheduled at an old tempo keep sounding under a new tempo label.
  const changeTempo = (value: number) => {
    playback.stop();
    setTempo(parsePhraseBpm(value) ?? tempo);
  };
  const choose = (id: string, nextStep: LessonStep = 'listen') => {
    playback.stop();
    const target = phrases.find(item => item.id === id) ?? phrase;
    setPhraseId(id);
    setStep(nextStep);
    setTempo(defaultTempo(target, nextStep));
  };
  const goStep = (value: LessonStep) => {
    if (value === step) return;
    playback.stop();
    setStep(value);
    if (value === 'listen') setTempo(phrase.bpm);
    // Entering slow practice from the demo starts at the slow default; a tempo the learner picked is kept otherwise.
    if (value === 'slow' && step === 'listen') setTempo(slowTempo(phrase.bpm));
  };
  const choosePart = (value: PhrasePart) => {
    const first = phrases.find(item => item.part === value && item.style === style) ?? phrases.find(item => item.part === value);
    if (first) choose(first.id);
  };
  const chooseStyle = (value: Style) => {
    const first = inPart.find(item => item.style === value) ?? phrases.find(item => item.style === value);
    if (first) choose(first.id);
  };
  const togglePractised = () => persist({
    ...progress,
    practised: practised ? progress.practised.filter(id => id !== phrase.id) : [...progress.practised, phrase.id]
  });
  const partDone = (value: PhrasePart) => phrases.filter(item => item.part === value && progress.practised.includes(item.id)).length;
  const partSize = (value: PhrasePart) => phrases.filter(item => item.part === value).length;

  return (
    <div className="module phrases">
      <p className="eyebrow">{t('phrases.eyebrow')}</p>
      <h1>{t('phrases.title')}</h1>
      <p className="hint">{t('phrases.intro')}</p>
      {!storageOk && <p className="notice phrase-notice" role="alert" data-testid="phrase-storage-error"><Icon name="alert" />{t('phrases.lesson.storageError')}</p>}

      <div className="part-tabs" role="group" aria-label={t('phrases.lesson.partLabel')}>
        {PHRASE_PARTS.map(value => <button key={value} type="button" className="part-tab" aria-pressed={part === value} data-testid={`phrase-part-${value}`} onClick={() => choosePart(value)}>
          <strong>{t(`phrases.lesson.part${value}`)}</strong>
          <span>{t(`phrases.lesson.part${value}Note`)}</span>
          <span className="part-count">{t('phrases.lesson.practisedCount', { done: partDone(value), total: partSize(value) })}</span>
        </button>)}
      </div>

      <div className="btn-row" role="group" aria-label={t('phrases.styleLabel')}>
        {STYLES.map(item => <button key={item} type="button" className="btn small" aria-pressed={style === item} onClick={() => chooseStyle(item)}>{t(`content.styles.${item}.name`)}</button>)}
      </div>
      <div className="lesson-list" role="group" aria-label={t('phrases.phraseLabel')}>
        {visible.map(item => {
          const done = progress.practised.includes(item.id);
          return <button key={item.id} type="button" className="btn small" aria-pressed={item.id === phrase.id} data-testid="phrase-lesson" data-phrase={item.id} onClick={() => choose(item.id)}>
            {done && <Icon name="check" />}{t(item.titleKey)}{done && <span className="visually-hidden"> ({t('phrases.lesson.practised')})</span>}
          </button>;
        })}
      </div>

      <article className="card" data-testid="phrase-card" data-phrase={phrase.id} data-step={step}>
        <p className="eyebrow">{t(`phrases.lesson.part${part}`)} · {t(`content.styles.${style}.name`)} · {t('phrases.lesson.difficulty', { level: phrase.difficulty })}</p>
        <h2>{t(phrase.titleKey)}</h2>
        <p>{t(phrase.noteKey)}</p>
        <p className="lesson-goal"><Icon name="target" /><span><strong>{t('phrases.lesson.goal')}</strong> {t(`${phrase.lessonKey}.goal`)}</span></p>
        {prerequisite && <p className="hint" data-testid="phrase-prerequisite">{t('phrases.lesson.prerequisite')}{' '}
          <button type="button" className="link-button" onClick={() => choose(prerequisite.id)}>{t(prerequisite.titleKey)}</button>
          {' '}{t('phrases.lesson.notLocked')}</p>}
        <dl className="facts">
          <dt>{t('phrases.scale')}</dt><dd data-testid="phrase-scale">{phrase.root} {t(`content.scales.${phrase.scale}`)} ({scale.notes.join(' ')})</dd>
          <dt>{t('phrases.chords')}</dt><dd data-testid="phrase-chords">{phrase.chords.join(' · ')}</dd>
        </dl>

        <ol className="lesson-steps" aria-label={t('phrases.lesson.stepsLabel')}>
          {LESSON_STEPS.map((value, index) => <li key={value}>
            <button type="button" aria-current={step === value ? 'step' : undefined} data-testid={`phrase-step-${value}`} onClick={() => goStep(value)}>
              <span className="step-number">{index + 1}</span>{t(`phrases.lesson.step.${value}`)}
            </button>
          </li>)}
        </ol>
        <section className="lesson-step" aria-live="polite" data-testid="phrase-step-panel">
          <h3>{t('phrases.lesson.stepTitle', { number: stepIndex + 1, name: t(`phrases.lesson.step.${step}`) })}</h3>
          {step === 'listen' && <>
            <p>{t('phrases.lesson.listenHow')}</p>
            <p className="hint"><strong>{t('phrases.lesson.why')}</strong> {t(`${phrase.lessonKey}.why`)}</p>
          </>}
          {step === 'slow' && <>
            <p>{t(`${phrase.lessonKey}.slow`)}</p>
            <p className="hint">{t('phrases.lesson.slowTempo', { slow: slowTempo(phrase.bpm), bpm: phrase.bpm })}</p>
          </>}
          {step === 'apply' && <>
            <p>{t('phrases.lesson.applyHow', { bpm: jamBpm })}</p>
            <p><strong>{t('phrases.lesson.variation')}</strong> {t(`${phrase.lessonKey}.variation`)}</p>
          </>}
        </section>

        <AudioStatus status={playback.status} />
        <div className="controls">
          <label>{t('keys.tempo', { bpm: tempo })}
            <input type="range" min={PHRASE_MIN_BPM} max={PHRASE_MAX_BPM} step={2} value={tempo} data-testid="phrase-tempo" onChange={event => changeTempo(Number(event.target.value))} />
          </label>
        </div>
        <div className="btn-row">
          <button type="button" className={step === 'apply' ? 'btn' : 'btn primary'} disabled={playback.status === 'unsupported'} data-testid="phrase-play"
            onClick={() => void playback.play(`phrase-${phrase.id}`, phrasePlan(notes, tempo))}>{playing ? t('keys.restart') : t('keys.play')}</button>
          <button type="button" className="btn" disabled={!playback.playingId} data-testid="phrase-stop" onClick={playback.stop}>{t('keys.stop')}</button>
          <a className={step === 'apply' ? 'btn primary' : 'btn'} href={`#/jam?phrase=${encodeURIComponent(phrase.id)}&bpm=${jamBpm}`} data-testid="phrase-jam" onClick={playback.stop}>{t('jam.withBacking')}</a>
        </div>
        <div className="btn-row lesson-nav">
          <button type="button" className="btn" aria-pressed={practised} data-testid="phrase-practised" onClick={togglePractised}>
            {practised && <Icon name="check" />}{t(practised ? 'phrases.lesson.practisedOn' : 'phrases.lesson.markPractised')}
          </button>
          {step !== 'apply'
            ? <button type="button" className="btn" data-testid="phrase-next-step" onClick={() => goStep(LESSON_STEPS[stepIndex + 1]!)}>{t('phrases.lesson.nextStep', { name: t(`phrases.lesson.step.${LESSON_STEPS[stepIndex + 1]!}`) })}</button>
            : next && <button type="button" className="btn" data-testid="phrase-next-lesson" onClick={() => choose(next.id)}>{t('phrases.lesson.nextLesson', { title: t(next.titleKey) })}</button>}
        </div>
        <p className="hint">{t('phrases.lesson.selfReport')}</p>

        <ol className="phrase-notes" aria-label={t('phrases.noteList')}>
          {phrase.events.filter(event => event.kind === 'note').map((event, index) => {
            const current = playing && playback.slot === index;
            return <li key={index} aria-current={current ? 'step' : undefined} className={current ? 'current' : ''}>
              {t('position', { string: event.kind === 'note' ? event.string : 0, fret: event.kind === 'note' ? event.fret : 0 })}
            </li>;
          })}
        </ol>
        <h3>{t('phrases.tab')}</h3>
        <p className="hint" data-testid="phrase-score-tempo">{t('phrases.lesson.scoreTempo', { bpm: phrase.bpm, tempo })}</p>
        <AlphaTabScore key={phrase.id} tex={tex} label={t('phrases.scoreLabel', { title: t(phrase.titleKey) })} onState={onScoreState} />
        {scoreState === 'failed' && <p className="hint" data-testid="phrase-fallback">{t('phrases.fallback')}</p>}
        <details open={scoreState === 'failed'}>
          <summary>{t('phrases.textTab')}</summary>
          <pre className="tab-view" data-testid="phrase-text-tab">{textTab}</pre>
        </details>
      </article>
    </div>
  );
}
