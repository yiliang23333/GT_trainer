import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_BPM, MIN_BPM, pulsesPerBar, SIGNATURES, tapTempo, type Signature } from '../audio/metronome';
import type { Metronome } from './useMetronome';

/** Compact, thumb-reachable metronome: big beat light, tempo stepper and start/stop always visible. */
export function MetronomePanel({ metronome }: { metronome: Metronome }) {
  const { t } = useTranslation();
  const [taps, setTaps] = useState<number[]>([]);
  const { beat, running, bpm, signature } = metronome;
  const pulses = pulsesPerBar(signature);
  const tap = () => {
    metronome.ensure();
    const result = tapTempo(taps, performance.now());
    setTaps(result.taps);
    if (result.bpm !== null) metronome.setBpm(result.bpm);
  };

  return (
    <section className="metronome" aria-labelledby="metronome-title">
      <h2 id="metronome-title">{t('metro.title')}</h2>
      <div className="metro-main">
        <div
          key={beat?.index ?? 'idle'}
          className={`beat-light ${beat ? `on ${beat.accent}` : ''}`}
          data-testid="beat-light"
          data-beat={beat ? beat.pulse + 1 : 0}
          aria-hidden="true"
        >{beat ? beat.pulse + 1 : ''}</div>
        <div className="metro-tempo">
          <div className="stepper">
            <button className="round" aria-label={t('metro.slower')} onClick={() => metronome.setBpm(bpm - 1)} disabled={bpm <= MIN_BPM}>−</button>
            <span className="bpm" data-testid="bpm" aria-live="polite">{t('metro.bpm', { bpm })}</span>
            <button className="round" aria-label={t('metro.faster')} onClick={() => metronome.setBpm(bpm + 1)} disabled={bpm >= MAX_BPM}>+</button>
          </div>
          <input
            className="bpm-slider"
            type="range"
            min={MIN_BPM}
            max={MAX_BPM}
            value={bpm}
            aria-label={t('metro.bpmLabel')}
            onChange={event => metronome.setBpm(Number(event.target.value))}
          />
        </div>
      </div>
      <ol className="pulses" aria-label={running && beat ? t('metro.beat', { pulse: beat.pulse + 1 }) : t('metro.idle')}>
        {Array.from({ length: pulses }, (_, pulse) => (
          <li key={pulse} className={`${beat?.pulse === pulse ? 'now' : ''} ${pulse === 0 ? 'down' : ''}`} />
        ))}
      </ol>
      <div className="metro-actions">
        <button className={running ? 'secondary' : 'primary'} data-testid="metronome-toggle" aria-pressed={running} onClick={running ? metronome.stop : metronome.start}>
          {t(running ? 'metro.stop' : 'metro.start')}
        </button>
        <button className="secondary" data-testid="tap-tempo" onClick={tap} title={t('metro.tapHint')}>{t('metro.tap')}</button>
      </div>
      {metronome.stoppedInBackground && <p className="mic-alert" role="status">{t('metro.background')}</p>}
      {metronome.error && <p className="mic-alert" role="alert">{t('metro.error')}</p>}
      <details className="metro-more">
        <summary>{t('metro.more')}</summary>
        <div className="segmented" role="group" aria-label={t('metro.signature')}>
          {SIGNATURES.map(item => (
            <button key={item} aria-pressed={signature === item} onClick={() => metronome.setSignature(item as Signature)}>{item}</button>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={metronome.accent} onChange={event => metronome.setAccent(event.target.checked)} />{t('metro.accent')}</label>
        <label className="range-label">{t('metro.volume')}
          <input type="range" min={0} max={1} step={0.05} value={metronome.volume} onChange={event => metronome.setVolume(Number(event.target.value))} />
        </label>
        <p className="hint">{t('metro.hint')}</p>
      </details>
    </section>
  );
}
