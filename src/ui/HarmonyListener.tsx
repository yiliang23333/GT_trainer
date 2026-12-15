import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chromaFromSamples } from '../audio/chroma';
import { attackFor, findAttack, logAttack, type AttackLog } from '../audio/onset';
import { createTracker, trackFrame } from '../audio/tracker';
import type { HarmonyDrill } from '../content/harmony';
import { beatOffset, classifyTiming, idleStrum, judgeChord, STRUM_CHORDS, strumFrame, timingTolerance } from '../practice/playalong';
import { reportStorageError, saveAttempts } from '../storage/db';
import { targetTones } from '../theory/harmony';
import type { JamChord } from '../theory/jam';
import { MicPanel } from './MicPanel';
import type { Metronome } from './useMetronome';
import type { Mic } from './useMicrophone';

interface Props {
  mic: Mic;
  meter: Metronome;
  drill: HarmonyDrill;
  chord: JamChord;
  chords: readonly JamChord[];
  countIn: number;
}

export function HarmonyListener({ mic, meter, drill, chord, chords, countIn }: Props) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(false);
  const active = enabled && mic.status === 'running' && meter.running;
  const [score, setScore] = useState({ hits: 0, total: 0 });
  const [feedback, setFeedback] = useState('');
  const supported = drill.kind === 'tones' || STRUM_CHORDS.some(item => item.id === chord.symbol);
  const targets = drill.kind === 'tones' ? targetTones(chord, drill.target ?? 'root').map(item => item.note).join(' / ') : chord.symbol;

  useEffect(() => {
    if (!active) return;
    setScore({ hits: 0, total: 0 });
    setFeedback('');
    const runId = `harmony-${drill.id}-${Date.now()}`;
    let beat = meter.beat;
    let start = Infinity;
    let tracker = createTracker();
    let attacks: AttackLog = { times: [] };
    let strum = idleStrum();
    let lastAttack = -Infinity;
    let current = beat && beat.index >= countIn ? chord : undefined;
    if (current) start = performance.now();
    const unsubscribe = meter.subscribe(event => {
      beat = event;
      if (event.index < countIn || (event.index - countIn) % drill.beatsPerChord !== 0) return;
      start = event.time;
      current = chords[Math.floor((event.index - countIn) / drill.beatsPerChord) % chords.length];
      // Never carry an unfinished strum or a sustained pitch across a change.
      tracker = { ...tracker, candidate: null };
      strum = idleStrum();
      attacks = { times: [] };
      setFeedback('');
    });
    const stop = mic.subscribe((frame, samples, sampleRate) => {
      if (!beat) return;
      const loud = frame.rms >= 0.005;
      const masked = meter.masked(frame.time);
      if (loud && current) attacks = logAttack(attacks, frame.time, findAttack(samples, sampleRate));
      if (drill.kind === 'tones' && (!loud || !masked)) {
        const step = trackFrame(tracker, frame);
        tracker = step.state;
        if (current && step.detection) {
          const { midi, note, time, durationMs } = step.detection;
          const attack = attackFor(attacks, time - durationMs);
          if (attack !== null && attack < start) return;
          const wanted = targetTones(current, drill.target ?? 'root');
          record(current, wanted.some(item => item.chroma === midi % 12), note, attack);
        }
        if (current && tracker.signal === 'unclear') setFeedback(t('harmony.uncertain'));
      }
      if (!current || drill.kind !== 'change' || masked) return;
      const template = STRUM_CHORDS.find(item => item.id === current?.symbol);
      if (!template) return;
      const latest = attacks.times.at(-1);
      const fresh = latest !== undefined && latest >= start && latest > lastAttack ? latest : null;
      if (fresh !== null) lastAttack = fresh;
      const step = strumFrame(strum, { time: frame.time, loud: frame.rms >= 0.01, chroma: () => chromaFromSamples(samples, sampleRate).chroma }, fresh);
      strum = step.state;
      if (step.kind === 'short') setFeedback(t('harmony.uncertain'));
      if (step.kind !== 'judge') return;
      const verdict = judgeChord(template.id, step.chroma, true);
      if (verdict.kind === 'uncertain') setFeedback(t('harmony.uncertain'));
      else record(current, verdict.kind === 'correct', verdict.kind === 'wrong' ? verdict.heard : template.id, lastAttack);
    });

    function record(target: JamChord, hit: boolean, heard: string, attack: number | null) {
      const offsetMs = beat && attack !== null ? Math.round(beatOffset(attack, beat.time, beat.beatMs)) : null;
      const timing = beat && offsetMs !== null ? classifyTiming(offsetMs, timingTolerance(beat.beatMs)) : null;
      setScore(old => ({ hits: old.hits + Number(hit), total: old.total + 1 }));
      setFeedback(t(hit ? 'harmony.hit' : 'harmony.miss', { heard }) + (timing ? t(`play.timing.${timing}`, { ms: offsetMs }) : ''));
      saveAttempts([{ runId, time: Date.now(), note: target.symbol, expectedMidi: -1, questionType: 'harmony',
        input: 'listen', timed: true, outcome: hit ? 'correct' : 'wrong', reactionMs: null,
        ...(timing && offsetMs !== null ? { timing, offsetMs } : {}) }]).catch(error => reportStorageError('stats', error));
    }
    return () => { unsubscribe(); stop(); };
  }, [active, drill, chords, countIn, mic.subscribe, meter.subscribe, meter.masked, t]);

  return <div>
    <label><input type="checkbox" data-testid="harmony-listen" checked={enabled} onChange={event => setEnabled(event.target.checked)} /> {t('harmony.listen')}</label>
    {enabled && <>
      <p className="hint">{t('harmony.listenHelp')}</p>
      <MicPanel mic={mic} />
      <p role="status" data-testid="harmony-verdict">{active && meter.beat && meter.beat.index >= countIn &&
        (supported ? `${targets} · ${feedback || t('harmony.wait')}` : t('harmony.unsupported', { chord: chord.symbol }))}</p>
      <p data-testid="harmony-score">{t('harmony.score', score)}</p>
    </>}
  </div>;
}
