import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { addCustomPreset, duplicateName, MAX_CUSTOM_PRESETS, type CustomPreset } from '../audio/ampPresets';
import { MAX_IR_BYTES, readIR } from '../audio/cabinetIR';
import type { AmpTone } from '../audio/fx';
import { MAX_TONE_BYTES, readTone, readValhalla, toneFile, type ToneFile } from '../audio/toneFile';
import { updateAudioSettings } from '../storage/audioSettings';

interface Draft extends ToneFile {
  source: 'json' | 'wav' | 'manual' | 'xml';
  mapping?: ReturnType<typeof readValhalla>;
}

export function ToneExchange({ id, current, custom, render }: {
  id: string; current: AmpTone; custom: CustomPreset[];
  render: (amp: AmpTone, set: (next: AmpTone) => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const [source, setSource] = useState('');
  const [url, setUrl] = useState('');
  const [xml, setXml] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const selected = custom.find(item => item.id === source);
  const name = selected?.name ?? 'GT Tone';
  const tone = selected?.amp ?? current;
  const encoded = useMemo(() => JSON.stringify(toneFile(name, tone), null, 2), [name, tone]);
  useEffect(() => {
    const link = URL.createObjectURL(new Blob([encoded], { type: 'application/json' }));
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [encoded]);
  const preview = (next: Draft | null) => {
    setDraft(next);
    setSaved('');
    setError('');
  };
  const parseXml = (text: string) => {
    preview(null);
    try {
      const mapping = readValhalla(text, current);
      preview({ source: 'xml', mapping, name: mapping.name, amp: mapping.amp });
    } catch { setError('xmlError'); }
  };
  const read = async (file: File) => {
    preview(null);
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'json' && ext !== 'wav' && ext !== 'xml') { setError('unsupported'); return; }
    setBusy(true);
    try {
      if (file.size > (ext === 'wav' ? MAX_IR_BYTES : MAX_TONE_BYTES)) throw new RangeError('File size');
      if (ext === 'wav') {
        const ir = readIR(await file.arrayBuffer());
        preview({ name: file.name.slice(0, -4).slice(0, 40), amp: { ...current, ir }, source: 'wav' });
      } else if (ext === 'xml') parseXml(await file.text());
      else preview({ ...readTone(await file.text()), source: 'json' });
    } catch { setError(`${ext}Error`); }
    finally { setBusy(false); }
  };
  const full = custom.length >= MAX_CUSTOM_PRESETS;
  const duplicate = draft && duplicateName(custom, draft.name);
  const save = () => {
    if (!draft || !draft.name.trim() || duplicate || full) return;
    const list = addCustomPreset(custom, draft.name, { ...draft.amp, enabled: true }, Date.now());
    if (!list || !updateAudioSettings(value => value.customPresets === custom ? { ...value, customPresets: list } : value, true)) {
      setError('storage');
      return;
    }
    preview(null);
    setSaved(draft.name.trim());
  };
  return <details className="fx-card tone-exchange" data-testid={id}>
    <summary>{t('amp.exchange.title')}</summary>
    <p className="hint">{t('amp.exchange.scope')}</p>
    <div className="btn-row">
      <label>{t('amp.exchange.export')}
        <select value={selected?.id ?? ''} onChange={event => setSource(event.target.value)} data-testid={`${id}-source`}>
          <option value="">{t('amp.exchange.current')}</option>
          {custom.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <a className="btn" href={url} download={`${name.replace(/[\\/:*?"<>|]/g, '-')}.gt-tone.json`} data-testid={`${id}-download`}>{t('amp.exchange.download')}</a>
    </div>
    <p>{t('amp.exchange.formats')}</p>
    <label>{t('amp.exchange.file')}
      <input type="file" disabled={busy} data-testid={`${id}-file`} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void read(file);
      }} />
    </label>
    <p className="hint">{t('amp.exchange.unsupported')}</p>
    <label>{t('amp.exchange.paste')}
      <textarea rows={2} value={xml} maxLength={16384} disabled={busy} data-testid={`${id}-xml`}
        onChange={event => { setXml(event.target.value); preview(null); }} />
    </label>
    <div className="btn-row">
      <button className="btn" type="button" disabled={busy || !xml.trim()} onClick={() => parseXml(xml)} data-testid={`${id}-parse`}>{t('amp.exchange.parse')}</button>
      <button className="btn" type="button" disabled={busy} onClick={() => preview({ name: '', amp: current, source: 'manual' })}>{t('amp.exchange.manual')}</button>
    </div>
    {draft && <section>
      <h4>{t('amp.exchange.preview')}</h4>
      <p>{t(`amp.exchange.${draft.source === 'manual' ? 'manualHint' : draft.source}`)}</p>
      {draft.mapping && <p>{t('amp.exchange.mapped', { mix: draft.mapping.mix, feedback: draft.mapping.feedback,
        time: draft.amp.delay.time, wet: Math.round(draft.amp.delay.mix * 100), repeats: Math.round(draft.amp.delay.feedback * 100),
        ignored: draft.mapping.ignored.join(', ') || '—' })}</p>}
      {draft.source !== 'json' && <p className="hint">{t('amp.exchange.units')}</p>}
      {render(draft.amp, amp => setDraft({ ...draft, amp }))}
      <label>{t('amp.nameLabel')}
        <input type="text" maxLength={40} data-testid={`${id}-name`} value={draft.name}
          onChange={event => setDraft({ ...draft, name: event.target.value })} />
      </label>
      {duplicate && <p role="alert">{t('amp.exchange.duplicate')}</p>}
      {full && <p role="alert">{t('amp.full', { count: MAX_CUSTOM_PRESETS })}</p>}
      <div className="btn-row">
        <button type="button" className="btn primary" disabled={full || !!duplicate || !draft.name.trim()} data-testid={`${id}-confirm`} onClick={save}>{t('amp.exchange.confirm')}</button>
        <button type="button" className="btn" onClick={() => preview(null)}>{t('library.cancel')}</button>
      </div>
    </section>}
    {saved && <p role="status" data-testid={`${id}-saved`}>{t('amp.exchange.saved', { name: saved })}</p>}
    {error && <p role="alert" data-testid={`${id}-error`}>{t(`amp.exchange.${error}`)}</p>}
  </details>;
}
