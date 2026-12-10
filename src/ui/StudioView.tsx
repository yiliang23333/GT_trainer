import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatSeconds, DB_FLOOR } from '../audio/studioDsp';
import type { ChannelMode } from '../audio/studio';
import { useStudio, type InputStatus, type Level, type SaveStatus } from './useStudio';
import { RecordingLibrary } from './RecordingLibrary';
import { DeviceCheck } from './DeviceCheck';
import { Icon } from './Icon';
import './studio.css';

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

function Slider({ id, label, value, min, max, step, display, onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void;
}) {
  return (
    <label className="slider" htmlFor={id}>
      <span>{label} <output htmlFor={id}>{display}</output></span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))} />
    </label>
  );
}

function Meter({ level, label }: { level: Level; label: string }) {
  const { t } = useTranslation();
  const percent = Math.round((Math.max(DB_FLOOR, level.peakDb) - DB_FLOOR) / -DB_FLOOR * 100);
  return (
    <div className="meter-block">
      <div className="meter" role="meter" aria-label={label} aria-valuemin={DB_FLOOR} aria-valuemax={0} aria-valuenow={Math.round(level.peakDb)} aria-valuetext={t('studio.levelText', { peak: Math.round(level.peakDb) })}>
        <span className="meter-fill" style={{ width: `${percent}%` }} />
        <span className="meter-mark" style={{ left: `${(1 - 12 / -DB_FLOOR) * 100}%` }} aria-hidden="true" />
      </div>
      <p className="meter-text" data-testid="studio-level" data-peak={Math.round(level.peakDb)}>
        {t('studio.levelText', { peak: Math.round(level.peakDb) })}
        {level.clip && <strong className="clip" role="status"> <Icon name="alert" />{t('studio.clip')}</strong>}
      </p>
    </div>
  );
}

function SaveLine({ status, testId, onRetry }: { status: SaveStatus; testId: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <p className={`save-line ${status.state}`} data-testid={testId} data-state={status.state} role="status">
      {status.state === 'saved' && <Icon name="check" />}
      {status.state === 'error' && <Icon name="alert" />}
      {t(`library.save.${status.state}`, { problem: status.problem ? t(`storage.problem.${status.problem}`) : '' })}
      {(status.state === 'error' || status.state === 'unsaved') && <button type="button" className="btn" onClick={onRetry} data-testid={`${testId}-retry`}>{t(status.state === 'error' ? 'library.retry' : 'library.saveNow')}</button>}
    </p>
  );
}

type Pending = 'newTake' | 'discard' | 'clearLoop' | null;

const ERROR_STATUSES: InputStatus[] = ['unsupported', 'denied', 'no-device', 'busy', 'error', 'insecure', 'no-worklet'];

