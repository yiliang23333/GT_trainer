import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { decodeWav, formatSeconds } from '../audio/studioDsp';
import { deleteRecording, LIBRARY_EVENT, listRecordings, loadRecordingAudio, renameRecording, storageProblem, type RecordingMeta, type StorageProblem } from '../storage/db';
import { Icon } from './Icon';
import { ZipDownload } from './BackupPanel';

interface Player {
  /** Unlocks audio inside the tap; the returned token goes stale once the Studio releases audio. */
  prepare: () => number;
  /** Returns false (and stays silent) for a stale token or an unmounted Studio. */
  playClip: (id: number, samples: Float32Array, sampleRate: number, token: number) => boolean;
  stopClip: () => void;
  clipPlaying: number | null;
}

type Busy = { id: number; action: 'play' | 'export' | 'rename' | 'delete' } | null;
type Failure = { id: number | null; action: 'list' | 'play' | 'export' | 'rename' | 'delete'; problem: StorageProblem } | null;

const fileStamp = (time: number) => new Date(time).toISOString().slice(0, 19).replace(/[:T]/g, '-');

function Waveform({ peaks }: { peaks: readonly number[] }) {
  const width = Math.max(1, peaks.length) * 3;
  return (
    <svg className="wave" viewBox={`0 0 ${width} 24`} preserveAspectRatio="none" aria-hidden="true">
      {peaks.map((peak, index) => {
        const height = Math.max(1, Math.min(1, peak) * 22);
        return <rect key={index} x={index * 3} y={12 - height / 2} width={2} height={height} rx={1} />;
      })}
    </svg>
  );
}

