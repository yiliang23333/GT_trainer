import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackupError, exportBackup, exportRecordings, previewBackup } from '../storage/backup';
import { storageProblem } from '../storage/db';

type Preview = Awaited<ReturnType<typeof previewBackup>>;

function problem(error: unknown) {
  return error instanceof BackupError ? error.reason : storageProblem(error);
}

export function ZipDownload({ recordings = false, disabled = false }: { recordings?: boolean; disabled?: boolean }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const alive = useRef(true);
  const name = `gt-${recordings ? 'recordings' : 'backup'}-${new Date().toISOString().slice(0, 10)}.zip`;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const prepare = async () => {
    setBusy(true);
    setError('');
    setUrl('');
    try {
      const blob = await (recordings ? exportRecordings() : exportBackup());
      if (!alive.current) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      setUrl(link.href);
      document.body.append(link);
      try { link.click(); } finally { link.remove(); }
    } catch (error) { setError(problem(error)); }
    finally { setBusy(false); }
  };
  return <div>
    <button type="button" className="btn" data-testid={recordings ? 'library-zip' : 'backup-export'} disabled={busy || disabled} onClick={prepare}>
      {t(busy ? 'backup.busy' : recordings ? 'backup.wav' : 'backup.export')}
    </button>
    {url && <p role="status"><a download={name} href={url}>{t('backup.again')}</a></p>}
    {error && <p role="alert" className="notice">{t(`backup.errors.${error}`)}</p>}
  </div>;
}

export function BackupPanel() {
  const { t, i18n } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const inspect = async (file: File) => {
    setBusy(true);
    setError('');
    setPreview(null);
    setConfirmed(false);
    try { setPreview(await previewBackup(file)); }
    catch (error) { setError(problem(error)); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    if (!preview || !confirmed || busy) return;
    setBusy(true);
    try {
      await preview.restore();
      window.location.reload();
    } catch (error) {
      setPreview(null);
      setError(problem(error));
      setBusy(false);
    }
  };
  return <section className="today-card" aria-labelledby="backup-title">
    <h2 id="backup-title">{t('backup.title')}</h2>
    <p className="hint">{t('backup.note')}</p>
    <div className="today-links">
      <ZipDownload disabled={busy} />
      <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}>{t('backup.import')}</button>
      <input type="file" accept=".zip,application/zip" hidden ref={file} data-testid="backup-input" onChange={event => {
        const selected = event.target.files?.[0];
        event.target.value = '';
        if (selected) void inspect(selected);
      }} />
    </div>
    {busy && <p role="status">{t('backup.busy')}</p>}
    {error && <p role="alert" className="notice">{t(`backup.errors.${error}`)}</p>}
    {preview && <div className="today-card" data-testid="backup-preview">
      <p><strong>{t('backup.before')}</strong> {t('backup.summary', preview.before)}</p>
      <p><strong>{t('backup.after', { date: new Date(preview.createdAt).toLocaleString(i18n.language) })}</strong> {t('backup.summary', preview.after)}</p>
      <p role="alert">{t('backup.warning')}</p>
      <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} /> {t('backup.confirm')}</label>
      <div className="today-links">
        <button type="button" className="btn" disabled={busy} onClick={() => setPreview(null)}>{t('backup.cancel')}</button>
        <button type="button" className="btn danger" disabled={busy || !confirmed} data-testid="backup-restore" onClick={restore}>{t('backup.restore')}</button>
      </div>
    </div>}
  </section>;
}
