import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AmpSettings, FxId } from '../audio/amp';
import { addCustomPreset, AMP_PRESETS, applyPreset, duplicateName, findPreset, isCustomId, isModified, MAX_CUSTOM_PRESETS } from '../audio/ampPresets';
import { CABINETS, FX_IDS, RANGES, toneOf } from '../audio/fx';
import { ToneExchange } from './ToneExchange';
import { updateAudioSettings } from '../storage/audioSettings';
import { useAudioSettings } from './useMicrophone';
import './audio.css';

export function Slider({ id, label, value, min, max, step, display, onChange, disabled }: {
  id: string; label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void; disabled?: boolean;
}) {
  return (
    <label className="slider" htmlFor={id}>
      <span>{label} <output htmlFor={id}>{display}</output></span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={event => onChange(Number(event.target.value))} />
    </label>
  );
}

const db = (value: number) => `${value > 0 ? '+' : ''}${value} dB`;
const pct = (value: number) => `${Math.round(value * 100)}%`;

/**
 * Amp + effects panel: master on/off, the five tone presets, quick on/off per effect and fold-out knobs.
 * Choosing a preset applies the whole chain; any later tweak is shown as "modified" with a one-tap restore.
 * User presets keep every effect setting and are stored on this device only.
 */
export function AmpControls({ amp, onChange, idPrefix = 'amp' }: {
  amp: AmpSettings;
  onChange: (amp: AmpSettings, preset?: string | null) => void;
  idPrefix?: string;
}) {
  const { t } = useTranslation();
  const settings = useAudioSettings();
  const current = useMemo(() => toneOf(amp), [amp]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const preset = findPreset(settings.ampPreset, settings.customPresets);
  const modified = isModified(amp, preset);
  const label = (id: string) => isCustomId(id) ? settings.customPresets.find(item => item.id === id)?.name ?? id : t(`amp.preset.${id}`);
  const choose = (id: string) => {
    const next = findPreset(id, settings.customPresets);
    if (next) onChange(applyPreset(amp, next), id);
    setSaved(null);
  };
  const save = () => {
    const list = addCustomPreset(settings.customPresets, name, amp, Date.now());
    if (!list) return;
    const added = list[list.length - 1];
    if (!updateAudioSettings(value => ({ ...value, customPresets: list, ampPreset: added?.id ?? value.ampPreset }), true)) {
      setSaveError(true);
      return;
    }
    setSaveError(false);
    setSaved(added?.name ?? null);
    setNaming(false);
    setName('');
  };
  const remove = () => {
    if (!preset || !isCustomId(preset.id)) return;
    updateAudioSettings(value => ({ ...value, customPresets: value.customPresets.filter(item => item.id !== preset.id), ampPreset: null }));
    setSaved(null);
  };
  const id = (name: string) => `${idPrefix}-${name}`;
  const full = settings.customPresets.length >= MAX_CUSTOM_PRESETS;
  const duplicate = duplicateName(settings.customPresets, name);

  return (
    <div className="amp-controls" data-testid={id('controls')}>
      <div className="btn-row">
        <button type="button" className="btn" aria-pressed={amp.enabled} data-testid={id('toggle')} onClick={() => onChange({ ...amp, enabled: !amp.enabled })}>
          {t('studio.amp.enabled')}
        </button>
        <span className="status-line" data-testid={id('state')}>{t(amp.enabled ? 'studio.amp.on' : 'studio.amp.bypassed')}</span>
      </div>
      <div className="controls">
        <label>{t('amp.presetLabel')}
          <select data-testid={id('preset')} value={preset?.id ?? ''} onChange={event => choose(event.target.value)}>
            {!preset && <option value="">{t('amp.noPreset')}</option>}
            {AMP_PRESETS.map(item => <option key={item.id} value={item.id}>{label(item.id)}</option>)}
            {settings.customPresets.length > 0 && <optgroup label={t('amp.mine')}>
              {settings.customPresets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </optgroup>}
          </select>
        </label>
      </div>
      {modified && preset && <p className="status-line" data-testid={id('modified')}>
        {t('amp.modified', { name: label(preset.id) })}
        <button type="button" className="btn" data-testid={id('restore')} onClick={() => onChange(applyPreset(amp, preset), preset.id)}>{t('amp.restore')}</button>
      </p>}

      <ToneExchange id={id('exchange')} current={current} custom={settings.customPresets}
        render={(draft, setDraft) => <AmpKnobs amp={{ ...draft, enabled: true }} idPrefix={id('draft')} onChange={next => setDraft(toneOf(next))} />} />
      <AmpKnobs amp={amp} idPrefix={idPrefix} onChange={onChange} />
      <p className="hint">{t('amp.hint')}</p>

      <div className="btn-row">
        {naming
          ? <>
            <label className="inline">{t('amp.nameLabel')}
              <input type="text" maxLength={40} value={name} data-testid={id('name')} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') save(); }} />
            </label>
            <button type="button" className="btn primary" disabled={!name.trim() || duplicate || full} data-testid={id('save-confirm')} onClick={save}>{t('amp.save')}</button>
            <button type="button" className="btn" onClick={() => setNaming(false)}>{t('library.cancel')}</button>
          </>
          : <button type="button" className="btn" disabled={full} data-testid={id('save')} onClick={() => { setNaming(true); setSaved(null); }}>{t('amp.saveAs')}</button>}
        {preset && isCustomId(preset.id) && !naming && <button type="button" className="btn" data-testid={id('remove')} onClick={remove}>{t('amp.remove')}</button>}
      </div>
      {naming && duplicate && <p role="alert">{t('amp.exchange.duplicate')}</p>}
      {saveError && <p role="alert">{t('amp.exchange.storage')}</p>}
      {full && <p className="hint">{t('amp.full', { count: MAX_CUSTOM_PRESETS })}</p>}
      {saved && <p className="status-line" role="status" data-testid={id('saved')}>{t('amp.saved', { name: saved })}</p>}
    </div>
  );
}

function AmpKnobs({ amp, onChange, idPrefix }: {
  amp: AmpSettings; onChange: (next: AmpSettings) => void; idPrefix: string;
}) {
  const { t } = useTranslation();
  const set = <K extends FxId>(id: K, change: Partial<AmpSettings[K]>) => onChange({ ...amp, [id]: { ...amp[id], ...change } });
  const state = (on: boolean) => t(on ? 'amp.on' : 'amp.off');
  const id = (name: string) => `${idPrefix}-${name}`;
  const ir = amp.ir;
  return (
      <fieldset className="knobs" disabled={!amp.enabled}>
        <legend className="visually-hidden">{t('studio.amp.title')}</legend>
        <div className="fx-switches" role="group" aria-label={t('amp.fxTitle')}>
          {FX_IDS.map(fx => (
            <button key={fx} type="button" className="btn fx-switch" aria-pressed={amp[fx].on} data-testid={id(`fx-${fx}`)}
              onClick={() => set(fx, { on: !amp[fx].on })}>
              {!amp[fx].on && <span aria-hidden="true">○ </span>}{t('amp.toggle', { name: t(`amp.fx.${fx}`), state: state(amp[fx].on) })}
            </button>
          ))}
        </div>
        <p className="hint">{t('amp.chain')}</p>

        <details className="fx-card" open>
          <summary>{t('amp.ampEq')}</summary>
          <div className="btn-row" role="group" aria-label={t('amp.cabLabel')}>
            <span>{t('amp.cabLabel')}</span>
            {CABINETS.map(cab => (
              <button key={cab} type="button" className="btn" aria-pressed={!ir?.on && amp.cab === cab} data-testid={id(`cab-${cab}`)}
                onClick={() => onChange({ ...amp, cab, ...(ir && { ir: { ...ir, on: false } }) })}>{t(`amp.cab.${cab}`)}</button>
            ))}
            {ir && <button type="button" className="btn" aria-pressed={ir.on} data-testid={id('ir')}
              onClick={() => onChange({ ...amp, ir: { ...ir, on: !ir.on } })}>
              {t('amp.exchange.ir', { rate: ir.rate, bits: ir.bits, ms: Math.round(atob(ir.pcm).length * 8000 / ir.bits / ir.rate) })}
            </button>}
          </div>
          <div className="fx-grid">
            <Slider id={id('drive')} label={t('studio.amp.drive')} value={amp.drive} min={0} max={10} step={0.5} display={String(amp.drive)} onChange={drive => onChange({ ...amp, drive })} />
            <Slider id={id('tone')} label={t('studio.amp.tone')} value={amp.tone} min={0} max={10} step={0.5} display={String(amp.tone)} onChange={tone => onChange({ ...amp, tone })} />
            <Slider id={id('level')} label={t('studio.amp.level')} value={amp.level} min={RANGES.level[0]} max={RANGES.level[1]} step={1} display={`${amp.level} dB`} onChange={level => onChange({ ...amp, level })} />
            {(['bass', 'mid', 'treble'] as const).map(band => (
              <Slider key={band} id={id(`eq-${band}`)} label={t(`amp.knob.${band}`)} value={amp.eq[band]} min={RANGES.eq[0]} max={RANGES.eq[1]} step={1}
                display={db(amp.eq[band])} onChange={value => onChange({ ...amp, eq: { ...amp.eq, [band]: value } })} />
            ))}
          </div>
        </details>

        <details className="fx-card" data-testid={id('card-gate')}>
          <summary>{t('amp.fx.gate')} <small>({state(amp.gate.on)})</small></summary>
          <Slider id={id('gate-threshold')} label={t('amp.knob.threshold')} value={amp.gate.threshold}
            min={RANGES.gateThreshold[0]} max={RANGES.gateThreshold[1]} step={1} display={`${amp.gate.threshold} dBFS`}
            onChange={threshold => set('gate', { threshold })} />
          <p className="hint">{t('amp.gateHint')}</p>
        </details>

        <details className="fx-card" data-testid={id('card-comp')}>
          <summary>{t('amp.fx.comp')} <small>({state(amp.comp.on)})</small></summary>
          <div className="fx-grid">
            <Slider id={id('comp-sustain')} label={t('amp.knob.sustain')} value={amp.comp.sustain} min={0} max={10} step={0.5} display={String(amp.comp.sustain)} onChange={sustain => set('comp', { sustain })} />
            <Slider id={id('comp-level')} label={t('amp.knob.compLevel')} value={amp.comp.level} min={RANGES.compLevel[0]} max={RANGES.compLevel[1]} step={1} display={db(amp.comp.level)} onChange={level => set('comp', { level })} />
          </div>
        </details>

        <details className="fx-card" data-testid={id('card-pedal')}>
          <summary>{t('amp.fx.pedal')} <small>({state(amp.pedal.on)})</small></summary>
          <div className="btn-row" role="group" aria-label={t('amp.knob.pedalType')}>
            {(['overdrive', 'distortion'] as const).map(type => (
              <button key={type} type="button" className="btn" aria-pressed={amp.pedal.type === type} data-testid={id(`pedal-${type}`)} onClick={() => set('pedal', { type })}>
                {t(`amp.knob.${type}`)}
              </button>
            ))}
          </div>
          <div className="fx-grid">
            <Slider id={id('pedal-gain')} label={t('amp.knob.pedalGain')} value={amp.pedal.gain} min={0} max={10} step={0.5} display={String(amp.pedal.gain)} onChange={gain => set('pedal', { gain })} />
            <Slider id={id('pedal-tone')} label={t('amp.knob.pedalTone')} value={amp.pedal.tone} min={0} max={10} step={0.5} display={String(amp.pedal.tone)} onChange={tone => set('pedal', { tone })} />
            <Slider id={id('pedal-level')} label={t('amp.knob.pedalLevel')} value={amp.pedal.level} min={RANGES.pedalLevel[0]} max={RANGES.pedalLevel[1]} step={1} display={db(amp.pedal.level)} onChange={level => set('pedal', { level })} />
          </div>
        </details>

        <details className="fx-card" data-testid={id('card-delay')}>
          <summary>{t('amp.fx.delay')} <small>({state(amp.delay.on)})</small></summary>
          <div className="fx-grid">
            <Slider id={id('delay-time')} label={t('amp.knob.time')} value={amp.delay.time} min={RANGES.delayTime[0]} max={RANGES.delayTime[1]} step={10} display={`${amp.delay.time} ms`} onChange={time => set('delay', { time })} />
            <Slider id={id('delay-feedback')} label={t('amp.knob.feedback')} value={amp.delay.feedback} min={0} max={RANGES.delayFeedback[1]} step={0.05} display={pct(amp.delay.feedback)} onChange={feedback => set('delay', { feedback })} />
            <Slider id={id('delay-mix')} label={t('amp.knob.mix')} value={amp.delay.mix} min={0} max={1} step={0.05} display={pct(amp.delay.mix)} onChange={mix => set('delay', { mix })} />
          </div>
        </details>

        <details className="fx-card" data-testid={id('card-reverb')}>
          <summary>{t('amp.fx.reverb')} <small>({state(amp.reverb.on)})</small></summary>
          <div className="fx-grid">
            <Slider id={id('reverb-decay')} label={t('amp.knob.decay')} value={amp.reverb.decay} min={RANGES.reverbDecay[0]} max={RANGES.reverbDecay[1]} step={0.1} display={`${amp.reverb.decay.toFixed(1)} s`} onChange={decay => set('reverb', { decay })} />
            <Slider id={id('reverb-mix')} label={t('amp.knob.mix')} value={amp.reverb.mix} min={0} max={1} step={0.05} display={pct(amp.reverb.mix)} onChange={mix => set('reverb', { mix })} />
          </div>
        </details>
      </fieldset>
  );
}