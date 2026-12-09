import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { createTracker, rearmTracker, trackFrame, type Signal } from '../audio/tracker';
import { noteOfMidi } from '../audio/pitch';
import { answerHeard, answerQuestion, configure, nextQuestion, octaveOf, rangePositions, setStrictOctave, skipQuestion, solutionsFor, startSession, type Answer, type PracticeRange, type QuestionType } from '../practice/session';
import { DEFAULT_DRILL, type DrillConfig } from '../practice/drill';
import { answersSince, toAttempt } from '../practice/stats';
import { saveAttempts } from '../storage/db';
import { midiAt, noteAt, STRINGS, type Position } from '../theory/fretboard';
import { Icon } from './Icon';
import { MetronomePanel } from './MetronomePanel';
import { MicPanel } from './MicPanel';
import { PlayAlongPanel } from './PlayAlongPanel';
import { ModuleView } from './ModuleView';
import { ModuleNav, useHashView } from './Nav';
import { PracticeSettings } from './PracticeSettings';
import { StatsPanel } from './StatsPanel';
import { TunerPanel } from './TunerPanel';
import { useDrill } from './useDrill';
import { useMetronome } from './useMetronome';
import { useMicrophone } from './useMicrophone';

type Mode = 'listen' | 'tap';
/** Silence this long while waiting for an answer is reported as "no sound heard". */
const NO_SOUND_MS = 6000;
const AUTO_NEXT_MS = { correct: 1600, wrong: 3200 };

interface Live { signal: Signal; midi: number | null; quiet: boolean }

