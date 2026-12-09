import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { createTracker, rearmTracker, trackFrame, type Signal } from '../audio/tracker';
import { noteOfMidi } from '../audio/pitch';
import { answerHeard, answerQuestion, nextQuestion, octaveOf, setStrictOctave, skipQuestion, solutionsFor, startSession, type Answer } from '../practice/session';
import { midiAt, noteAt, STRINGS, type Position } from '../theory/fretboard';
import { MicPanel } from './MicPanel';
import { TunerPanel } from './TunerPanel';
import { useMicrophone } from './useMicrophone';

type Mode = 'listen' | 'tap';
/** Silence this long while waiting for an answer is reported as "no sound heard". */
const NO_SOUND_MS = 6000;
const AUTO_NEXT_MS = { correct: 1600, wrong: 3200 };

interface Live { signal: Signal; midi: number | null; quiet: boolean }

export function App() {
  const { t, i18n } = useTranslation();
  const [session, setSession] = useState(startSession);
  const [mode, setMode] = useState<Mode>('listen');
  const [stage, setStage] = useState<'tuner' | 'practice'>('tuner');
  const [live, setLive] = useState<Live>({ signal: 'silent', midi: null, quiet: false });
  const [pwaError, setPwaError] = useState(false);
  const mic = useMicrophone();
  const tracker = useRef(createTracker());
  const firstPosition = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const { offlineReady: [offlineReady], needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed', error);
      setPwaError(true);
    }
  });
  const listening = mode === 'listen' && stage === 'practice';
  const answer = session.answer;

  useEffect(() => { document.documentElement.lang = i18n.language; }, [i18n.language]);
  useEffect(() => { if (answer && mode === 'tap') nextButton.current?.focus(); }, [answer, mode]);
  useEffect(() => { if (!answer) tracker.current = rearmTracker(tracker.current); }, [answer]);

  useEffect(() => {
    if (!listening) return;
    tracker.current = createTracker();
    let lastLoud = performance.now();
    let lastUi = 0;
    return mic.subscribe(frame => {
      const result = trackFrame(tracker.current, frame);
      tracker.current = result.state;
      if (result.state.signal !== 'silent') lastLoud = frame.time;
      if (result.detection) {
        const { midi, note, octave, cents, frequency, clarity } = result.detection;
        setSession(current => answerHeard(current, { midi, note, octave, cents, frequency, clarity }));
      }
      if (frame.time - lastUi > 100) {
        lastUi = frame.time;
        setLive({ signal: result.state.signal, midi: result.state.candidate?.midi ?? null, quiet: frame.time - lastLoud > NO_SOUND_MS });
      }
    });
  }, [listening, mic.subscribe]);

  useEffect(() => {
    if (!listening || !answer) return;
    const timer = window.setTimeout(() => setSession(current => nextQuestion(current, Math.random())), answer.correct ? AUTO_NEXT_MS.correct : AUTO_NEXT_MS.wrong);
    return () => window.clearTimeout(timer);
  }, [listening, answer]);

  const describe = (position: Position) => t('position', { string: position.string, fret: position.fret });
  const pitchName = (midi: number) => `${noteOfMidi(midi)}${octaveOf(midi)}`;
  const solutions = solutionsFor(session);
  const isSolution = (position: Position) => solutions.some(item => item.string === position.string && item.fret === position.fret);
  const chooseMode = (next: Mode) => {
    if (next === mode) return;
    if (next === 'tap') mic.stop();
    setMode(next);
  };
  const advance = () => {
    setSession(current => current.answer ? nextQuestion(current, Math.random()) : skipQuestion(current, Math.random()));
    if (mode === 'tap') {
      firstPosition.current?.focus();
      firstPosition.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
  const title = mode === 'listen'
    ? session.string ? t('listen.titleOnString', { string: session.string }) : t('listen.titleAnywhere')
    : session.string ? t('titleOnString', { string: session.string }) : t('title');

  return (
    <main>
      <header>
        <strong>{t('brand')}</strong>
        <label>{t('language')}
          <select value={i18n.language} onChange={event => { void i18n.changeLanguage(event.target.value); }}>
            <option value="zh">{t('zh')}</option>
            <option value="en">{t('en')}</option>
          </select>
        </label>
      </header>
      <div className="mode-switch" role="group" aria-label={t('mode.label')}>
        <button aria-pressed={mode === 'listen'} onClick={() => chooseMode('listen')}>{t('mode.listen')}</button>
        <button aria-pressed={mode === 'tap'} onClick={() => chooseMode('tap')}>{t('mode.tap')}</button>
      </div>

      {mode === 'listen' && stage === 'tuner' ? <TunerPanel mic={mic} onDone={() => setStage('practice')} /> : <>
        <section className="question" aria-labelledby="question-title">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 id="question-title">{title} <span data-testid="target">{session.target}{session.strictOctave && <sub data-testid="target-octave">{octaveOf(session.midi)}</sub>}</span></h1>
          <p>{t(mode === 'listen' ? 'listen.instruction' : 'instruction')}</p>
          {mode === 'listen' && session.string && <p className="hint">{t('listen.stringCaveat')}</p>}
          <p className="progress" data-testid="progress">{t('progress', { answered: session.answered, correct: session.correct })}</p>
          <label className="strict">
            <input type="checkbox" checked={session.strictOctave} onChange={event => setSession(current => setStrictOctave(current, event.target.checked))} />
            {t('strictOctave')}
          </label>
        </section>
        {mode === 'listen' && <section className="listen-panel" aria-labelledby="listen-title">
          <div className="listen-head">
            <h2 id="listen-title">{t('listen.panelTitle')}</h2>
            <button className="link" onClick={() => setStage('tuner')}>{t('listen.backToTuner')}</button>
          </div>
          <MicPanel mic={mic} />
          {mic.status === 'running' && !answer && <p className="live" data-testid="live" aria-live="polite">{liveText(t, live, pitchName)}</p>}
        </section>}
        <section aria-labelledby="board-title">
          <h2 id="board-title">{t('boardTitle')}</h2>
          <p id="board-hint" className="hint">{t(mode === 'listen' ? 'listen.boardHint' : 'boardHint')}</p>
          <div className="board-scroll" role="region" aria-label={t('boardLabel')} aria-describedby="board-hint" tabIndex={0}>
            <div className="fretboard">
              <div className="fret-row" aria-hidden="true">
                <span />
                {Array.from({ length: 13 }, (_, fret) => <span key={fret}>{fret === 0 ? t('open') : fret}</span>)}
              </div>
              {STRINGS.map(string => (
                <div className={`string-row ${session.string === string ? 'asked' : ''}`} key={string}>
                  <span className="string-label">{string}<small>{noteAt({ string, fret: 0 })}</small></span>
                  {Array.from({ length: 13 }, (_, fret) => {
                    const position = { string, fret };
                    const solution = Boolean(answer) && isSolution(position);
                    const selected = answer?.kind === 'tap' && answer.position.string === string && answer.position.fret === fret;
                    const content = answer ? <><span>{solution ? '✓' : selected ? '✕' : ''}</span>{noteAt(position)}</> : <span aria-hidden="true">{[3, 5, 7, 9, 12].includes(fret) ? '·' : ''}</span>;
                    const className = `position ${solution ? 'solution' : ''} ${selected && !solution ? 'wrong' : ''}`;
                    if (mode === 'listen') return <span key={fret} className={`${className} readonly`} data-testid={`position-${string}-${fret}`}>{content}</span>;
                    return (
                      <button
                        key={fret}
                        ref={string === 1 && fret === 0 ? firstPosition : undefined}
                        className={className}
                        data-testid={`position-${string}-${fret}`}
                        aria-label={describe(position)}
                        aria-pressed={selected}
                        aria-disabled={Boolean(answer)}
                        onClick={() => setSession(current => answerQuestion(current, position))}
                      >{content}</button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className={`feedback ${answer ? answer.correct ? 'success' : 'retry' : ''}`} aria-live="polite" aria-atomic="true" data-testid="feedback">
          {answer ? <>
            <h2>{t(answer.correct ? 'correct' : verdictKey(answer), { target: session.target, expected: pitchName(session.midi), string: session.string })}</h2>
            {answer.kind === 'tap'
              ? <p>{t('chosen', { position: describe(answer.position), note: noteAt(answer.position) })}</p>
              : <p data-testid="heard">{heardText(t, answer, pitchName)}</p>}
            <p className="solutions">{t('solutions', { target: session.target, positions: solutions.map(position => `${describe(position)} (${pitchName(midiAt(position))})`).join('; ') })}</p>
            {listening && <p className="hint">{t('listen.autoNext')}</p>}
          </> : <p>{t(mode === 'listen' ? 'listen.ready' : 'ready')}</p>}
        </section>
        <button className="next" ref={nextButton} disabled={mode === 'tap' && !answer} onClick={advance}>{t(answer || mode === 'tap' ? 'next' : 'skip')}</button>
        {session.history.some(item => item.kind === 'listen') && <details className="history">
          <summary>{t('history.title')}</summary>
          <ol>
            {session.history.filter(item => item.kind === 'listen').map((item, index) => <li key={index}>{item.correct ? '✓' : '✕'} {heardText(t, item, pitchName)}</li>)}
          </ol>
        </details>}
      </>}
      <footer>
        <p>{t('footer')}</p>
        {offlineReady && <p role="status">{t('offlineReady')}</p>}
        {needRefresh && <div role="status"><p>{t('updateReady')}</p><button onClick={() => {
          void updateServiceWorker(true).catch((error: unknown) => {
            console.error('Service worker update failed', error);
            setPwaError(true);
          });
        }}>{t('reload')}</button></div>}
        {pwaError && <p role="alert">{t('pwaError')}</p>}
      </footer>
    </main>
  );
}

type T = ReturnType<typeof useTranslation>['t'];

function verdictKey(answer: Answer): string {
  if (answer.verdict === 'wrong-octave') return 'wrongOctave';
  if (answer.verdict === 'wrong-string') return 'wrongString';
  return 'incorrect';
}

function heardText(t: T, answer: Answer, pitchName: (midi: number) => string): string {
  if (answer.kind !== 'listen') return '';
  const { heard } = answer;
  return t('listen.heard', { note: pitchName(heard.midi), cents: `${heard.cents > 0 ? '+' : ''}${heard.cents}`, clarity: heard.clarity.toFixed(2) });
}

function liveText(t: T, live: Live, pitchName: (midi: number) => string): string {
  if (live.quiet) return t('listen.signal.noSound');
  if (live.signal === 'detecting' && live.midi !== null) return t('listen.signal.detecting', { note: pitchName(live.midi) });
  return t(`listen.signal.${live.signal}`);
}
