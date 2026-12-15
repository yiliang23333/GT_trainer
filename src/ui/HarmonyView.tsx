import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DRILL_LEVELS, harmonyDrills, jamChartHash, type DrillLevel, type HarmonyDrill } from '../content/harmony';
import { chordAtBeat, commonTones, easiestVoicing, targetTones, toneSpots } from '../theory/harmony';
import { jamChords, type JamChord } from '../theory/jam';
import { displayNumeral } from '../theory/keys';
import { positionKey } from '../theory/neck';
import { loadHarmonyProgress, recordClean, saveHarmonyProgress, type HarmonyProgress } from '../storage/harmonyProgress';
import { Fretboard, type BoardMark } from './Fretboard';
import { Icon } from './Icon';
import { hashQuery } from './Nav';
import { useMetronome } from './useMetronome';
import type { Mic } from './useMicrophone';
import { HarmonyListener } from './HarmonyListener';
import './jam.css';

const KNOWN = new Set(harmonyDrills.map(drill => drill.id));
/** One bar of clicks before the first chord, so the first change is not a surprise. */
const COUNT_IN = 4;

function startDrill(progress: HarmonyProgress): HarmonyDrill {
  const fromLink = harmonyDrills.find(drill => drill.id === hashQuery().get('id'));
  return fromLink ?? harmonyDrills.find(drill => drill.id === progress.current) ?? harmonyDrills[0]!;
}

