import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chromaFromSamples } from '../audio/chroma';
import { attackFor, findAttack, logAttack, type AttackLog } from '../audio/onset';
import { noteOfMidi } from '../audio/pitch';
import { createTracker, trackFrame, type Signal } from '../audio/tracker';
import {
  beatOffset, classifyTiming, idleStrum, judgeChord, PLAY_ROOTS, PLAY_SCALES, playScaleNote, scaleDone, scaleRun, startScale,
  strumChord, STRUM_CHORDS, strumFrame, summarizeScale, timingTolerance,
  type ChordVerdict, type PlayRoot, type PlayScale, type ScaleEvent, type ScaleProgress, type StrumChordId, type StrumState, type Timing
} from '../practice/playalong';
import type { Attempt } from '../practice/stats';
import { reportStorageError, saveAttempts } from '../storage/db';
import { MetronomePanel } from './MetronomePanel';
import { MicPanel } from './MicPanel';
import type { Metronome } from './useMetronome';
import type { useMicrophone } from './useMicrophone';
import './playalong.css';

type Mic = ReturnType<typeof useMicrophone>;
type Tab = 'scale' | 'chord';
interface TimingResult { timing: Timing; offsetMs: number }
type ChordFeedback = ChordVerdict | { kind: 'short' };

const NO_SOUND_MS = 6000;
/** Low-band level needed for a frame to count as part of a ringing strum. */
const STRUM_LOUD_RMS = 0.01;
const CHORD_NEXT_MS = 1600;

const newRunId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const pitchName = (midi: number) => `${noteOfMidi(midi)}${Math.floor(midi / 12) - 1}`;

/**
 * "Play along": play a scale note by note or strum listed open chords while the microphone
 * listens. Timing against the metronome uses the attack found in the raw buffer (not the
 * moment the pitch became stable) and is an uncalibrated estimate.
 */
