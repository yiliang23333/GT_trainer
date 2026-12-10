import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChannelMode, InputInfo } from '../audio/studio';
import { SideDetector, diagnosticsText, processingProblems, redactLabel, type SideHint } from '../audio/deviceCheck';

interface Props {
  info: InputInfo;
  sides: [number, number] | null;
  channel: ChannelMode;
  latency: () => { baseMs: number; outputMs: number; inputMs: number } | null;
  setChannel: (channel: ChannelMode) => void;
}

/**
 * What the browser reports about the open input (interface name, channels, rates, latency estimate,
 * voice-processing flags) plus a one-sided-signal hint for stereo interfaces. Nothing is measured or sent.
 */
export function DeviceCheck({ info, sides, channel, latency, setChannel }: Props) {
  const { t } = useTranslation();
  const detector = useRef(new SideDetector());
  const [hint, setHint] = useState<SideHint>(null);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const parts = latency();
  const problems = processingProblems(info);
  const unknown = Object.values(info.processing).some(value => value === null);

  useEffect(() => { detector.current.reset(); setHint(null); }, [info.deviceId, channel]);
  useEffect(() => {
    if (sides) setHint(detector.current.update(sides[0], sides[1]));
  }, [sides]);

  const flag = (value: boolean | null) => t(value === null ? 'studio.device.unknown' : value ? 'studio.device.on' : 'studio.device.off');
  const report = useMemo(() => parts && diagnosticsText({
    info, latency: parts, channel, hint, userAgent: navigator.userAgent, secure: window.isSecureContext
  }), [info, parts?.baseMs, parts?.outputMs, parts?.inputMs, channel, hint]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyReport = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };
  const wanted: ChannelMode | null = hint === 'left' ? '1' : hint === 'right' ? '2' : null;

  return (
    <details className="device-check" data-testid="device-check">
      <summary>{t('studio.device.title')}</summary>
      <p className="hint">{t('studio.device.intro')}</p>
      <dl className="device-facts">
        <dt>{t('studio.device.name')}</dt><dd data-testid="device-name">{info.label ? redactLabel(info.label) : t('studio.device.hidden')}</dd>
        <dt>{t('studio.device.channels')}</dt><dd data-testid="device-channels">{info.channels}</dd>
        <dt>{t('studio.device.sampleRate')}</dt>
        <dd>{info.sampleRate} Hz{info.trackSampleRate ? ` · ${t('studio.device.deviceRate', { rate: info.trackSampleRate })}` : ''}</dd>
        {parts && <><dt>{t('studio.device.latency')}</dt><dd data-testid="device-latency">{t('studio.device.latencyValue', { base: parts.baseMs, output: parts.outputMs, input: parts.inputMs })}</dd></>}
        <dt>{t('studio.device.processing')}</dt>
        <dd data-testid="device-processing">
          {(['echoCancellation', 'noiseSuppression', 'autoGainControl'] as const).map(key => `${t(`studio.device.${key}`)}: ${flag(info.processing[key])}`).join(' · ')}
        </dd>
      </dl>
      {problems.length > 0
        ? <p className="warning" role="status" data-testid="device-processing-warn">{t('studio.device.processingWarn', { list: problems.map(key => t(`studio.device.${key}`)).join(', ') })}</p>
        : <p className="hint" data-testid="device-processing-ok">{t(unknown ? 'studio.device.processingUnknown' : 'studio.device.processingOk')}</p>}

      <h3>{t('studio.device.sides')}</h3>
      {sides
        ? <>
          <p className="meter-text" data-testid="device-sides" data-left={Math.round(sides[0])} data-right={Math.round(sides[1])}>
            {t('studio.device.sideLevel', { side: t('studio.device.left'), db: Math.max(-99, Math.round(sides[0])) })}
            {' · '}
            {t('studio.device.sideLevel', { side: t('studio.device.right'), db: Math.max(-99, Math.round(sides[1])) })}
          </p>
          {hint && wanted !== channel
            ? <div className="notice" role="status" data-testid="device-side-hint" data-side={hint}>
              <p>{t(hint === 'left' ? 'studio.device.oneSideLeft' : 'studio.device.oneSideRight')}</p>
              <button type="button" className="btn primary" data-testid="device-use-side" onClick={() => wanted && setChannel(wanted)}>
                {t(hint === 'left' ? 'studio.device.useLeft' : 'studio.device.useRight')}
              </button>
            </div>
            : <p className="hint">{t('studio.device.playToCheck')}</p>}
        </>
        : <p className="hint">{t('studio.device.mono')}</p>}

      <h3>{t('studio.device.tipsTitle')}</h3>
      <ul className="device-tips">
        <li>{t('studio.device.tipMonitor')}</li>
        <li>{t('studio.device.tipOutput')}</li>
        <li>{t('studio.device.tipGain')}</li>
        <li>{t('studio.device.tipIphone')}</li>
      </ul>
      <p className="hint">{t('studio.device.notVerified')}</p>
      {report && <div className="btn-row">
        <button type="button" className="btn" data-testid="device-copy" onClick={copyReport}>{t('studio.device.copy')}</button>
        {copy !== 'idle' && <span role="status" data-testid="device-copy-state">{t(copy === 'copied' ? 'studio.device.copied' : 'studio.device.copyFailed')}</span>}
      </div>}
      {report && copy === 'failed' && <textarea className="device-report" readOnly value={report} rows={9} aria-label={t('studio.device.copy')} data-testid="device-report" />}
    </details>
  );
}
