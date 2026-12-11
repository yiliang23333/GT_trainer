import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tunerReading, type TunerReading } from '../audio/pitch';
import { DEFAULT_TRACKER } from '../audio/tracker';
import { createTunerHold, type HoldState } from '../practice/tunerHold';
import { noteAt, STRINGS, type StringNumber } from '../theory/fretboard';
import { MicPanel } from './MicPanel';
import type { useMicrophone } from './useMicrophone';

const OPEN_OCTAVE: Record<StringNumber, number> = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 2 };
/** Consecutive in-tune frames (~0.25 s) before a string counts as tuned. */
const TUNED_FRAMES = 15;
const SMOOTHING = 5;
const UI_MS = 50;

export function TunerPanel({ mic, onDone }: { mic: ReturnType<typeof useMicrophone>; onDone: () => void }) {
  const { t } = useTranslation();
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [holdState, setHoldState] = useState<HoldState>('live');
  const [tuned, setTuned] = useState<ReadonlySet<StringNumber>>(new Set());
  const recent = useRef<number[]>([]);
  const streak = useRef<{ string: StringNumber; count: number } | null>(null);
  const lastUi = useRef(0);
  const [hold] = useState(() => createTunerHold<TunerReading>((next, state) => { setReading(next); setHoldState(state); }));
  useEffect(() => () => hold.dispose(), [hold]);
  useEffect(() => { if (mic.status !== 'running') hold.reset(); }, [mic.status, hold]);

  useEffect(() => mic.subscribe(frame => {
    if (frame.rms < DEFAULT_TRACKER.gate || frame.frequency === null || frame.clarity < DEFAULT_TRACKER.minClarity) {
      recent.current = [];
      streak.current = null;
      // The last hint stays (dimmed) for a few seconds so it can be read while turning the peg.
      hold.lost();
      return;
    }
    recent.current = [...recent.current, frame.frequency].slice(-SMOOTHING);
    const sorted = [...recent.current].sort((a, b) => a - b);
    const next = tunerReading(sorted[Math.floor(sorted.length / 2)] ?? frame.frequency);
    if (next.inTune) {
      const count = streak.current?.string === next.string ? streak.current.count + 1 : 1;
      streak.current = { string: next.string, count };
      if (count === TUNED_FRAMES) setTuned(previous => new Set(previous).add(next.string));
    } else streak.current = null;
    if (frame.time - lastUi.current > UI_MS) { lastUi.current = frame.time; hold.signal(next); }
  }), [mic.subscribe, hold]);

  const needle = reading ? Math.max(-50, Math.min(50, reading.stringCents)) : 0;
  const direction = !reading ? '' : reading.inTune ? t('tuner.inTune') : reading.stringCents > 0 ? t('tuner.sharp') : t('tuner.flat');
  return (
    <section className="tuner" aria-labelledby="tuner-title">
      <p className="eyebrow">{t('tuner.eyebrow')}</p>
      <h1 id="tuner-title">{t('tuner.title')}</h1>
      <p>{t('tuner.instruction')}</p>
      <MicPanel mic={mic} />
      <div className={`tuner-display${reading && holdState === 'held' ? ' held' : ''}`} data-hold={reading ? holdState : 'none'} aria-live="polite">
        {reading ? <>
          <p className="tuner-note" data-testid="tuner-note">{reading.note}<sub>{reading.octave}</sub></p>
          <p data-testid="tuner-string">{t('tuner.nearest', { string: reading.string, note: `${noteAt({ string: reading.string, fret: 0 })}${OPEN_OCTAVE[reading.string]}` })}</p>
          <div className="cents-scale" aria-hidden="true"><span className="needle" style={{ left: `${50 + needle}%` }} /></div>
          <p className={reading.inTune ? 'in-tune' : ''} data-testid="tuner-cents">
            {t('tuner.cents', { cents: `${reading.stringCents > 0 ? '+' : ''}${reading.stringCents}` })} · {direction}
          </p>
          {holdState === 'held' && <p className="hint" data-testid="tuner-held">{t('tuner.held')}</p>}
        </> : <p className="hint" data-testid="tuner-note">{t(mic.status === 'running' ? 'tuner.waiting' : 'tuner.idle')}</p>}
      </div>
      <ul className="tuned-strings" aria-label={t('tuner.tunedLabel', { count: tuned.size })}>
        {[...STRINGS].reverse().map(string => (
          <li key={string} className={tuned.has(string) ? 'tuned' : ''}>
            {tuned.has(string) ? '✓ ' : ''}{t('tuner.stringChip', { string, note: noteAt({ string, fret: 0 }) })}
          </li>
        ))}
      </ul>
      <p className="hint">{t('tuner.tunedCount', { count: tuned.size })}</p>
      <button className="next" onClick={onDone}>{t('tuner.done')}</button>
    </section>
  );
}
