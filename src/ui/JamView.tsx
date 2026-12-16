import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { JamPlayer } from '../audio/jamPlayer';
import { barOfStep, clampJamBpm, COMP_STYLES, GROOVE_IDS, GROOVES, JAM_MAX_BPM, JAM_MIN_BPM, JAM_PARTS, type JamPart, type JamSetup } from '../audio/jamPattern';
import { formatSeconds } from '../audio/studioDsp';
import { phrases } from '../content';
import { jamFromChart, jamFromPhrase, jamPresets, MAX_JAM_BARS, referenceSongs, type JamConfig, type JamPreset, type ScaleChoice } from '../content/jam';
import { recommendSongs, GROOVE_STYLE } from '../content/songRecommend';
import { applyVoicing, diatonicDegree, diatonicNumerals, jamChords, switchMode, transposeRoot, type JamChord } from '../theory/jam';
import { tokenize } from '../theory/progressionMatch';
import { displayNumeral, type KeyMode } from '../theory/keys';
import { chroma, positionKey, ROOTS, type Root } from '../theory/neck';
import { getScale, scaleOnFretboard } from '../theory/scales';
import { cleanJamName, loadJamLibrary, saveJamLibrary, type SavedJam } from '../storage/jamLibrary';
import { Fretboard, type BoardMark } from './Fretboard';
import { Icon } from './Icon';
import { hashQuery } from './Nav';
import { SongRecommendations } from './SongRecommendations';
import { useStudio } from './useStudio';
import './studio.css';
import './jam.css';

type Source = { kind: 'preset'; id: string } | { kind: 'saved'; id: string } | { kind: 'phrase'; id: string } | { kind: 'custom' };

const configOf = ({ id: _id, titleKey: _title, noteKey: _note, ...config }: JamPreset): JamConfig => config;
const BOARD_TO = 12;

function initial(): { source: Source; config: JamConfig } {
  const phraseId = hashQuery().get('phrase');
  const phrase = phrases.find(item => item.id === phraseId);
  if (phrase) {
    try {
      const config = jamFromPhrase(phrase);
      const bpm = Number(hashQuery().get('bpm'));
      return { source: { kind: 'phrase', id: phrase.id }, config: Number.isFinite(bpm) && bpm > 0 ? { ...config, bpm: clampJamBpm(bpm) } : config };
    } catch { /* fall back to the first preset */ }
  }
  const query = hashQuery();
  const bars = query.get('bars');
  if (bars) {
    try {
      const config = jamFromChart(query.get('tonic') ?? '', query.get('mode') ?? '', bars.split(','), query.get('style') ?? '', Number(query.get('bpm') ?? '80'));
      return { source: { kind: 'custom' }, config };
    } catch { /* fall back to the first preset */ }
  }
  const presetId = query.get('preset');
  const preset = jamPresets.find(item => item.id === presetId) ?? jamPresets[0]!;
  return { source: { kind: 'preset', id: preset.id }, config: configOf(preset) };
}

function safeChords(config: JamConfig): JamChord[] {
  try { return jamChords(config.tonic, config.mode, config.bars, config.voicing); } catch { return []; }
}