export function HarmonyView({ mic }: { mic: Mic }) {
  const { t } = useTranslation();
  const [{ progress, ok: loaded }] = useState(() => loadHarmonyProgress(KNOWN));
  const [saved, setSaved] = useState<HarmonyProgress>(progress);
  const [storageOk, setStorageOk] = useState(loaded);
  const [drill, setDrill] = useState<HarmonyDrill>(() => startDrill(progress));
  const [level, setLevel] = useState<DrillLevel>(drill.level);
  const [justSaved, setJustSaved] = useState(false);
  const metronome = useMetronome();
  // setBpm is a fresh function each render; keep it in a ref so the drill effect runs only when the drill changes.
  const control = useRef(metronome);
  control.current = metronome;
  const chords = useMemo(() => jamChords(drill.tonic, drill.mode, drill.bars, 'asWritten'), [drill]);

  const persist = (next: HarmonyProgress) => {
    setSaved(next);
    setStorageOk(saveHarmonyProgress(next));
  };
  // Opening a drill sets its tempo, stops any running clicks and remembers where the player is.
  useEffect(() => {
    control.current.stop();
    control.current.setBpm(drill.bpm);
    setJustSaved(false);
  }, [drill]);
  useEffect(() => {
    if (saved.current !== drill.id) persist({ ...saved, current: drill.id });
  }, [drill.id, saved]);

  const index = metronome.running && metronome.beat ? metronome.beat.index : null;
  const countIn = index !== null && index < COUNT_IN;
  const place = index !== null && !countIn ? chordAtBeat(index - COUNT_IN, drill.beatsPerChord, chords.length) : null;
  const now = chords[place?.index ?? 0]!;
  const next = chords[place?.next ?? 1 % chords.length]!;
  const best = saved.clean[drill.id];

  const markClean = () => {
    persist(recordClean(saved, drill.id, metronome.bpm));
    setJustSaved(true);
  };

  return (
    <div className="module jam harmony">
      <p className="eyebrow">{t('harmony.eyebrow')}</p>
      <h1>{t('harmony.title')}</h1>
      <p className="hint">{t('harmony.intro')}</p>
      {!storageOk && <p className="callout" role="alert" data-testid="harmony-storage-error"><Icon name="alert" />{t('harmony.storageError')}</p>}

      <div className="btn-row chips" role="group" aria-label={t('harmony.levelLabel')} data-testid="harmony-levels">
        {DRILL_LEVELS.map(item => <button key={item} type="button" className="btn small" aria-pressed={level === item} data-level={item} onClick={() => setLevel(item)}>
          {t(`harmony.level.${item}`)}
        </button>)}
      </div>
      <p className="hint">{t(`harmony.levelNote.${level}`)}</p>
      <ul className="harmony-list" data-testid="harmony-list">
        {harmonyDrills.filter(item => item.level === level).map(item => (
          <li key={item.id}>
            <button type="button" className="btn harmony-pick" aria-pressed={drill.id === item.id} data-drill={item.id} onClick={() => setDrill(item)}>
              <span>{t(`content.harmony.${item.key}.title`)}</span>
              <small>{chordLine(item)}{saved.clean[item.id] ? ` · ${t('harmony.bestShort', { bpm: saved.clean[item.id] })}` : ''}</small>
            </button>
          </li>
        ))}
      </ul>

      <section className="panel jam-stage" aria-labelledby="harmony-now" data-testid="harmony-stage" data-state={metronome.running ? 'playing' : 'idle'}>
        <div className="jam-head">
          <h2 id="harmony-now" data-testid="harmony-title">{t(`content.harmony.${drill.key}.title`)}</h2>
          <p className="hint">{t(`content.harmony.${drill.key}.note`)}</p>
        </div>
        <ol className="chips harmony-chart" aria-label={t('harmony.chart')} data-testid="harmony-chart">
          {chords.map((chord, at) => <li key={at} aria-current={place?.index === at ? 'step' : undefined}><b>{chord.symbol}</b><small>{displayNumeral(chord.numeral)}</small></li>)}
        </ol>
        <div className="jam-chords">
          <div className="jam-chord now" data-testid="harmony-current" data-symbol={place ? now.symbol : ''}>
            <span className="label">{t('jam.now')}</span>
            <strong>{place ? now.symbol : countIn ? COUNT_IN - (index ?? 0) : now.symbol}</strong>
            <small>{place || !countIn ? displayNumeral(now.numeral) : t('harmony.countIn')}</small>
          </div>
          <div className="jam-chord next" data-testid="harmony-next" data-change={place?.changeNext ? 'true' : 'false'}>
            <span className="label">{place?.changeNext ? t('harmony.changeNow') : t('jam.next')}</span>
            <strong>{place ? next.symbol : now.symbol}</strong>
            <small>{displayNumeral(place ? next.numeral : now.numeral)}</small>
          </div>
        </div>
        <p className="status-line" role="status" data-testid="harmony-status">
          {metronome.running
            ? countIn ? t('harmony.countIn') : t('harmony.beatStatus', { beat: (place?.beat ?? 0) + 1, beats: drill.beatsPerChord })
            : t('harmony.stopped')}
        </p>
        <div className="btn-row transport-row">
          <button type="button" className="btn primary" data-testid="harmony-toggle" onClick={() => metronome.running ? metronome.stop() : metronome.start()}>
            {metronome.running ? t('harmony.stop') : t('harmony.start')}
          </button>
          <label className="inline">{t('harmony.bpm', { bpm: metronome.bpm })}
            <input type="range" min={30} max={160} value={metronome.bpm} data-testid="harmony-bpm" onChange={event => metronome.setBpm(Number(event.target.value))} />
          </label>
        </div>
        {metronome.error && <p className="callout" role="alert"><Icon name="alert" />{t('harmony.audioError')}</p>}
        {metronome.stoppedInBackground && <p className="hint" role="status">{t('harmony.stoppedInBackground')}</p>}
        <HarmonyListener key={drill.id} mic={mic} meter={metronome} drill={drill} chord={now}
          chords={chords} countIn={COUNT_IN} />
      </section>

      <section aria-labelledby="harmony-how">
        <h2 id="harmony-how">{t('harmony.howTitle')}</h2>
        <p>{t(`content.harmony.${drill.key}.how`)}</p>
        <p className="hint">{t(drill.kind === 'change' ? 'harmony.changeTip' : 'harmony.tonesTip')}</p>
      </section>

      {drill.kind === 'change'
        ? <ChangeBoards now={now} next={next} />
        : <ToneBoard chord={now} drill={drill} />}

      <section className="card harmony-progress" aria-labelledby="harmony-progress-title">
        <h2 id="harmony-progress-title">{t('harmony.progressTitle')}</h2>
        <p data-testid="harmony-best">{best ? t('harmony.best', { bpm: best }) : t('harmony.noBest')}</p>
        <div className="btn-row">
          <button type="button" className="btn" data-testid="harmony-clean" onClick={markClean}>
            <Icon name="check" />{t('harmony.markClean', { bpm: metronome.bpm })}
          </button>
          <a className="btn" href={jamChartHash(drill, metronome.bpm)} data-testid="harmony-jam"><Icon name="jam" />{t('harmony.toJam')}</a>
        </div>
        {justSaved && <p role="status" className="hint" data-testid="harmony-saved">{storageOk ? t('harmony.saved') : t('harmony.notSaved')}</p>}
        <p className="hint">{t('harmony.selfReport')}</p>
      </section>
    </div>
  );
}

