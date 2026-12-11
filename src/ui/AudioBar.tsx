import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { likelyBuiltIn } from '../audio/microphone';
import type { ChannelMode } from '../audio/amp';
import { audioSettingsFailed, updateAudioSettings } from '../storage/audioSettings';
import { AmpControls, Slider } from './AmpControls';
import { Icon } from './Icon';
import { useAudioSettings, type Mic } from './useMicrophone';
import './audio.css';

const ALERTS = new Set(['denied', 'unsupported', 'no-device', 'busy', 'error', 'ended']);

/**
 * Always-visible audio strip: master output volume (all app sounds, never the input level) and the shared
 * practice input. The input is opened only by a tap, stays on across practice modules and shows its state
 * with a one-tap off. Studio and Jam recording use their own input with the same remembered settings.
 */
export function AudioBar({ mic, ownInput, showErrors }: { mic: Mic; ownInput: boolean; showErrors: boolean }) {
  const { t } = useTranslation();
  const settings = useAudioSettings();
  const [confirmMonitor, setConfirmMonitor] = useState(false);
  const running = mic.status === 'running';
  const active = running || mic.status === 'starting';
  const builtIn = likelyBuiltIn(mic.info?.label ?? '');
  const { volume, muted } = settings.master;
  const setMaster = (patch: Partial<typeof settings.master>) => updateAudioSettings(value => ({ ...value, master: { ...value.master, ...patch } }));
  const setInput = (patch: Partial<typeof settings.input>) => updateAudioSettings(value => ({ ...value, input: { ...value.input, ...patch } }));
  const toggleMonitor = () => {
    if (mic.monitor) { mic.setMonitor(false); return; }
    // Built-in mic + speakers feeds back: ask for headphones before the first monitor tap.
    if (builtIn && !confirmMonitor) { setConfirmMonitor(true); return; }
    setConfirmMonitor(false);
    mic.setMonitor(true);
  };
  const deviceValue = mic.info?.deviceId && mic.devices.some(item => item.deviceId === mic.info?.deviceId) ? mic.info.deviceId : settings.input.deviceId;

  return (
    <section className="audio-bar" aria-label={t('audioBar.barLabel')} data-testid="audio-bar">
      <div className="audio-row">
        <div className="audio-master">
          <button type="button" className="icon-btn" aria-pressed={muted} data-testid="master-mute" onClick={() => setMaster({ muted: !muted })}
            aria-label={t(muted ? 'audioBar.unmute' : 'audioBar.mute')} title={t(muted ? 'audioBar.unmute' : 'audioBar.mute')}>
            <Icon name={muted ? 'volumeOff' : 'volume'} />
          </button>
          <label className="master-slider">
            <span className="visually-hidden">{t('audioBar.master')}</span>
            <input type="range" min={0} max={1} step={0.05} value={volume} data-testid="master-volume" aria-valuetext={muted ? t('audioBar.muted') : `${Math.round(volume * 100)}%`}
              onChange={event => setMaster({ volume: Number(event.target.value), muted: false })} />
          </label>
          <span className="master-value" data-testid="master-value" aria-hidden="true">{muted ? t('audioBar.muted') : `${Math.round(volume * 100)}%`}</span>
        </div>
        <div className={`audio-input ${running ? 'on' : ''}`} data-testid="audio-input" data-state={mic.status}>
          {ownInput
            ? <span className="hint">{t('audioBar.ownInput')}</span>
            : active
              ? <>
                <span className="input-dot" aria-hidden="true" />
                <span className="input-label" data-testid="audio-input-label">{running ? (mic.info?.label || t('audioBar.defaultInput')) : t('mic.status.starting')}</span>
                {running && <meter className="input-meter" min={0} max={1} low={0.25} high={0.9} optimum={0.6} value={mic.level} aria-label={t('mic.level')} />}
                {mic.clipping && <strong className="clip" role="status" data-testid="audio-clip"><Icon name="alert" />{t('audioBar.clip')}</strong>}
                <button type="button" className="btn" data-testid="audio-input-off" onClick={mic.stop}>{t('audioBar.inputOff')}</button>
              </>
              : <button type="button" className="btn primary" data-testid="audio-input-on" onClick={mic.start}><Icon name="mic" />{t('audioBar.inputOn')}</button>}
        </div>
      </div>
      {!ownInput && showErrors && ALERTS.has(mic.status) && <p className="mic-alert" role="alert" data-testid="audio-input-error">{t(`mic.status.${mic.status}`)}</p>}
      {running && mic.info?.fellBack && <p className="notice" role="status" data-testid="audio-fallback">{t('audioBar.fallback', { label: settings.input.label || t('audioBar.savedDevice') })}</p>}
      {audioSettingsFailed() && <p className="hint" role="status">{t('audioBar.saveFailed')}</p>}
      {!ownInput && <details className="audio-more" data-testid="audio-more">
        <summary>{t('audioBar.more')}</summary>
        <div className="audio-more-body">
          <div className="controls">
            <label>{t('audioBar.device')}
              <select data-testid="audio-device" value={deviceValue} onChange={event => mic.selectDevice(event.target.value)}>
                <option value="">{t('audioBar.defaultInput')}</option>
                {mic.devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `#${index + 1}`}</option>)}
                {settings.input.deviceId && !mic.devices.some(item => item.deviceId === settings.input.deviceId) && <option value={settings.input.deviceId}>{settings.input.label || t('audioBar.savedDevice')}</option>}
              </select>
            </label>
            <label>{t('studio.input.channel')}
              <select data-testid="audio-channel" value={settings.input.channel} onChange={event => setInput({ channel: event.target.value as ChannelMode })}>
                <option value="mix">{t('studio.input.channelMix')}</option>
                <option value="1">{t('studio.input.channelN', { n: 1 })}</option>
                <option value="2" disabled={running && (mic.info?.channels ?? 1) < 2}>{t('studio.input.channelN', { n: 2 })}</option>
              </select>
            </label>
          </div>
          {mic.devices.length <= 1 && <p className="hint">{t('audioBar.deviceHint')}</p>}
          <Slider id="audio-trim" label={t('studio.input.trim')} value={settings.input.trim} min={-12} max={24} step={1} display={`${settings.input.trim > 0 ? '+' : ''}${settings.input.trim} dB`} onChange={trim => setInput({ trim })} />
          <p className="hint">{t('audioBar.dryHint')}</p>
          <h3>{t('audioBar.monitorTitle')}</h3>
          <p className="warning" role="note"><Icon name="headphones" />{t('studio.monitor.warning')}</p>
          <div className="btn-row">
            <button type="button" className="btn" aria-pressed={mic.monitor} data-testid="audio-monitor" disabled={!running} onClick={toggleMonitor}>
              {t(mic.monitor ? 'studio.monitor.on' : 'studio.monitor.off')}
            </button>
            {!running && <span className="hint">{t('audioBar.monitorNeedsInput')}</span>}
          </div>
          {confirmMonitor && <div className="btn-row confirm" role="group" data-testid="audio-monitor-confirm">
            <span className="warning-text">{t('audioBar.builtInWarning')}</span>
            <button type="button" className="btn danger" onClick={toggleMonitor}>{t('audioBar.monitorAnyway')}</button>
            <button type="button" className="btn" onClick={() => setConfirmMonitor(false)}>{t('library.cancel')}</button>
          </div>}
          <Slider id="audio-monitor-volume" label={t('studio.monitor.volume')} value={mic.monitorVolume} min={0} max={1} step={0.05} display={`${Math.round(mic.monitorVolume * 100)}%`} onChange={mic.setMonitorVolume} />
          <h3>{t('audioBar.ampTitle')}</h3>
          <AmpControls idPrefix="global-amp" amp={settings.amp} onChange={(amp, preset) => updateAudioSettings(value => ({ ...value, amp, ampPreset: preset === undefined ? value.ampPreset : preset }))} />
          <p className="hint">{t('audioBar.outputHint')}</p>
        </div>
      </details>}
    </section>
  );
}