export function JamView() {
  const { t } = useTranslation();
  const studio = useStudio({ shared: false, captureJam: true });
  const [mixUrl, setMixUrl] = useState('');
  useEffect(() => {
    const mix = studio.take?.mix;
    const url = mix instanceof Blob ? URL.createObjectURL(mix) : '';
    setMixUrl(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [studio.take]);
  const [{ source, config }, setState] = useState(initial);
  const [scaleIndex, setScaleIndex] = useState(0);
  const [selectedBar, setSelectedBar] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [problem, setProblem] = useState<'unsupported' | null>(null);
  const [volumes, setVolumes] = useState<Record<JamPart, number>>({ drums: 0.8, bass: 0.8, comp: 0.6 });
  const [muted, setMuted] = useState<Record<JamPart, boolean>>({ drums: false, bass: false, comp: false });
  const [library, setLibrary] = useState(() => loadJamLibrary());
  const [name, setName] = useState('');
  const [saveState, setSaveState] = useState<{ ok: boolean; name: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const player = useRef<JamPlayer | null>(null);

  const chords = useMemo(() => safeChords(config), [config]);
  const setup = useMemo<JamSetup>(() => ({ groove: GROOVES[config.groove], chords, comp: config.comp, bpm: config.bpm }), [chords, config.groove, config.comp, config.bpm]);
  const scales: ScaleChoice[] = [config.scale, ...config.altScales];
  const scaleChoice = scales[scaleIndex] ?? config.scale;

  const stop = useCallback(() => {
    player.current?.stop();
    setPlaying(false);
    setStep(null);
  }, []);

  // Audio is released with the Studio engine when the page is left, hidden or unmounted.
  useEffect(() => studio.onRelease(() => {
    player.current?.stop();
    player.current = null;
    setPlaying(false);
    setStep(null);
  }), [studio.onRelease]);
  useEffect(() => () => { player.current?.stop(); player.current = null; }, []);

  useEffect(() => { if (playing) player.current?.update(setup); }, [playing, setup]);

  useEffect(() => {
    if (!playing) return;
    let request = 0;
    const tick = () => {
      setStep(player.current?.currentStep() ?? null);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing]);

  const start = () => {
    if (chords.length === 0) return;
    let engine;
    try { engine = studio.engine(); } catch { setProblem('unsupported'); return; }
    setProblem(null);
    if (!player.current) {
      const created = new JamPlayer(engine.context, engine.backingGain);
      for (const part of JAM_PARTS) { created.setVolume(part, volumes[part]); created.setMuted(part, muted[part]); }
      player.current = created;
    }
    void engine.context.resume();
    player.current.start(setup, 1);
    setPlaying(true);
  };

  const position = playing && step !== null ? barOfStep(step, setup.groove, chords.length) : null;
  const shownBar = position && !position.countIn ? position.bar : Math.min(selectedBar, Math.max(0, chords.length - 1));
  const chord = chords[shownBar];
  const nextChord = chords.length > 0 ? chords[(shownBar + 1) % chords.length] : undefined;

  const update = (change: Partial<JamConfig>, keepSource = false) => setState(current => ({
    source: keepSource ? current.source : current.source.kind === 'phrase' ? current.source : { kind: 'custom' },
    config: { ...current.config, ...change }
  }));
  const choosePreset = (preset: JamPreset) => {
    setState({ source: { kind: 'preset', id: preset.id }, config: configOf(preset) });
    setScaleIndex(0);
    setSelectedBar(0);
  };
  const setTonic = (tonic: Root) => update({
    tonic,
    scale: { ...config.scale, root: transposeRoot(config.scale.root, config.tonic, tonic) },
    altScales: config.altScales.map(scale => ({ ...scale, root: transposeRoot(scale.root, config.tonic, tonic) }))
  });
  const setMode = (mode: KeyMode) => {
    setScaleIndex(0);
    update({
      mode, bars: switchMode(config.bars, config.mode, mode),
      scale: { root: config.tonic, id: mode === 'major' ? 'major' : 'naturalMinor' },
      altScales: [{ root: config.tonic, id: mode === 'major' ? 'majorPentatonic' : 'minorPentatonic' }]
    });
  };
  const setBar = (index: number, numeral: string) => update({ bars: config.bars.map((bar, i) => i === index ? numeral : bar) });

  const marks = useMemo(() => {
    const result = new Map<string, BoardMark>();
    let scale;
    try { scale = getScale(scaleChoice.root, scaleChoice.id); } catch { return result; }
    const targets = new Map(chord?.tones.map(tone => [tone.chroma, tone.label]) ?? []);
    for (const note of scaleOnFretboard(scale, 0, BOARD_TO)) {
      const label = targets.get(chroma(note.note));
      result.set(positionKey(note), label ? { label, tone: label === 'R' ? 'root' : 'tone' } : { label: note.note, tone: 'muted' });
    }
    return result;
  }, [chord, scaleChoice.id, scaleChoice.root]);
  const scaleNotes = useMemo(() => { try { return getScale(scaleChoice.root, scaleChoice.id).notes; } catch { return []; } }, [scaleChoice.id, scaleChoice.root]);
  const outside = chord?.tones.filter(tone => !scaleNotes.some(note => chroma(note) === tone.chroma)).map(tone => tone.note) ?? [];
  const scaleName = (choice: ScaleChoice) => `${choice.root} ${t(`content.scales.${choice.id}`)}`;

  const preset = source.kind === 'preset' ? jamPresets.find(item => item.id === source.id) : undefined;
  const phrase = source.kind === 'phrase' ? phrases.find(item => item.id === source.id) : undefined;
  const saved = source.kind === 'saved' ? library.items.find(item => item.id === source.id) : undefined;
  const recommendations = useMemo(() => recommendSongs({
    tokens: tokenize(chords), tonic: config.tonic, mode: config.mode,
    scaleIds: [config.scale.id, ...config.altScales.map(item => item.id)], style: GROOVE_STYLE[config.groove]
  }, referenceSongs), [chords, config.tonic, config.mode, config.scale.id, config.altScales, config.groove]);

  const persist = (items: SavedJam[]): boolean => {
    const ok = saveJamLibrary(items);
    if (ok) setLibrary({ items, ok: true });
    return ok;
  };
  const saveCurrent = () => {
    const finalName = cleanJamName(name) || t('jam.editor.defaultName', { n: library.items.length + 1 });
    const id = `jam-${Date.now().toString(36)}`;
    const ok = persist([{ id, name: finalName, savedAt: Date.now(), config }, ...library.items]);
    setSaveState({ ok, name: finalName });
    if (ok) setState(current => ({ ...current, source: { kind: 'saved', id } }));
  };
  const deleteSaved = (id: string) => {
    setConfirmDelete(null);
    const ok = persist(library.items.filter(item => item.id !== id));
    if (!ok) setSaveState({ ok: false, name: '' });
    else if (source.kind === 'saved' && source.id === id) setState(current => ({ ...current, source: { kind: 'custom' } }));
  };

  const voicingList = diatonicNumerals(config.mode, config.voicing === 'seventh' ? 'seventh' : 'triad');
  const inputOn = studio.input === 'on';
  const title = phrase ? t('jam.fromPhrase', { title: t(phrase.titleKey) }) : preset ? t(preset.titleKey) : saved ? saved.name : t('jam.custom');

  return (
    <div className="module jam">
      <p className="eyebrow">{t('jam.eyebrow')}</p>
      <h1>{t('jam.title')}</h1>
      <p className="hint">{t('jam.intro')}</p>

      {phrase && <p className="callout" data-testid="jam-phrase-banner">
        <Icon name="phrases" />{t('jam.fromPhrase', { title: t(phrase.titleKey) })}{' '}
        <a href={`#/phrases?id=${encodeURIComponent(phrase.id)}&step=apply&bpm=${config.bpm}`} data-testid="jam-back-phrase">{t('jam.backToPhrase')}</a>
      </p>}

      <div className="btn-row chips" role="group" aria-label={t('jam.presetLabel')} data-testid="jam-presets">
        {jamPresets.map(item => <button key={item.id} type="button" className="btn small" aria-pressed={source.kind === 'preset' && source.id === item.id}
          data-preset={item.id} onClick={() => choosePreset(item)}>{t(item.titleKey)}</button>)}
      </div>

      <section className="panel jam-stage" data-state={playing ? 'playing' : 'idle'} aria-labelledby="jam-now">
        <div className="jam-head">
          <h2 id="jam-now" data-testid="jam-title">{title}</h2>
          {preset && <p className="hint">{t(preset.noteKey)}</p>}
        </div>
        <div className="jam-chords">
          <div className="jam-chord now" data-testid="jam-current" data-symbol={chord?.symbol ?? ''}>
            <span className="label">{t('jam.now')}</span>
            <strong>{chord?.symbol ?? '—'}</strong>
            <small>{chord ? displayNumeral(chord.numeral) : ''}</small>
          </div>
          <div className="jam-chord next" data-testid="jam-next">
            <span className="label">{t('jam.next')}</span>
            <strong>{nextChord?.symbol ?? '—'}</strong>
            <small>{nextChord ? displayNumeral(nextChord.numeral) : ''}</small>
          </div>
        </div>
        <p className="status-line" role="status" data-testid="jam-status" data-playing={playing ? 'true' : 'false'} data-bar={position && !position.countIn ? position.bar + 1 : 0}>
          {playing
            ? position?.countIn || position === null ? t('jam.countIn') : t('jam.barStatus', { bar: position.bar + 1, total: chords.length })
            : t('jam.stopped')}
        </p>
        <div className="btn-row transport-row">
          {playing
            ? <button type="button" className="btn primary big" data-testid="jam-stop" onClick={stop}>■ {t('jam.stop')}</button>
            : <button type="button" className="btn primary big" data-testid="jam-start" disabled={chords.length === 0} onClick={start}><Icon name="play" />{t('jam.start')}</button>}
          <label className="slider jam-bpm" htmlFor="jam-bpm">
            <span>{t('jam.bpm', { bpm: config.bpm })}</span>
            <input id="jam-bpm" type="range" min={JAM_MIN_BPM} max={JAM_MAX_BPM} step={2} value={config.bpm} data-testid="jam-bpm"
              onChange={event => update({ bpm: clampJamBpm(Number(event.target.value)) }, true)} />
          </label>
        </div>
        {problem && <p className="notice" role="alert">{t('audio.unsupported')}</p>}
        <p className="callout" role="note"><Icon name="headphones" />{t('jam.volumeHint')}</p>

        <ol className="jam-bars" data-testid="jam-bars" aria-label={t('jam.progression')}>
          {chords.map((item, index) => {
            const current = index === shownBar;
            return <li key={index} className={current ? 'current' : ''} aria-current={current ? 'step' : undefined}>
              <button type="button" className="bar-btn" aria-pressed={!playing && index === selectedBar} onClick={() => setSelectedBar(index)}
                aria-label={t('jam.editor.bar', { n: index + 1 }) + `: ${item.symbol}`}>
                {current && <span aria-hidden="true">▶ </span>}<b>{item.symbol}</b><small>{displayNumeral(item.numeral)}</small>
              </button>
            </li>;
          })}
        </ol>
      </section>

      <section className="panel" aria-labelledby="jam-scale">
        <h2 id="jam-scale">{t('jam.scaleLabel')}</h2>
        <div className="btn-row" role="group" aria-label={t('jam.scaleLabel')}>
          {scales.map((choice, index) => <button key={`${choice.root}-${choice.id}`} type="button" className="btn small" aria-pressed={index === scaleIndex}
            onClick={() => setScaleIndex(index)}>{scaleName(choice)}</button>)}
        </div>
        {chord && <>
          <p data-testid="jam-targets">{t('jam.scaleNow', { scale: scaleName(scaleChoice), chord: chord.symbol })} · {t('jam.chordTones', { tones: chord.tones.map(tone => `${tone.note} (${tone.label})`).join(' ') })}</p>
          {outside.length > 0 && <p className="hint" data-testid="jam-outside"><Icon name="alert" />{t('jam.outside', { notes: outside.join(' ') })}</p>}
          <Fretboard testId="jam-board" label={t('jam.boardLabel', { scale: scaleName(scaleChoice), chord: chord.symbol })} from={0} to={BOARD_TO}
            marks={marks} openLabel={t('open')}
            describe={(spot, mark) => `${t('position', { string: spot.string, fret: spot.fret })}${mark ? ` · ${mark.label}` : ''}`} />
          <p className="hint">{t('jam.legend')}</p>
        </>}
      </section>

      <details className="panel" data-testid="jam-settings">
        <summary>{t('jam.settings')}</summary>
        <div className="controls">
          <label>{t('jam.key')}
            <select value={config.tonic} data-testid="jam-tonic" onChange={event => setTonic(event.target.value as Root)}>
              {ROOTS.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>{t('jam.mode.label')}
            <select value={config.mode} data-testid="jam-mode" onChange={event => setMode(event.target.value as KeyMode)}>
              <option value="major">{t('jam.mode.major')}</option>
              <option value="minor">{t('jam.mode.minor')}</option>
            </select>
          </label>
          <label>{t('jam.groove.label')}
            <select value={config.groove} data-testid="jam-groove" onChange={event => update({ groove: event.target.value as JamConfig['groove'] })}>
              {GROOVE_IDS.map(id => <option key={id} value={id}>{t(`jam.groove.${id}`)}</option>)}
            </select>
          </label>
          <label>{t('jam.comp.label')}
            <select value={config.comp} data-testid="jam-comp" onChange={event => update({ comp: event.target.value as JamConfig['comp'] })}>
              {COMP_STYLES.map(id => <option key={id} value={id}>{t(`jam.comp.${id}`)}</option>)}
            </select>
          </label>
          <label>{t('jam.voicing.label')}
            <select value={config.voicing} data-testid="jam-voicing" onChange={event => update({ voicing: event.target.value as JamConfig['voicing'] })}>
              {(['triad', 'seventh', 'asWritten'] as const).map(id => <option key={id} value={id}>{t(`jam.voicing.${id}`)}</option>)}
            </select>
          </label>
        </div>
      </details>

      <details className="panel" data-testid="jam-mixer">
        <summary>{t('jam.mixer.label')}</summary>
        <div className="jam-mixer">
          {JAM_PARTS.map(part => <div key={part} className="mixer-row">
            <label className="slider" htmlFor={`jam-vol-${part}`}>
              <span>{t(`jam.mixer.${part}`)} <output htmlFor={`jam-vol-${part}`}>{Math.round(volumes[part] * 100)}%</output></span>
              <input id={`jam-vol-${part}`} type="range" min={0} max={1} step={0.05} value={volumes[part]} aria-label={t('jam.mixer.volume', { part: t(`jam.mixer.${part}`) })}
                onChange={event => { const value = Number(event.target.value); setVolumes(current => ({ ...current, [part]: value })); player.current?.setVolume(part, value); }} />
            </label>
            <button type="button" className="btn small" aria-pressed={muted[part]} data-testid={`jam-mute-${part}`}
              onClick={() => { const value = !muted[part]; setMuted(current => ({ ...current, [part]: value })); player.current?.setMuted(part, value); }}>
              {t('jam.mixer.mute', { part: t(`jam.mixer.${part}`) })}
            </button>
          </div>)}
        </div>
      </details>

      <details className="panel" data-testid="jam-editor">
        <summary>{t('jam.editor.label')}</summary>
        <p className="hint">{t('jam.editor.hint')}</p>
        <ol className="jam-editor-bars">
          {config.bars.map((bar, index) => {
            const diatonic = diatonicDegree(config.mode, bar) >= 0;
            const value = diatonic && config.voicing !== 'asWritten' ? applyVoicing(config.mode, bar, config.voicing) : bar;
            const options = diatonic && voicingList.includes(value) ? voicingList : [value, ...voicingList];
            return <li key={index}>
              <label>{t('jam.editor.bar', { n: index + 1 })}
                <select value={value} data-testid={`jam-bar-${index}`} onChange={event => setBar(index, event.target.value)}>
                  {options.map(option => <option key={option} value={option}>
                    {displayNumeral(option)}{diatonicDegree(config.mode, option) < 0 ? ` (${t('jam.editor.outsideKey')})` : ''}
                  </option>)}
                </select>
              </label>
            </li>;
          })}
        </ol>
        <div className="btn-row">
          <button type="button" className="btn small" data-testid="jam-add-bar" disabled={config.bars.length >= MAX_JAM_BARS}
            onClick={() => update({ bars: [...config.bars, config.mode === 'major' ? 'I' : 'i'] })}>+ {t('jam.editor.add')}</button>
          <button type="button" className="btn small" data-testid="jam-remove-bar" disabled={config.bars.length <= 1}
            onClick={() => { update({ bars: config.bars.slice(0, -1) }); setSelectedBar(bar => Math.min(bar, config.bars.length - 2)); }}>− {t('jam.editor.remove')}</button>
        </div>
        <div className="controls">
          <label>{t('jam.editor.name')}
            <input type="text" maxLength={60} value={name} data-testid="jam-name" placeholder={t('jam.editor.defaultName', { n: library.items.length + 1 })} onChange={event => setName(event.target.value)} />
          </label>
        </div>
        <div className="btn-row">
          <button type="button" className="btn primary" data-testid="jam-save" disabled={!library.ok} onClick={saveCurrent}>{t('jam.editor.save')}</button>
        </div>
        {!library.ok && <p className="notice" role="alert" data-testid="jam-load-failed">{t('jam.editor.loadFailed')}</p>}
        {saveState && <p className={saveState.ok ? 'save-line saved' : 'notice'} role="status" data-testid="jam-save-state" data-ok={saveState.ok}>
          <Icon name={saveState.ok ? 'check' : 'alert'} />{saveState.ok ? t('jam.editor.saved', { name: saveState.name }) : t('jam.editor.saveFailed')}
        </p>}
        <h3>{t('jam.customLabel')}</h3>
        {library.items.length === 0 ? <p className="hint">{t('jam.editor.none')}</p> : <ul className="jam-saved" data-testid="jam-saved">
          {library.items.map(item => <li key={item.id} data-name={item.name}>
            <span>{item.name} <small>{item.config.tonic} · {item.config.bars.map(displayNumeral).join(' ')}</small></span>
            {confirmDelete === item.id
              ? <span className="btn-row confirm" role="group" aria-label={t('jam.editor.confirmDelete', { name: item.name })}>
                <span className="warning-text">{t('jam.editor.confirmDelete', { name: item.name })}</span>
                <button type="button" className="btn small danger" data-testid="jam-delete-yes" onClick={() => deleteSaved(item.id)}>{t('jam.editor.confirmYes')}</button>
                <button type="button" className="btn small" onClick={() => setConfirmDelete(null)}>{t('jam.editor.cancel')}</button>
              </span>
              : <span className="btn-row">
                <button type="button" className="btn small" data-testid="jam-load" onClick={() => { setState({ source: { kind: 'saved', id: item.id }, config: item.config }); setScaleIndex(0); setSelectedBar(0); }}>{t('jam.editor.load')}</button>
                <button type="button" className="btn small" data-testid="jam-delete" disabled={!library.ok} onClick={() => setConfirmDelete(item.id)}>{t('jam.editor.delete')}</button>
              </span>}
          </li>)}
        </ul>}
      </details>

      <details className="panel" data-testid="jam-record">
        <summary>{t('jam.record.label')}</summary>
        <p className="hint">{t('jam.record.hint')}</p>
        <p className="callout privacy"><Icon name="lock" />{t('studio.privacy')}</p>
        <p className="status-line" role="status" data-testid="jam-input-status">{t(`studio.input.status.${studio.input}`)}</p>
        <div className="btn-row">
          {inputOn || studio.input === 'starting'
            ? <button type="button" className="btn" disabled={studio.input === 'starting' || studio.recording !== 'idle'} onClick={studio.closeInput}>{t('jam.record.closeInput')}</button>
            : <button type="button" className="btn" data-testid="jam-open-input" onClick={() => { studio.setAmp({ ...studio.amp, enabled: false }); studio.openInput(); }}>{t('jam.record.openInput')}</button>}
          {studio.recording === 'idle'
            ? <button type="button" className="btn primary" data-testid="jam-rec" disabled={!inputOn} onClick={studio.startTake}>● {t('jam.record.start')}</button>
            : <button type="button" className="btn primary" data-testid="jam-rec-stop" disabled={studio.recording === 'finishing'} onClick={studio.stopTake}>■ {t('jam.record.stop')}</button>}
        </div>
        {studio.recording !== 'idle' && <p className="status-line rec" role="status">● {t('jam.record.recording')} {formatSeconds(studio.elapsed)}</p>}
        {!inputOn && studio.recording === 'idle' && <p className="hint">{t('jam.record.needInput')}</p>}
        {studio.take && <p className={`save-line ${studio.takeSave.state}`} role="status" data-testid="jam-take-save" data-state={studio.takeSave.state}>
          {t(`library.save.${studio.takeSave.state}`, { problem: studio.takeSave.problem ? t(`storage.problem.${studio.takeSave.problem}`) : '' })}
          {studio.takeSave.state === 'saved' && <> · <a href="#/studio">{t('jam.record.saved')}</a></>}
          {studio.takeSave.state === 'error' && <button type="button" className="btn small" onClick={studio.saveTake}>{t('library.retry')}</button>}
        </p>}
        {studio.take && studio.recording === 'idle' && <>
          <p className="hint">{t('jam.record.exportNote')}</p>
          {studio.take.padded && <p role="status">{t('jam.record.padded')}</p>}
          <div className="btn-row">
            <a className="btn" data-testid="jam-solo" href={studio.take.url} download="gt-solo.wav">{t('jam.record.solo')}</a>
            {mixUrl && studio.take.mix instanceof Blob
              ? <a className="btn" data-testid="jam-mix" href={mixUrl} download="gt-jam.wav">{t('jam.record.mix')}</a>
              : <button type="button" className="btn" disabled>{t('jam.record.mix')}</button>}
          </div>
          {typeof studio.take.mix === 'string' && <p role="status">{t(`jam.record.${studio.take.mix}`)}</p>}
        </>}
      </details>

      <SongRecommendations chords={chords} tonic={config.tonic} harmony={recommendations.harmony} form={recommendations.form} inspiration={recommendations.inspiration} />
    </div>
  );
}