function chordLine(drill: HarmonyDrill): string {
  try { return jamChords(drill.tonic, drill.mode, drill.bars, 'asWritten').map(chord => chord.symbol).join(' – '); } catch { return ''; }
}

function ChangeBoards({ now, next }: { now: JamChord; next: JamChord }) {
  const { t } = useTranslation();
  const shared = commonTones(now, next);
  return (
    <section aria-labelledby="harmony-shapes">
      <h2 id="harmony-shapes">{t('harmony.shapesTitle')}</h2>
      <p className="hint" data-testid="harmony-common">{shared.length ? t('harmony.common', { notes: shared.join(', ') }) : t('harmony.noCommon')}</p>
      <div className="voicings">
        {[now, next].map((chord, at) => <ShapeCard key={`${at}-${chord.symbol}`} chord={chord} role={at === 0 ? 'now' : 'next'} />)}
      </div>
    </section>
  );
}

function ShapeCard({ chord, role }: { chord: JamChord; role: 'now' | 'next' }) {
  const { t } = useTranslation();
  const voicing = easiestVoicing(chord);
  if (!voicing) return <article className="card voicing"><h3>{chord.symbol}</h3><p className="hint">{t('chords.noVoicing')}</p></article>;
  const marks = new Map<string, BoardMark>(voicing.notes.map(note => [positionKey(note), { label: note.degree, tone: note.degree === 'R' ? 'root' : 'tone' }]));
  const lowest = Math.min(...voicing.notes.map(note => note.fret));
  const from = lowest === 0 || voicing.baseFret <= 1 ? 0 : voicing.baseFret - 1;
  const muted = voicing.frets.map((fret, index) => fret === null ? 6 - index : null).filter((value): value is number => value !== null);
  const to = Math.max(from + 4, ...voicing.notes.map(note => note.fret));
  return (
    <article className="card voicing" data-testid={`harmony-shape-${role}`}>
      <h3>{t(`harmony.role.${role}`)} · {chord.symbol} · <code>{voicing.shape}</code></h3>
      <Fretboard testId={`harmony-board-${role}`} label={t('chords.voicingBoard', { symbol: chord.symbol, shape: voicing.shape })}
        from={from} to={to} marks={marks} openLabel={t('open')}
        describe={(position, mark) => `${t('position', { string: position.string, fret: position.fret })}${mark ? ` · ${mark.label}` : ''}`} />
      <p className="hint">{muted.length ? t('chords.muted', { strings: muted.join(', ') }) : t('chords.allStrings')}</p>
    </article>
  );
}

function ToneBoard({ chord, drill }: { chord: JamChord; drill: HarmonyDrill }) {
  const { t } = useTranslation();
  const target = drill.target ?? 'root';
  const [from, to] = drill.window;
  const spots = toneSpots(chord, target, from, to);
  const marks = new Map<string, BoardMark>(spots.map(spot => [positionKey(spot), { label: spot.label, tone: spot.target ? 'tone' : 'root' }]));
  const wanted = targetTones(chord, target);
  return (
    <section aria-labelledby="harmony-tones">
      <h2 id="harmony-tones">{t('harmony.tonesTitle', { symbol: chord.symbol })}</h2>
      <p data-testid="harmony-targets">{wanted.length
        ? t(`harmony.target.${target}`, { notes: wanted.map(tone => `${tone.note} (${tone.label})`).join(', ') })
        : t('harmony.noTarget')}</p>
      <Fretboard testId="harmony-tone-board" label={t('harmony.toneBoard', { symbol: chord.symbol, from, to })}
        from={from} to={to} marks={marks} openLabel={t('open')}
        describe={(position, mark) => `${t('position', { string: position.string, fret: position.fret })}${mark ? ` · ${mark.label}` : ''}`} />
      <p className="legend">{t('harmony.toneLegend')}</p>
    </section>
  );
}
