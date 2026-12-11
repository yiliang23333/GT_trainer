import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AmpSettings } from '../audio/amp';
import { addCustomPreset, AMP_PRESETS, applyPreset, findPreset, isCustomId, isModified, MAX_CUSTOM_PRESETS } from '../audio/ampPresets';
import { updateAudioSettings } from '../storage/audioSettings';
import { useAudioSettings } from './useMicrophone';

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

/**
 * Amp on/off, tone presets and fine tuning. Choosing a preset applies its tone; any later tweak is shown as
 * "modified" with a one-tap restore. User presets are stored on this device only.
 */
export function AmpControls({ amp, onChange, idPrefix = 'amp' }: {
  amp: AmpSettings;
  onChange: (amp: AmpSettings, preset?: string | null) => void;
  idPrefix?: string;
}) {
  const { t } = useTranslation();
  const settings = useAudioSettings();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const preset = findPreset(settings.ampPreset, settings.customPresets);
  const modified = isModified(amp, preset);
  const label = (id: string) => isCustomId(id) ? settings.customPresets.find(item => item.id === id)?.name ?? id : t(`amp.preset.${id}`);
  const choose = (id: string) => {
    const next = findPreset(id, settings.customPresets);
    if (next) onChange(applyPreset(amp, next), id);
  };
  const save = () => {
    const list = addCustomPreset(settings.customPresets, name, amp, Date.now());
    if (!list) return;
    const added = list[list.length - 1];
    updateAudioSettings(value => ({ ...value, customPresets: list, ampPreset: added?.id ?? value.ampPreset }));
    setNaming(false);
    setName('');
  };
  const remove = () => {
    if (!preset || !isCustomId(preset.id)) return;
    updateAudioSettings(value => ({ ...value, customPresets: value.customPresets.filter(item => item.id !== preset.id), ampPreset: null }));
  };
  return (
    <div className="amp-controls" data-testid={`${idPrefix}-controls`}>
      <div className="btn-row">
        <button type="button" className="btn" aria-pressed={amp.enabled} data-testid={`${idPrefix}-toggle`} onClick={() => onChange({ ...amp, enabled: !amp.enabled })}>
          {t('studio.amp.enabled')}
        </button>
        <span className="status-line" data-testid={`${idPrefix}-state`}>{t(amp.enabled ? 'studio.amp.on' : 'studio.amp.bypassed')}</span>
      </div>
      <div className="controls">
        <label>{t('amp.presetLabel')}
          <select data-testid={`${idPrefix}-preset`} value={preset?.id ?? ''} onChange={event => choose(event.target.value)}>
            {!preset && <option value="">{t('amp.noPreset')}</option>}
            {AMP_PRESETS.map(item => <option key={item.id} value={item.id}>{label(item.id)}</option>)}
            {settings.customPresets.length > 0 && <optgroup label={t('amp.mine')}>
              {settings.customPresets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </optgroup>}
          </select>
        </label>
      </div>
      {modified && preset && <p className="status-line" data-testid={`${idPrefix}-modified`}>
        {t('amp.modified', { name: label(preset.id) })}
        <button type="button" className="btn" data-testid={`${idPrefix}-restore`} onClick={() => onChange(applyPreset(amp, preset), preset.id)}>{t('amp.restore')}</button>
      </p>}
      <fieldset className="knobs" disabled={!amp.enabled}>
        <legend className="visually-hidden">{t('studio.amp.title')}</legend>
        <Slider id={`${idPrefix}-drive`} label={t('studio.amp.drive')} value={amp.drive} min={0} max={10} step={0.5} display={String(amp.drive)} onChange={drive => onChange({ ...amp, drive })} />
        <Slider id={`${idPrefix}-tone`} label={t('studio.amp.tone')} value={amp.tone} min={0} max={10} step={0.5} display={String(amp.tone)} onChange={tone => onChange({ ...amp, tone })} />
        <Slider id={`${idPrefix}-level`} label={t('studio.amp.level')} value={amp.level} min={-24} max={6} step={1} display={`${amp.level} dB`} onChange={level => onChange({ ...amp, level })} />
      </fieldset>
      <div className="btn-row">
        {naming
          ? <>
            <label className="inline">{t('amp.nameLabel')}
              <input type="text" maxLength={40} value={name} data-testid={`${idPrefix}-name`} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') save(); }} />
            </label>
            <button type="button" className="btn primary" disabled={!name.trim()} onClick={save}>{t('amp.save')}</button>
            <button type="button" className="btn" onClick={() => setNaming(false)}>{t('library.cancel')}</button>
          </>
          : <button type="button" className="btn" disabled={settings.customPresets.length >= MAX_CUSTOM_PRESETS} data-testid={`${idPrefix}-save`} onClick={() => setNaming(true)}>{t('amp.saveAs')}</button>}
        {preset && isCustomId(preset.id) && !naming && <button type="button" className="btn" onClick={remove}>{t('amp.remove')}</button>}
      </div>
    </div>
  );
}
