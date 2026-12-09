import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chordsPlan, progressionPlan } from '../audio/schedule';
import { progressions } from '../content';
import { chordToMidis, diatonicChords, displayNumeral, resolveProgression, type KeyMode } from '../theory/keys';
import { ROOTS, type Root } from '../theory/neck';
import { usePlayback, type PlaybackStatus } from './usePlayback';

export function KeysView() {
  const { t } = useTranslation();
  const [tonic, setTonic] = useState<Root>('C');
  const [mode, setMode] = useState<KeyMode>('major');
  const [progressionId, setProgressionId] = useState(progressions[0]?.id ?? '');
  const [progressionTonic, setProgressionTonic] = useState<Root>(progressions[0]?.defaultTonic ?? 'C');
  const [bpm, setBpm] = useState(90);
  const playback = usePlayback();
  const chords = useMemo(() => diatonicChords(tonic, mode), [tonic, mode]);
  const progression = progressions.find(item => item.id === progressionId) ?? progressions[0];
  const symbols = useMemo(() => progression ? resolveProgression(progressionTonic, progression.bars) : [], [progression, progressionTonic]);

  const playChord = (symbol: string) => void playback.play(`chord-${symbol}`, chordsPlan([{ label: symbol, midis: chordToMidis(symbol) }]));
  const playingProgression = playback.playingId === `prog-${progression?.id}`;

  return (
    <div className="module">
      <p className="eyebrow">{t('keys.eyebrow')}</p>
      <h1>{t('keys.title', { tonic, mode: t(`keys.mode.${mode}`) })}</h1>
      <div className="controls">
        <label>{t('keys.tonic')}
          <select value={tonic} onChange={event => setTonic(event.target.value as Root)} data-testid="key-tonic">
            {ROOTS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>{t('keys.modeLabel')}
          <select value={mode} onChange={event => setMode(event.target.value as KeyMode)} data-testid="key-mode">
            <option value="major">{t('keys.mode.major')}</option>
            <option value="minor">{t('keys.mode.minor')}</option>
          </select>
        </label>
      </div>
      <AudioStatus status={playback.status} />
      <div className="table-scroll">
        <table data-testid="diatonic-table">
          <caption className="visually-hidden">{t('keys.tableCaption', { tonic, mode: t(`keys.mode.${mode}`) })}</caption>
          <thead><tr><th scope="col">{t('keys.degree')}</th><th scope="col">{t('keys.triad')}</th><th scope="col">{t('keys.seventh')}</th><th scope="col">{t('keys.chordScale')}</th></tr></thead>
          <tbody>
            {chords.map(chord => (
              <tr key={chord.roman}>
                <th scope="row">{chord.roman}<br /><small>{chord.romanSeventh}</small></th>
                <td><button type="button" className="btn small" aria-label={t('keys.playChord', { symbol: chord.triad })} onClick={() => playChord(chord.triad)}>▶ {chord.triad}</button></td>
                <td><button type="button" className="btn small" aria-label={t('keys.playChord', { symbol: chord.seventh })} onClick={() => playChord(chord.seventh)}>▶ {chord.seventh}</button></td>
                <td>{chord.scaleTonic} {t(`content.scales.${chord.scaleId}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="progression-title">
        <h2 id="progression-title">{t('keys.progressionTitle')}</h2>
        <div className="btn-row" role="group" aria-label={t('keys.progressionTitle')}>
          {progressions.map(item => <button key={item.id} type="button" className="btn" aria-pressed={item.id === progression?.id} onClick={() => {
            playback.stop(); setProgressionId(item.id); setProgressionTonic(item.defaultTonic);
          }}>{t(item.nameKey)}</button>)}
        </div>
        {progression && <div className="card" data-testid="progression-card">
          <p>{t(progression.noteKey)}</p>
          {progression.nonDiatonic && <p className="hint">{t('keys.nonDiatonic')}</p>}
          <div className="controls">
            <label>{t('keys.progressionKey', { mode: t(`keys.mode.${progression.mode}`) })}
              <select value={progressionTonic} onChange={event => { playback.stop(); setProgressionTonic(event.target.value as Root); }} data-testid="progression-tonic">
                {ROOTS.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>{t('keys.tempo', { bpm })}
              <input type="range" min={50} max={160} step={5} value={bpm} onChange={event => setBpm(Number(event.target.value))} />
            </label>
          </div>
          <ol className="bars" data-testid="progression-bars">
            {progression.bars.map((bar, index) => {
              const current = playingProgression && playback.slot === index;
              return <li key={`${bar}-${index}`} className={current ? 'current' : ''} aria-current={current ? 'step' : undefined}>
                {current && <span aria-hidden="true">▶ </span>}<b>{symbols[index]}</b><small>{displayNumeral(bar)}</small>
              </li>;
            })}
          </ol>
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={playback.status === 'unsupported'} data-testid="progression-play"
              onClick={() => void playback.play(`prog-${progression.id}`, progressionPlan(symbols, bpm, progression.beatsPerBar))}>
              {playingProgression ? t('keys.restart') : t('keys.play')}
            </button>
            <button type="button" className="btn" disabled={!playback.playingId} onClick={playback.stop}>{t('keys.stop')}</button>
          </div>
        </div>}
      </section>
    </div>
  );
}

export function AudioStatus({ status }: { status: PlaybackStatus }) {
  const { t } = useTranslation();
  return <p className="hint" aria-live="polite" data-testid="audio-status">{t(`audio.${status}`)}</p>;
}