export function PlayAlongPanel({ mic, metronome, onBack, onTune, onScaleDone }: {
  mic: Mic; metronome: Metronome; onBack: () => void; onTune: () => void;
  /** Called once each time a scale run is finished (steps, first-try hits, notes that needed retries). */
  onScaleDone?: (steps: number, firstTry: number, missed: string[]) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('scale');
  const [root, setRoot] = useState<PlayRoot>('A');
  const [scale, setScale] = useState<PlayScale>('minorPentatonic');
  const [strict, setStrict] = useState(false);
  const [rhythm, setRhythm] = useState(false);
  const [progress, setProgress] = useState<ScaleProgress>(() => startScale(scaleRun('A', 'minorPentatonic'), false));
  const [noteFeedback, setNoteFeedback] = useState<ScaleEvent | null>(null);
  const [chord, setChord] = useState<StrumChordId>('Em');
  const [chordFeedback, setChordFeedback] = useState<{ verdict: ChordFeedback; timing: TimingResult | null } | null>(null);
  const [chordScore, setChordScore] = useState({ correct: 0, wrong: 0 });
  const [live, setLive] = useState<{ signal: Signal; quiet: boolean; armed: boolean }>({ signal: 'silent', quiet: false, armed: false });

  const runId = useRef(newRunId());
  const state = useRef({ tab, progress, chord, rhythm, chordLocked: false });
  state.current = { ...state.current, tab, progress, chord, rhythm };
  const beatRef = useRef(metronome.beat);
  beatRef.current = metronome.running ? metronome.beat : null;

  const save = (attempt: Omit<Attempt, 'runId' | 'time' | 'input' | 'timed'>) => {
    saveAttempts([{ ...attempt, runId: runId.current, time: Date.now(), input: 'listen', timed: state.current.rhythm && beatRef.current !== null }])
      .catch((error: unknown) => reportStorageError('stats', error));
  };

  const timingOf = (attack: number | null): TimingResult | null => {
    const beat = beatRef.current;
    if (!state.current.rhythm || !beat || attack === null) return null;
    const offsetMs = beatOffset(attack, beat.time, beat.beatMs);
    return { timing: classifyTiming(offsetMs, timingTolerance(beat.beatMs)), offsetMs: Math.round(offsetMs) };
  };

  const restartScale = (nextRoot = root, nextScale = scale, nextStrict = strict) => {
    runId.current = newRunId();
    setProgress(startScale(scaleRun(nextRoot, nextScale), nextStrict));
    setNoteFeedback(null);
  };

  useEffect(() => {
    let tracker = createTracker();
    let attacks: AttackLog = { times: [] };
    let strum: StrumState = idleStrum();
    let lastAttackUsed = -Infinity;
    let lastLoud = performance.now();
    let lastUi = 0;
    return mic.subscribe((frame, samples, sampleRate) => {
      const ago = frame.rms >= 0.004 ? findAttack(samples, sampleRate) : null;
      attacks = logAttack(attacks, frame.time, ago);
      const current = state.current;
      let signal: Signal = frame.rms >= 0.005 ? 'waiting' : 'silent';

      if (current.tab === 'scale') {
        // Frames that may contain a metronome click are not used for pitch (the attack log above still sees them).
        if (!metronome.masked(frame.time) && !scaleDone(current.progress)) {
          const result = trackFrame(tracker, frame);
          tracker = result.state;
          signal = result.state.signal;
          if (result.detection) {
            const { midi, time, durationMs } = result.detection;
            const timing = timingOf(attackFor(attacks, time - durationMs));
            const step = current.progress.run.steps[current.progress.index];
            const applied = playScaleNote(current.progress, midi, timing);
            state.current.progress = applied.progress;
            setProgress(applied.progress);
            setNoteFeedback(applied.event);
            if (applied.event.kind === 'correct' && step) {
              save({ note: step.note, expectedMidi: step.midi, questionType: 'scale', outcome: applied.event.firstTry ? 'correct' : 'wrong', reactionMs: null, ...(timing ?? {}) });
            }
          }
        }
      } else if (!current.chordLocked) {
        const latest = attacks.times.length ? attacks.times[attacks.times.length - 1]! : null;
        const fresh = latest !== null && latest > lastAttackUsed ? latest : null;
        if (fresh !== null) lastAttackUsed = fresh;
        const loud = frame.rms >= STRUM_LOUD_RMS;
        const step = strumFrame(strum, { time: frame.time, loud, chroma: () => chromaFromSamples(samples, sampleRate).chroma }, fresh);
        const onset = strum.onset ?? step.state.onset;
        strum = step.state;
        if (step.kind === 'judge' || step.kind === 'short') {
          const verdict: ChordFeedback = step.kind === 'judge' ? judgeChord(current.chord, step.chroma) : { kind: 'short' };
          const timing = verdict.kind === 'correct' || verdict.kind === 'wrong' ? timingOf(onset) : null;
          setChordFeedback({ verdict, timing });
          if (verdict.kind === 'correct' || verdict.kind === 'wrong') {
            setChordScore(score => verdict.kind === 'correct' ? { ...score, correct: score.correct + 1 } : { ...score, wrong: score.wrong + 1 });
            save({ note: current.chord, expectedMidi: -1, questionType: 'chord', outcome: verdict.kind, reactionMs: null, ...(timing ?? {}) });
            if (verdict.kind === 'correct') state.current.chordLocked = true;
          }
        }
        if (strum.onset !== null) signal = 'detecting';
      }

      if (frame.rms >= 0.005) lastLoud = frame.time;
      if (frame.time - lastUi > 100) {
        lastUi = frame.time;
        setLive({ signal, quiet: frame.time - lastLoud > NO_SOUND_MS, armed: tracker.armed });
      }
    });
  }, [mic.subscribe, metronome.masked]);

  // A correct chord moves on to a different random chord from the set.
  useEffect(() => {
    if (chordFeedback?.verdict.kind !== 'correct') return;
    const timer = window.setTimeout(() => nextChord(), CHORD_NEXT_MS);
    return () => window.clearTimeout(timer);
  }, [chordFeedback]);

  const nextChord = (id?: StrumChordId) => {
    const others = STRUM_CHORDS.filter(item => item.id !== chord);
    const next = id ?? others[Math.floor(Math.random() * others.length)]!.id;
    state.current.chordLocked = false;
    state.current.chord = next;
    setChord(next);
    setChordFeedback(null);
  };

  const chooseTab = (next: Tab) => {
    if (next === tab) return;
    runId.current = newRunId();
    state.current.tab = next;
    state.current.chordLocked = false;
    setTab(next);
    setNoteFeedback(null);
    setChordFeedback(null);
  };

  const running = mic.status === 'running';
  const done = scaleDone(progress);
  const current = progress.run.steps[progress.index];
  const summary = summarizeScale(progress);
  const shape = strumChord(chord).shape;
  const doneReported = useRef<ScaleProgress | null>(null);
  useEffect(() => {
    if (!done || doneReported.current === progress) return;
    doneReported.current = progress;
    onScaleDone?.(summary.steps, summary.firstTry, progress.run.steps.filter((_, index) => (progress.results[index]?.misses ?? 0) > 0).map(step => step.note));
  }, [done, progress]);

  return (
    <section className="playalong" aria-labelledby="play-title">
      <div className="listen-head">
        <h1 id="play-title">{t('play.title')}</h1>
        <button className="link" onClick={onBack}>{t('play.back')}</button>
      </div>
      <p className="hint">{t('play.intro')} <button className="link inline" onClick={onTune}>{t('play.tune')}</button></p>
      <div className="mode-switch" role="group" aria-label={t('play.tabLabel')}>
        <button aria-pressed={tab === 'scale'} data-testid="play-tab-scale" onClick={() => chooseTab('scale')}>{t('play.tab.scale')}</button>
        <button aria-pressed={tab === 'chord'} data-testid="play-tab-chord" onClick={() => chooseTab('chord')}>{t('play.tab.chord')}</button>
      </div>

      <section className="listen-panel" aria-label={t('listen.panelTitle')}>
        <MicPanel mic={mic} />
        {running && <p className="live" data-testid="play-live" data-ready={live.armed && live.signal === 'silent'} aria-live="polite">{live.quiet ? t('listen.signal.noSound') : t(`play.signal.${live.signal}`)}</p>}
        {!running && <p className="hint">{t('play.noMic')}</p>}
      </section>

      <label className="strict">
        <input type="checkbox" data-testid="play-rhythm" checked={rhythm} onChange={event => { setRhythm(event.target.checked); runId.current = newRunId(); }} />
        {t('play.rhythm')}
      </label>
      {rhythm && <p className="hint" data-testid="play-rhythm-hint">{metronome.running ? t('play.rhythmHint') : t('play.rhythmNeedsMetronome')}</p>}

      {tab === 'scale' ? <section className="question" aria-labelledby="play-scale-title">
        <h2 id="play-scale-title">{t('play.scaleTitle')}</h2>
        <div className="play-controls">
          <label>{t('play.root')}
            <select data-testid="play-root" value={root} onChange={event => { const value = event.target.value as PlayRoot; setRoot(value); restartScale(value); }}>
              {PLAY_ROOTS.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label>{t('play.scale')}
            <select data-testid="play-scale" value={scale} onChange={event => { const value = event.target.value as PlayScale; setScale(value); restartScale(root, value); }}>
              {PLAY_SCALES.map(item => <option key={item} value={item}>{t(`play.scales.${item}`)}</option>)}
            </select>
          </label>
          <label className="strict">
            <input type="checkbox" checked={strict} onChange={event => { setStrict(event.target.checked); restartScale(root, scale, event.target.checked); }} />
            {t('strictOctave')}
          </label>
        </div>
        <ol className="sweep play-steps" aria-label={t('play.steps')} data-testid="play-steps">
          {progress.run.steps.map((step, index) => {
            const result = progress.results[index];
            const stepState = index < progress.index ? (result?.misses ? 'bad' : 'ok') : index === progress.index ? 'now' : '';
            return <li key={index} className={stepState} aria-current={stepState === 'now' ? 'step' : undefined}>{stepState === 'ok' ? '✓' : stepState === 'bad' ? '!' : ''}{step.note}</li>;
          })}
        </ol>
        {current && !done && <>
          <p className="play-target">{t('play.playNote')} <span data-testid="play-target" className="target-pop" key={progress.index}>{current.note}<sub>{Math.floor(current.midi / 12) - 1}</sub></span></p>
          <p className="hint" data-testid="play-position">{t('play.position', { position: t('position', { string: current.position.string, fret: current.position.fret }), step: progress.index + 1, total: progress.run.steps.length })}</p>
        </>}
        <div className={`feedback ${noteFeedback ? noteFeedback.kind === 'correct' ? 'success' : 'retry' : ''}`} aria-live="polite" data-testid="play-feedback">
          {noteFeedback ? noteFeedback.kind === 'correct'
            ? <p>{'✓ '}{t('play.noteCorrect', { note: progress.run.steps[noteFeedback.step]?.note ?? '' })} {timingText(t, noteFeedback.timing === null ? null : { timing: noteFeedback.timing, offsetMs: noteFeedback.offsetMs ?? 0 }, rhythm)}</p>
            : <p>{'✕ '}{t(noteFeedback.kind === 'wrong-octave' ? 'play.noteWrongOctave' : 'play.noteWrong', { heard: pitchName(noteFeedback.heardMidi), expected: progress.run.steps[noteFeedback.step]?.note ?? '' })}</p>
            : <p>{t('play.noteReady')}</p>}
        </div>
        {done && <div className="feedback success" data-testid="play-summary">
          <h3>{t('play.done')}</h3>
          <p>{t('play.summary', { ...summary })}</p>
          {rhythm && <p>{t('play.summaryTiming', { ...summary })}</p>}
          <button onClick={() => restartScale()}>{t('play.again')}</button>
        </div>}
      </section> : <section className="question" aria-labelledby="play-chord-title">
        <h2 id="play-chord-title">{t('play.chordTitle')}</h2>
        <p className="play-target">{t('play.strum')} <span data-testid="chord-target" className="target-pop" key={chord}>{chord}</span></p>
        <p className="hint" data-testid="chord-shape">{t('play.shape', { shape })}</p>
        <div className={`feedback ${chordFeedback ? chordFeedback.verdict.kind === 'correct' ? 'success' : chordFeedback.verdict.kind === 'wrong' ? 'retry' : '' : ''}`} aria-live="polite" data-testid="chord-feedback">
          <p>{chordFeedback ? chordText(t, chordFeedback.verdict, chord) : t('play.chordReady')} {chordFeedback && timingText(t, chordFeedback.timing, rhythm)}</p>
        </div>
        <p className="progress" data-testid="chord-score">{t('play.chordScore', chordScore)}</p>
        <div className="metro-actions">
          <button className="secondary" data-testid="chord-next" onClick={() => nextChord()}>{t('skip')}</button>
          <label>{t('play.pickChord')}
            <select value={chord} data-testid="chord-pick" onChange={event => nextChord(event.target.value as StrumChordId)}>
              {STRUM_CHORDS.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
            </select>
          </label>
        </div>
      </section>}

      <MetronomePanel metronome={metronome} />
      <details className="history">
        <summary>{t('play.limitsTitle')}</summary>
        <ul>{(t('play.limits', { returnObjects: true }) as string[]).map((item, index) => <li key={index}>{item}</li>)}</ul>
      </details>
    </section>
  );
}

type T = ReturnType<typeof useTranslation>['t'];

function timingText(t: T, timing: TimingResult | null, rhythm: boolean): string {
  if (!rhythm) return '';
  if (!timing) return t('play.timingUnknown');
  const signed = `${timing.offsetMs > 0 ? '+' : ''}${timing.offsetMs}`;
  return t(`play.timing.${timing.timing}`, { ms: signed });
}

function chordText(t: T, verdict: ChordFeedback, chord: string): string {
  if (verdict.kind === 'correct') return `✓ ${t('play.chordCorrect', { chord, score: verdict.score.toFixed(2) })}`;
  if (verdict.kind === 'wrong') return `✕ ${t('play.chordWrong', { chord, heard: verdict.heard })}`;
  if (verdict.kind === 'short') return t('play.chordShort');
  return verdict.reason === 'ambiguous' ? t('play.chordAmbiguous', { best: verdict.best ?? '' }) : t('play.chordUnclear');
}
