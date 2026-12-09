import { useTranslation } from 'react-i18next';
import type { useMicrophone } from './useMicrophone';

type Mic = ReturnType<typeof useMicrophone>;
const ALERTS = new Set(['denied', 'unsupported', 'no-device', 'busy', 'error', 'ended']);

export function MicPanel({ mic }: { mic: Mic }) {
  const { t } = useTranslation();
  const running = mic.status === 'running';
  return (
    <div className="mic-panel">
      <div className="mic-row">
        <label className="level">{t('mic.level')}
          <meter min={0} max={1} low={0.25} high={0.9} optimum={0.6} value={mic.level} data-testid="level" />
        </label>
        {running
          ? <button className="secondary" onClick={mic.stop}>{t('mic.stop')}</button>
          : <button className="primary" disabled={mic.status === 'starting'} onClick={mic.start}>
              {t(mic.status === 'off' || mic.status === 'starting' ? 'mic.start' : 'mic.resume')}
            </button>}
      </div>
      <p data-testid="mic-status" role={ALERTS.has(mic.status) ? 'alert' : undefined} className={ALERTS.has(mic.status) ? 'mic-alert' : 'hint'}>
        {t(`mic.status.${mic.status}`)}
      </p>
    </div>
  );
}