const newRunId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function App() {
  const { t, i18n } = useTranslation();
  const [session, setSession] = useState(startSession);
  const [view, setView] = useHashView();
  const [mode, setMode] = useState<Mode>('listen');
  const [stage, setStage] = useState<'tuner' | 'practice'>('tuner');
  const [showStats, setShowStats] = useState(false);
  const [showPlay, setShowPlay] = useState(false);
  const [live, setLive] = useState<Live>({ signal: 'silent', midi: null, quiet: false });
  const [pwaError, setPwaError] = useState(false);
  const mic = useMicrophone();
  const metronome = useMetronome();
  const [drillOn, setDrillOn] = useState(false);
  const [drillConfig, setDrillConfig] = useState<DrillConfig>(DEFAULT_DRILL);
  const [cues, setCues] = useState(false);
  const drill = useDrill(drillOn, drillConfig, metronome, setSession);
  const drillActive = useRef(false);
  drillActive.current = drill.active;
  const runId = useRef(newRunId());
  const questionStart = useRef(performance.now());
  const logged = useRef(0);
  const tracker = useRef(createTracker());
  const firstPosition = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const { offlineReady: [offlineReady], needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed', error);
      setPwaError(true);
    }
  });
  const listening = mode === 'listen' && stage === 'practice' && !showStats && !showPlay;
  const answer = session.answer;

  useEffect(() => { document.documentElement.lang = i18n.language; }, [i18n.language]);
  useEffect(() => { if (answer && mode === 'tap') nextButton.current?.focus(); }, [answer, mode]);
  useEffect(() => { if (!answer) tracker.current = rearmTracker(tracker.current); }, [answer]);
  useEffect(() => { questionStart.current = performance.now(); }, [session.question]);

  // Log every judged answer locally (also batched timeout + next question) and play the optional cue.
  useEffect(() => {
    const fresh = answersSince(logged.current, session);
    logged.current = session.answered;
    const last = fresh[fresh.length - 1];
    if (!last) return;
    const time = Date.now();
    saveAttempts(fresh.map(item => toAttempt(item, { runId: runId.current, time, input: mode, timed: drill.active }))).catch((error: unknown) => console.error('Saving stats failed', error));
    if (cues && last.kind !== 'timeout') metronome.cue(last.correct ? 'correct' : 'wrong');
  }, [session.answered]);

  useEffect(() => {
    if (!listening) return;
    tracker.current = createTracker();
    let lastLoud = performance.now();
    let lastUi = 0;
    return mic.subscribe(frame => {
      // Frames that may contain a metronome click or answer cue are skipped entirely.
      if (metronome.masked(frame.time)) return;
      const result = trackFrame(tracker.current, frame);
      tracker.current = result.state;
      if (result.state.signal !== 'silent') lastLoud = frame.time;
      if (result.detection) {
        const { midi, note, octave, cents, frequency, clarity, durationMs, time } = result.detection;
        const onset = time - durationMs;
        const reaction = drillActive.current ? drill.accept(onset) : Math.max(0, Math.round(onset - questionStart.current));
        if (!drillActive.current || reaction !== null) {
          if (drillActive.current) drill.close();
          setSession(current => answerHeard(current, { midi, note, octave, cents, frequency, clarity }, reaction));
        }
      }
      if (frame.time - lastUi > 100) {
        lastUi = frame.time;
        setLive({ signal: result.state.signal, midi: result.state.candidate?.midi ?? null, quiet: frame.time - lastLoud > NO_SOUND_MS });
      }
    });
  }, [listening, mic.subscribe, metronome.masked, drill.accept, drill.close]);

  useEffect(() => {
    if (!listening || !answer || drill.active) return;
    const timer = window.setTimeout(() => setSession(current => nextQuestion(current, Math.random())), answer.correct ? AUTO_NEXT_MS.correct : AUTO_NEXT_MS.wrong);
    return () => window.clearTimeout(timer);
  }, [listening, answer, drill.active]);

  // The microphone, metronome and drill only live on the fretboard page. Release them when another module
  // is shown so input never runs while module playback uses the speaker, and nothing keeps sounding unseen.
  useEffect(() => {
    if (view === 'fretboard') return;
    if (mic.status === 'running' || mic.status === 'starting') mic.stop();
    if (metronome.running) metronome.stop();
  }, [view]);

  const describe = (position: Position) => t('position', { string: position.string, fret: position.fret });
  const pitchName = (midi: number) => `${noteOfMidi(midi)}${octaveOf(midi)}`;
  const solutions = solutionsFor(session);
  const lastAnswer = session.history[0];
  const allowed = new Set(rangePositions(session.range).map(position => `${position.string}-${position.fret}`));
  const isSolution = (position: Position) => solutions.some(item => item.string === position.string && item.fret === position.fret);
  const chooseMode = (next: Mode) => {
    if (next === mode) return;
    if (next === 'tap') mic.stop();
    runId.current = newRunId();
    setMode(next);
  };
  const changeSettings = (type: QuestionType, range: PracticeRange) => {
    runId.current = newRunId();
    setSession(current => configure(current, type, range, Math.random()));
  };
  const changeDrill = (enabled: boolean, config: DrillConfig) => {
    if (enabled !== drillOn) runId.current = newRunId();
    setDrillOn(enabled);
    setDrillConfig(config);
  };
  const changeCues = (enabled: boolean) => {
    if (enabled) metronome.ensure();
    setCues(enabled);
  };
  const tapAnswer = (position: Position) => {
    if (session.answer) return;
    const now = performance.now();
    const reaction = drill.active ? drill.accept(now) : Math.round(now - questionStart.current);
    if (drill.active) {
      if (reaction === null) return;
      drill.close();
    }
    setSession(current => answerQuestion(current, position, reaction));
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
    <div className="shell">
      <div className="sidebar">
        <header className="topbar">
          <span className="brand"><span className="brand-mark"><Icon name="brand" /></span>{t('brand')}</span>
          <span className="lang"><label><span className="lang-text">{t('language')}</span>
            <select value={i18n.language} onChange={event => { void i18n.changeLanguage(event.target.value); }}>
              <option value="zh">{t('zh')}</option>
              <option value="en">{t('en')}</option>
            </select>
          </label></span>
        </header>
        <ModuleNav view={view} onChange={setView} />
      </div>
      <main>
      {view !== 'fretboard' ? <ModuleView view={view} /> : <>
      {!showPlay && <div className="mode-switch" role="group" aria-label={t('mode.label')}>
        <button aria-pressed={mode === 'listen'} onClick={() => chooseMode('listen')}>{t('mode.listen')}</button>
        <button aria-pressed={mode === 'tap'} onClick={() => chooseMode('tap')}>{t('mode.tap')}</button>
      </div>}
      {!showStats && !showPlay && <p className="practice-links">
        <button className="secondary" data-testid="open-play" onClick={() => setShowPlay(true)}><Icon name="play" />{t('play.open')}</button>
        <button className="secondary" data-testid="open-stats" onClick={() => setShowStats(true)}><Icon name="stats" />{t('stats.open')}</button>
      </p>}

      {showPlay ? <PlayAlongPanel mic={mic} metronome={metronome} onBack={() => setShowPlay(false)} onTune={() => { setShowPlay(false); setMode('listen'); setStage('tuner'); }} /> : showStats ? <StatsPanel onBack={() => setShowStats(false)} /> : mode === 'listen' && stage === 'tuner' ? <TunerPanel mic={mic} onDone={() => setStage('practice')} /> : <>
        <section className="question" aria-labelledby="question-title">
          <p className="eyebrow">{t('eyebrow')}</p>
          <h1 id="question-title">{title} <span data-testid="target" key={session.question} className="target-pop">{session.target}{session.strictOctave && <sub data-testid="target-octave">{octaveOf(session.midi)}</sub>}</span></h1>
          {session.sweep && <ol className="sweep" aria-label={t('sweep.label')} data-testid="sweep">
            {session.sweep.strings.map((string, step) => {
              const result = session.history.find(item => item.asked.question === session.question - session.sweep!.step + step);
              const state = step === session.sweep!.step && !answer ? 'now' : result ? result.correct ? 'ok' : 'bad' : '';
              return <li key={string} className={state} aria-current={state === 'now' ? 'step' : undefined}>{state === 'ok' ? '✓' : state === 'bad' ? '✕' : ''}{string}</li>;
            })}
          </ol>}
          {session.sweep && <p className="hint" data-testid="sweep-step">{t('sweep.step', { step: session.sweep.step + 1, total: session.sweep.strings.length, string: session.string })}</p>}
          {drillOn && <p className={`drill-status ${drill.phase}`} data-testid="drill-status" aria-live="polite">
            <span className={`mini-beat ${metronome.beat ? metronome.beat.accent : ''}`} key={metronome.beat?.index ?? 'idle'} aria-hidden="true" />
            {!drill.active ? t('drill.waitMetronome') : drill.phase === 'open' ? t('drill.go', { count: drill.remaining }) : t('drill.waiting')}
            {drill.active && !answer && lastAnswer && <small data-testid="drill-last">{t('drill.last', { result: lastResult(t, lastAnswer) })}</small>}
          </p>}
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
                    const className = `position ${solution ? 'solution' : ''} ${selected && !solution ? 'wrong' : ''} ${allowed.has(`${string}-${fret}`) ? '' : 'out-of-range'}`;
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
                        onClick={() => tapAnswer(position)}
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
            <h2>{t(answer.correct ? 'correct' : verdictKey(answer), { target: session.target, expected: pitchName(session.midi), string: session.string, beats: drillConfig.windowBeats })}</h2>
            {answer.kind === 'tap'
              ? <p>{t('chosen', { position: describe(answer.position), note: noteAt(answer.position) })}</p>
              : answer.kind === 'listen' && <p data-testid="heard">{heardText(t, answer, pitchName)}</p>}
            {answer.correct && answer.reactionMs !== null && <p className="reaction" data-testid="reaction">{t('reaction', { ms: answer.reactionMs })}</p>}
            <p className="solutions">{t('solutions', { target: session.target, positions: solutions.map(position => `${describe(position)} (${pitchName(midiAt(position))})`).join('; ') })}</p>
            {listening && !drill.active && <p className="hint">{t('listen.autoNext')}</p>}
          </> : <p>{t(mode === 'listen' ? 'listen.ready' : 'ready')}</p>}
        </section>
        <button className="next" ref={nextButton} disabled={mode === 'tap' && !answer} onClick={advance}>{t(answer || mode === 'tap' ? 'next' : 'skip')}</button>
        {session.history.some(item => item.kind === 'listen') && <details className="history">
          <summary>{t('history.title')}</summary>
          <ol>
            {session.history.filter(item => item.kind === 'listen').map((item, index) => <li key={index}>{item.correct ? '✓' : '✕'} {heardText(t, item, pitchName)}</li>)}
          </ol>
        </details>}
        <MetronomePanel metronome={metronome} />
        <PracticeSettings
          type={session.type}
          range={session.range}
          onChange={changeSettings}
          drill={drillOn}
          drillConfig={drillConfig}
          onDrill={changeDrill}
          cues={cues}
          onCues={changeCues}
          listening={mode === 'listen'}
        />
      </>}
      </>}
      <footer>
        <p data-testid="footer-note">{t(view === 'fretboard' ? 'footer' : view === 'studio' ? 'footerStudio' : 'footerTheory')}</p>
        <p><a href={`${import.meta.env.BASE_URL}third-party-notices.txt`}>{t('thirdPartyNotices')}</a></p>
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
    </div>
  );
}

type T = ReturnType<typeof useTranslation>['t'];

function verdictKey(answer: Answer): string {
  if (answer.verdict === 'timeout') return 'drill.timeoutTitle';
  if (answer.verdict === 'wrong-octave') return 'wrongOctave';
  if (answer.verdict === 'wrong-string') return 'wrongString';
  return 'incorrect';
}

function lastResult(t: T, answer: Answer): string {
  const target = answer.asked.target;
  if (answer.verdict === 'timeout') return t('drill.lastTimeout', { target });
  if (!answer.correct) return `✕ ${target}`;
  return answer.reactionMs === null ? `✓ ${target}` : `✓ ${target} · ${t('reaction', { ms: answer.reactionMs })}`;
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