export function StudioView() {
  const { t } = useTranslation();
  const studio = useStudio();
  const inputOn = studio.input === 'on';
  const unsupported = studio.input === 'unsupported' || studio.input === 'insecure' || studio.input === 'no-worklet';
  const busyLoop = studio.loop.state === 'recording' || studio.loop.state === 'overdub';
  const busy = studio.recording !== 'idle' || busyLoop;
  const pct = (value: number) => `${Math.round(value * 100)}%`;
  const [pending, setPending] = useState<Pending>(null);
  // Unsaved audio is never replaced or dropped without an explicit second tap.
  const guarded = (kind: Exclude<Pending, null>, unsaved: boolean, action: () => void) => () => {
    if (unsaved) setPending(kind);
    else action();
  };
  const confirmRow = (kind: Exclude<Pending, null>, action: () => void) => pending === kind && (
    <div className="btn-row confirm" role="group" aria-label={t(`library.confirm.${kind}`)} data-testid="studio-confirm">
      <span className="warning-text">{t(`library.confirm.${kind}`)}</span>
      <button type="button" className="btn danger" onClick={() => { setPending(null); action(); }}>{t('library.confirm.yes')}</button>
      <button type="button" className="btn" onClick={() => setPending(null)}>{t('library.cancel')}</button>
    </div>
  );

  return (
    <div className="module studio">
      <p className="eyebrow">{t('studio.eyebrow')}</p>
      <h1>{t('studio.title')}</h1>
      <p className="hint">{t('studio.intro')}</p>
      <p className="callout privacy"><Icon name="lock" />{t('studio.privacy')}</p>

      <div className="studio-grid">
      <section className="panel" data-state={inputOn ? 'on' : 'idle'} aria-labelledby="studio-input">
        <h2 id="studio-input">{t('studio.input.title')}</h2>
        <p className="status-line" data-testid="studio-input-status" role="status">{t(`studio.input.status.${studio.input}`)}</p>
        {!unsupported && <div className="btn-row">
          {inputOn || studio.input === 'starting'
            ? <button type="button" className="btn" onClick={studio.closeInput} disabled={studio.input === 'starting'}>{t('studio.input.close')}</button>
            : <button type="button" className="btn primary" onClick={() => studio.openInput(studio.info?.deviceId || undefined)}>{t(ERROR_STATUSES.includes(studio.input) || studio.input === 'ended' || studio.input === 'paused' ? 'studio.input.retry' : 'studio.input.open')}</button>}
        </div>}
        {inputOn && <>
          <div className="controls">
            {studio.devices.length > 0 && <label>{t('studio.input.device')}
              <select value={studio.info?.deviceId ?? ''} disabled={busy} onChange={event => studio.openInput(event.target.value)}>
                {studio.devices.map(device => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}
              </select>
            </label>}
            <label>{t('studio.input.channel')}
              <select value={studio.channel} onChange={event => studio.setChannel(event.target.value as ChannelMode)}>
                <option value="mix">{t('studio.input.channelMix')}</option>
                <option value="1">{t('studio.input.channelN', { n: 1 })}</option>
                <option value="2" disabled={(studio.info?.channels ?? 1) < 2}>{t('studio.input.channelN', { n: 2 })}</option>
              </select>
            </label>
          </div>
          <p className="hint">{t('studio.input.channels', { count: studio.info?.channels ?? 1 })}</p>
          <Slider id="studio-trim" label={t('studio.input.trim')} value={studio.trim} min={-12} max={24} step={1} display={`${studio.trim > 0 ? '+' : ''}${studio.trim} dB`} onChange={studio.setTrim} />
          <Meter level={studio.level} label={t('studio.input.meter')} />
          {studio.latency !== null && <p className="hint">{t('studio.latency', { ms: studio.latency })}</p>}
          {studio.info && <DeviceCheck info={studio.info} sides={studio.sides} channel={studio.channel} latency={studio.latencyParts} setChannel={studio.setChannel} />}
        </>}
      </section>

      <section className="panel" data-state={studio.amp.enabled ? 'on' : 'idle'} aria-labelledby="studio-amp">
        <h2 id="studio-amp">{t('studio.amp.title')}</h2>
        <div className="btn-row">
          <button type="button" className="btn" aria-pressed={studio.amp.enabled} data-testid="amp-toggle" onClick={() => studio.setAmp({ ...studio.amp, enabled: !studio.amp.enabled })}>
            {t('studio.amp.enabled')}
          </button>
          <span className="status-line" data-testid="amp-state">{t(studio.amp.enabled ? 'studio.amp.on' : 'studio.amp.bypassed')}</span>
        </div>
        <fieldset className="knobs" disabled={!studio.amp.enabled}>
          <legend className="visually-hidden">{t('studio.amp.title')}</legend>
          <Slider id="amp-drive" label={t('studio.amp.drive')} value={studio.amp.drive} min={0} max={10} step={0.5} display={String(studio.amp.drive)} onChange={drive => studio.setAmp({ ...studio.amp, drive })} />
          <Slider id="amp-tone" label={t('studio.amp.tone')} value={studio.amp.tone} min={0} max={10} step={0.5} display={String(studio.amp.tone)} onChange={tone => studio.setAmp({ ...studio.amp, tone })} />
          <Slider id="amp-level" label={t('studio.amp.level')} value={studio.amp.level} min={-24} max={6} step={1} display={`${studio.amp.level} dB`} onChange={level => studio.setAmp({ ...studio.amp, level })} />
        </fieldset>
        <p className="hint">{t('studio.amp.hint')}</p>
      </section>

      <section className="panel" data-state={studio.monitor ? 'on' : 'idle'} aria-labelledby="studio-monitor">
        <h2 id="studio-monitor">{t('studio.monitor.title')}</h2>
        <p className="warning" role="note"><Icon name="headphones" />{t('studio.monitor.warning')}</p>
        <div className="btn-row">
          <button type="button" className="btn" aria-pressed={studio.monitor} data-testid="monitor-toggle" disabled={!inputOn} onClick={() => studio.setMonitor(!studio.monitor)}>
            {t(studio.monitor ? 'studio.monitor.on' : 'studio.monitor.off')}
          </button>
        </div>
        <Slider id="monitor-volume" label={t('studio.monitor.volume')} value={studio.monitorVolume} min={0} max={1} step={0.05} display={pct(studio.monitorVolume)} onChange={studio.setMonitorVolume} />
      </section>

      </div>

      <div className="studio-grid transport">
      <section className="panel" data-state={studio.recording !== 'idle' ? 'live' : studio.takePlaying ? 'playing' : 'idle'} aria-labelledby="studio-recorder">
        <h2 id="studio-recorder">{t('studio.recorder.title')}</h2>
        {!inputOn && <p className="hint">{t('studio.needInput')}</p>}
        <div className="btn-row">
          {studio.recording === 'idle'
            ? <button type="button" className="btn primary" disabled={!inputOn || pending === 'newTake'} onClick={guarded('newTake', studio.unsavedTake, studio.startTake)}>● {t('studio.recorder.record')}</button>
            : <button type="button" className="btn primary" disabled={studio.recording === 'finishing'} onClick={studio.stopTake}>■ {t('studio.recorder.stop')}</button>}
          {studio.recording !== 'idle' && <span className="status-line rec" data-testid="rec-elapsed" role="status">● {t('studio.recorder.recording', { time: formatSeconds(studio.elapsed) })}</span>}
        </div>
        {confirmRow('newTake', studio.startTake)}
        {studio.take && <div className="card" data-testid="take" data-seconds={studio.take.seconds.toFixed(2)} data-peak={Math.round(studio.take.peakDb)} data-rms={studio.take.rmsDb.toFixed(1)}>
          <h3>{t('studio.recorder.take')}</h3>
          <p>{t('studio.recorder.takeInfo', { time: formatSeconds(studio.take.seconds), peak: Math.round(studio.take.peakDb), rms: Math.round(studio.take.rmsDb), rate: studio.take.sampleRate })}</p>
          <div className="btn-row">
            {studio.takePlaying
              ? <button type="button" className="btn" onClick={studio.stopTakePlayback}>■ {t('studio.recorder.stopPlay')}</button>
              : <button type="button" className="btn" onClick={studio.playTake}>▶ {t('studio.recorder.play')}</button>}
            <a className="btn" data-testid="take-export" href={studio.take.url} download={`gt-take-${stamp()}.wav`}>⬇ {t('studio.recorder.export')}</a>
            <button type="button" className="btn" disabled={studio.recording !== 'idle'} onClick={guarded('discard', studio.unsavedTake, studio.discardTake)}>{t('studio.recorder.discard')}</button>
          </div>
          {confirmRow('discard', studio.discardTake)}
          <SaveLine status={studio.takeSave} testId="take-save" onRetry={studio.saveTake} />
          {studio.takePlaying && <p className="status-line" role="status" data-testid="take-playing">▶ {t('studio.recorder.playing')}</p>}
          <Slider id="take-volume" label={t('studio.recorder.volume')} value={studio.takeVolume} min={0} max={1} step={0.05} display={pct(studio.takeVolume)} onChange={studio.setTakeVolume} />
        </div>}
      </section>

      <section className="panel" data-state={busyLoop ? 'live' : studio.loop.state === 'playing' ? 'playing' : 'idle'} aria-labelledby="studio-looper">
        <h2 id="studio-looper">{t('studio.looper.title')}</h2>
        <p className="hint">{t('studio.looper.hint')}</p>
        <p className="status-line badge" data-testid="loop-state" data-state={studio.loop.state} data-layers={studio.loop.layers} data-seconds={studio.loop.seconds.toFixed(2)} role="status">
          {t(`studio.looper.state.${studio.loop.state}`)}
          {studio.loop.layers > 0 && ` · ${t('studio.looper.info', { time: formatSeconds(studio.loop.seconds), count: studio.loop.layers })}`}
        </p>
        <div className="btn-row">
          {studio.loop.state === 'empty' && <button type="button" className="btn primary" disabled={!inputOn} onClick={studio.recordLoop}>● {t('studio.looper.record')}</button>}
          {studio.loop.state === 'recording' && <button type="button" className="btn primary" onClick={studio.closeLoop}>⟲ {t('studio.looper.close')}</button>}
          {studio.loop.state === 'playing' && <button type="button" className="btn primary" disabled={!inputOn} onClick={studio.startOverdub}>＋ {t('studio.looper.overdub')}</button>}
          {studio.loop.state === 'overdub' && <button type="button" className="btn primary" onClick={studio.stopOverdub}>✓ {t('studio.looper.endOverdub')}</button>}
          {(studio.loop.state === 'playing' || studio.loop.state === 'overdub') && <button type="button" className="btn" onClick={studio.stopLoop}>■ {t('studio.looper.stop')}</button>}
          {studio.loop.state === 'stopped' && <button type="button" className="btn" onClick={studio.playLoop}>▶ {t('studio.looper.play')}</button>}
          {studio.loop.layers > 1 && <button type="button" className="btn" disabled={busyLoop} onClick={studio.undoLayer}>↶ {t('studio.looper.undo')}</button>}
          {studio.loop.layers > 0 && <button type="button" className="btn" disabled={busyLoop} onClick={guarded('clearLoop', studio.unsavedLoop, studio.clearLoop)}>{t('studio.looper.clear')}</button>}
          {studio.loop.url && <a className="btn" data-testid="loop-export" href={studio.loop.url} download={`gt-loop-${stamp()}.wav`}>⬇ {t('studio.looper.export')}</a>}
        </div>
        {confirmRow('clearLoop', studio.clearLoop)}
        {studio.loop.layers > 0 && !busyLoop && <SaveLine status={studio.loopSave} testId="loop-save" onRetry={studio.saveLoop} />}
        <Slider id="loop-volume" label={t('studio.looper.volume')} value={studio.loopVolume} min={0} max={1} step={0.05} display={pct(studio.loopVolume)} onChange={studio.setLoopVolume} />
      </section>
      </div>

      <RecordingLibrary player={studio} />

      {studio.notice && <p className="notice" role="alert" data-testid="studio-notice">{t(`studio.notice.${studio.notice}`)}</p>}
      <p className="callout">{t('studio.limits')}</p>
    </div>
  );
}