/** Lists the local library; audio is loaded one recording at a time, never the whole library. */
export function RecordingLibrary({ player }: { player: Player }) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<RecordingMeta[] | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [failure, setFailure] = useState<Failure>(null);
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const alive = useRef(true);

  const refresh = useCallback(() => {
    listRecordings().then(list => {
      setItems(list);
      setFailure(current => current?.action === 'list' ? null : current);
    }, (error: unknown) => {
      console.error('Listing recordings failed', error);
      setFailure({ id: null, action: 'list', problem: storageProblem(error) });
    });
    navigator.storage?.estimate?.().then(({ usage: used, quota }) => {
      if (used !== undefined && quota) setUsage({ used, quota });
    }, () => setUsage(null));
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh();
    window.addEventListener(LIBRARY_EVENT, refresh);
    return () => { alive.current = false; window.removeEventListener(LIBRARY_EVENT, refresh); };
  }, [refresh]);

  const fail = (id: number, action: NonNullable<Failure>['action'], error: unknown) => {
    console.error(`Recording ${action} failed`, error);
    setFailure({ id, action, problem: storageProblem(error) });
  };

  const play = (item: RecordingMeta) => {
    if (player.clipPlaying === item.id) return player.stopClip();
    const token = player.prepare();
    setBusy({ id: item.id, action: 'play' });
    setFailure(null);
    loadRecordingAudio(item.id).then(wav => {
      if (!alive.current) return;
      const { samples, sampleRate } = decodeWav(wav);
      player.playClip(item.id, samples, sampleRate, token);
    }).catch((error: unknown) => { if (alive.current) fail(item.id, 'play', error); })
      .finally(() => { if (alive.current) setBusy(null); });
  };

  const exportWav = (item: RecordingMeta) => {
    setBusy({ id: item.id, action: 'export' });
    setFailure(null);
    loadRecordingAudio(item.id).then(wav => {
      const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${item.name.trim().replace(/[\\/:*?"<>|]+/g, '-') || `gt-${item.kind}-${fileStamp(item.createdAt)}`}.wav`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }).catch((error: unknown) => fail(item.id, 'export', error)).finally(() => setBusy(null));
  };

  const rename = (id: number, name: string) => {
    setBusy({ id, action: 'rename' });
    renameRecording(id, name.trim().slice(0, 60)).then(() => { setEditing(null); setFailure(null); }, (error: unknown) => fail(id, 'rename', error)).finally(() => setBusy(null));
  };

  const remove = (id: number) => {
    if (player.clipPlaying === id) player.stopClip();
    setBusy({ id, action: 'delete' });
    deleteRecording(id).then(() => { setConfirming(null); setFailure(null); }, (error: unknown) => fail(id, 'delete', error)).finally(() => setBusy(null));
  };

  const label = (item: RecordingMeta) => item.name.trim() || t(`library.defaultName.${item.kind}`, {
    date: new Date(item.createdAt).toLocaleString(i18n.language, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  });

  return (
    <section className="panel library" aria-labelledby="studio-library" data-testid="library">
      <h2 id="studio-library"><Icon name="library" />{t('library.title')}</h2>
      <p className="hint">{t('library.note')}</p>
      {items && items.length > 0 && <>
        <ZipDownload recordings />
        <p className="hint">{t('backup.wavNote')}</p>
      </>}
      {usage && <p className="hint" data-testid="library-usage">{t('library.usage', { used: (usage.used / 1048576).toFixed(1), quota: Math.round(usage.quota / 1048576) })}</p>}
      {failure?.action === 'list' && <p className="notice" role="alert">{t('library.error.list', { problem: t(`storage.problem.${failure.problem}`) })} <button type="button" className="btn" onClick={refresh}>{t('library.retry')}</button></p>}
      {items === null && failure?.action !== 'list' && <p className="hint" role="status">{t('library.loading')}</p>}
      {items?.length === 0 && <p className="empty" data-testid="library-empty">{t('library.empty')}</p>}
      {items && items.length > 0 && <ul className="library-list">
        {items.map(item => {
          const itemBusy = busy?.id === item.id;
          const playing = player.clipPlaying === item.id;
          return (
            <li key={item.id} className="library-item" data-testid="library-item" data-kind={item.kind} data-seconds={item.seconds.toFixed(2)}>
              <div className="library-head">
                {editing?.id === item.id
                  ? <form className="rename" onSubmit={event => { event.preventDefault(); rename(item.id, editing.name); }}>
                      <label className="visually-hidden" htmlFor={`rename-${item.id}`}>{t('library.nameLabel')}</label>
                      <input id={`rename-${item.id}`} value={editing.name} maxLength={60} autoFocus onChange={event => setEditing({ id: item.id, name: event.target.value })} onKeyDown={event => { if (event.key === 'Escape') setEditing(null); }} />
                      <button type="submit" className="btn primary" disabled={itemBusy}>{t('library.saveName')}</button>
                      <button type="button" className="btn" onClick={() => setEditing(null)}>{t('library.cancel')}</button>
                    </form>
                  : <h3 data-testid="library-name">{label(item)}</h3>}
                <p className="meta">
                  <span className="kind">{t(`library.kind.${item.kind}`)}</span> · {formatSeconds(item.seconds)}{item.name.trim() && <> · {new Date(item.createdAt).toLocaleString(i18n.language, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</>}
                </p>
              </div>
              <Waveform peaks={item.peaks} />
              {confirming === item.id
                ? <div className="btn-row confirm" role="group" aria-label={t('library.confirmDelete')}>
                    <span className="warning-text">{t('library.confirmDelete')}</span>
                    <button type="button" className="btn danger" disabled={itemBusy} onClick={() => remove(item.id)} data-testid="library-confirm-delete">{t('library.delete')}</button>
                    <button type="button" className="btn" onClick={() => setConfirming(null)}>{t('library.cancel')}</button>
                  </div>
                : <div className="btn-row">
                    <button type="button" className="btn" aria-pressed={playing} disabled={itemBusy && busy?.action === 'play'} onClick={() => play(item)} data-testid="library-play">{playing ? `■ ${t('library.stop')}` : `▶ ${t('library.play')}`}</button>
                    <button type="button" className="btn" disabled={itemBusy} onClick={() => exportWav(item)} data-testid="library-export">⬇ {t('backup.single')}</button>
                    <button type="button" className="btn" disabled={itemBusy} onClick={() => setEditing({ id: item.id, name: item.name })}>{t('library.rename')}</button>
                    <button type="button" className="btn" disabled={itemBusy} onClick={() => setConfirming(item.id)} data-testid="library-delete">{t('library.delete')}</button>
                  </div>}
              {playing && <p className="status-line" role="status" data-testid="library-playing">▶ {t('library.playing')}</p>}
              {failure && failure.id === item.id && <p className="notice" role="alert">{t(`library.error.${failure.action}`, { problem: t(`storage.problem.${failure.problem}`) })}</p>}
            </li>
          );
        })}
      </ul>}
    </section>
  );
}
