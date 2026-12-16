import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { unzip } from 'fflate';
import { outputNode } from '../audio/output';
import { decodeMono, StemPlayer } from '../audio/stemPlayer';
import {
  barAt, classifyStem, clampSongBpm, currentAndNext, decodedBytes, guitarAndBass, isAudioEntry, memoryVerdict, normalizeLoop,
  PHONE_DECODE_RATE, SONG_METERS, STEM_ROLES, stemGains, stemTitle, tapTempo, type ChartBar, type LoopRange, type StemRole
} from '../audio/stems';
import { formatSeconds } from '../audio/studioDsp';
import { BUILTIN_SONGS, builtinBytes, findBuiltin, isNonCommercial, type BuiltinSong } from '../content/builtinStems';
import { matchStemSource, STEM_SOURCES, type StemSource } from '../content/stemSources';
import { deleteSong, listSongs, loadSongFiles, reportStorageError, saveSong, SONGS_EVENT, storageProblem, updateSong, type SongMeta, type SongSource } from '../storage/db';
import { diatonicNumerals, jamChords } from '../theory/jam';
import { displayNumeral } from '../theory/keys';
import { ROOTS } from '../theory/neck';
import './studio.css';
import './songs.css';

interface ImportedFile { name: string; type: string; data: ArrayBuffer }
type Problem = 'noAudio' | 'decode' | 'tooLarge' | 'zip' | 'quota' | 'unavailable' | 'failed' | 'load';
/** Only plain numbers: the AudioBuffers live in the player alone, so stale React state can't keep a song's PCM alive. */
interface Loaded { id: number; duration: number; bytes: number }

const isPhone = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

function SongExport({ player, gains, from, end, speed, drums }: {
  player: StemPlayer; gains: number[]; from: number; end: number; speed: number; drums: boolean;
}) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [result, setResult] = useState<{ url: string; clipped: boolean } | null>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => {
    job.current?.abort();
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);
  const prepare = async () => {
    const controller = new AbortController();
    job.current = controller;
    setProgress(0);
    setError(false);
    try {
      const mix = await player.exportMix(gains, { from, end, speed, phone: isPhone() }, controller.signal, setProgress);
      if (!controller.signal.aborted) setResult({ url: URL.createObjectURL(mix.blob), clipped: mix.clipped });
    } catch (reason) {
      if (!controller.signal.aborted) { console.error('Stem mix failed', reason); setError(true); }
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };
  const blocked = drums || !gains.some(g => g > 0) || from >= end;
  return <div>
    <p className="hint">{t('songs.exportNote', { from: formatSeconds(from), end: formatSeconds(end), speed: Math.round(speed * 100) })}</p>
    {blocked && <p role="status">{t('songs.exportBlocked')}</p>}
    {error && <p role="alert">{t('songs.exportError')}</p>}
    {result?.clipped && <p role="alert">{t('songs.exportClip')}</p>}
    {result ? <a className="btn primary" data-testid="song-download" href={result.url} download="gt-stems.wav">{t('songs.downloadMix')}</a>
      : <button className="btn" type="button" disabled={blocked || progress !== null} data-testid="song-export" onClick={prepare}>
        {t('songs.exportMix')} {progress !== null && `${progress}%`}
      </button>}
  </div>;
}
const mb = (bytes: number) => (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0);

function unzipAudio(data: Uint8Array): Promise<ImportedFile[]> {
  return new Promise((resolve, reject) => {
    unzip(data, { filter: file => isAudioEntry(file.name) }, (error, files) => {
      if (error) { reject(error); return; }
      resolve(Object.entries(files).map(([name, bytes]) => ({ name, type: '', data: bytes.slice().buffer })));
    });
  });
}

async function readImport(list: readonly File[]): Promise<ImportedFile[]> {
  const out: ImportedFile[] = [];
  for (const file of list) {
    if (/\.zip$/i.test(file.name)) out.push(...await unzipAudio(new Uint8Array(await file.arrayBuffer())));
    else if (isAudioEntry(file.name)) out.push({ name: file.name, type: file.type, data: await file.arrayBuffer() });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function chordLabel(tonic: string, mode: SongMeta['mode'], voicing: SongMeta['voicing'], numeral: ChartBar): string {
  if (!numeral) return '—';
  try { return jamChords(tonic, mode, [numeral], voicing)[0]?.symbol ?? numeral; } catch { return numeral; }
}

const DEFAULT_BPM = 120;
const DEFAULT_TONIC = 'C';

const toSongSource = (source: StemSource): SongSource | null => source.license
  ? { catalogId: source.id, title: source.title, author: source.author, url: source.url, license: source.license.name, licenseUrl: source.license.url }
  : null;

const builtinAuthor = (entry: BuiltinSong) => entry.featuring ? `${entry.author} feat. ${entry.featuring}` : entry.author;

/** Downloads one bundled file from this site, reporting bytes as they arrive. */
async function fetchWithProgress(url: string, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!response.body) { const data = await response.arrayBuffer(); onBytes(data.byteLength); return data; }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    onBytes(value.byteLength);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.byteLength; }
  return out.buffer;
}

/**
 * Practise along with the user's own stems: they import files they have the right to use (a ZIP or
 * several audio files); everything stays in this browser. Guitar and bass stems can be muted in one tap.
 */
export function SongsView() {
  const { t } = useTranslation();
  const [songs, setSongs] = useState<SongMeta[]>([]);
  const [song, setSong] = useState<SongMeta | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState<'reading' | 'decoding' | 'saving' | 'loading' | 'downloading' | null>(null);
  const [download, setDownload] = useState<{ id: string; done: number; total: number } | null>(null);
  const [downloadFailed, setDownloadFailed] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [warning, setWarning] = useState<'large' | null>(null);
  const [singleMix, setSingleMix] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [countingIn, setCountingIn] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [loop, setLoop] = useState<LoopRange | null>(null);
  const [countIn, setCountIn] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [stretchFailed, setStretchFailed] = useState(false);
  const [drums, setDrums] = useState(false);
  const [drumVolume, setDrumVolume] = useState(0.6);
  const [sourceForm, setSourceForm] = useState({ title: '', author: '', url: '', license: '', licenseUrl: '' });
  const contextRef = useRef<AudioContext | null>(null);
  const playerRef = useRef<StemPlayer | null>(null);
  const taps = useRef<number[]>([]);
  const generation = useRef(0);
  const mounted = useRef(true);

  const refresh = useCallback(() => {
    listSongs().then(list => { if (mounted.current) setSongs(list); }).catch(error => reportStorageError('song', error));
    navigator.storage?.estimate?.().then(estimate => {
      if (mounted.current && estimate.usage !== undefined && estimate.quota) setUsage({ usage: estimate.usage, quota: estimate.quota });
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    window.addEventListener(SONGS_EVENT, refresh);
    return () => { mounted.current = false; window.removeEventListener(SONGS_EVENT, refresh); };
  }, [refresh]);

  const ensureContext = useCallback((): AudioContext => {
    if (!contextRef.current || contextRef.current.state === 'closed') {
      const context = new AudioContext();
      contextRef.current = context;
      const player = new StemPlayer(context, outputNode(context));
      player.onEnded = () => { if (mounted.current) { setPlaying(false); setCursor(0); } };
      player.onStretchFailed = at => {
        if (!mounted.current) return;
        setPlaying(false);
        setCursor(at);
        setSpeed(1);
        taps.current = [];
        setStretchFailed(true);
      };
      playerRef.current = player;
    }
    return contextRef.current;
  }, []);

  /** Releases all audio: on leaving the module, going to the background or closing the page. */
  const release = useCallback(() => {
    generation.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    playerRef.current?.dispose();
    playerRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== 'closed') void context.close();
    setPlaying(false);
  }, []);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      const at = playerRef.current?.position();
      playerRef.current?.stop();
      setPlaying(false);
      if (at !== null && at !== undefined) setCursor(Math.max(0, at));
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', release);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', release);
      release();
    };
  }, [release]);

  const persist = useCallback((next: SongMeta) => {
    setSong(next);
    const { id, createdAt: _c, bytes: _b, ...changes } = next;
    updateSong(id, changes).then(() => setSaveFailed(false)).catch(error => { reportStorageError('song', error); if (mounted.current) setSaveFailed(true); });
  }, []);

  /**
   * Lets go of the open song's decoded audio before another one is decoded, so a phone never holds two
   * songs' PCM at once. Nothing stored is deleted.
   */
  const closeCurrent = useCallback(() => {
    playerRef.current?.stop();
    playerRef.current?.setBuffers([]);
    setLoaded(null);
    setSong(null);
    setPlaying(false);
  }, []);

  const decodeAll = useCallback(async (files: readonly ImportedFile[], token: number): Promise<{ buffers: AudioBuffer[]; bytes: number } | null> => {
    const context = ensureContext();
    const phone = isPhone();
    const rate = phone ? PHONE_DECODE_RATE : context.sampleRate;
    const buffers: AudioBuffer[] = [];
    let bytes = 0;
    for (const file of files) {
      const buffer = await decodeMono(file.data, rate, context);
      if (token !== generation.current) return null;
      buffers.push(buffer);
      bytes += decodedBytes(buffer.duration, buffer.sampleRate);
      if (memoryVerdict(bytes, phone) === 'tooLarge') { setProblem('tooLarge'); return null; }
    }
    setWarning(memoryVerdict(bytes, phone) === 'large' ? 'large' : null);
    return { buffers, bytes };
  }, [ensureContext]);

  const open = useCallback((meta: SongMeta, buffers: AudioBuffer[], bytes: number) => {
    ensureContext();
    const player = playerRef.current!;
    player.setBuffers(buffers);
    player.setGains(stemGains(meta.stems));
    player.setDrums(drums, drumVolume);
    setLoaded({ id: meta.id, duration: buffers.reduce((max, buffer) => Math.max(max, buffer.duration), 0), bytes });
    setSong(meta);
    setCursor(0);
    setPosition(0);
    setLoop(null);
    setSpeed(1);
    setStretchFailed(false);
    taps.current = [];
    setSingleMix(meta.stems.length === 1);
  }, [drums, drumVolume, ensureContext]);

  const onImport = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const token = ++generation.current;
    playerRef.current?.stop();
    setPlaying(false);
    setProblem(null);
    setWarning(null);
    setSaveFailed(false);
    try {
      setBusy('reading');
      const files = await readImport(Array.from(list)).catch(error => { throw Object.assign(new Error('zip'), { cause: error, zip: true }); });
      if (token !== generation.current) return;
      if (files.length === 0) { setProblem('noAudio'); return; }
      setBusy('decoding');
      closeCurrent();
      let decoded: { buffers: AudioBuffer[]; bytes: number } | null;
      try { decoded = await decodeAll(files, token); } catch { setProblem('decode'); return; }
      if (!decoded) return;
      const match = matchStemSource(files.map(file => file.name));
      const typed = sourceForm.title.trim() && /^https:\/\//.test(sourceForm.url.trim())
        ? { title: sourceForm.title.trim(), author: sourceForm.author.trim(), url: sourceForm.url.trim(), license: sourceForm.license.trim(), licenseUrl: /^https:\/\//.test(sourceForm.licenseUrl.trim()) ? sourceForm.licenseUrl.trim() : '' }
        : null;
      // A catalog match is only offered for confirmation; nothing is credited until the user says yes.
      const suggestion = !typed && match?.license ? match.id : undefined;
      const folder = files[0]?.name.includes('/') ? files[0].name.split('/').filter(Boolean).slice(-2, -1)[0] : undefined;
      const meta: Omit<SongMeta, 'id'> = {
        name: typed?.title ?? folder ?? stemTitle(files[0]!.name),
        createdAt: Date.now(),
        bytes: files.reduce((sum, file) => sum + file.data.byteLength, 0),
        stems: files.map(file => ({ name: stemTitle(file.name), role: classifyStem(file.name), volume: 0.8, muted: false, solo: false, bytes: file.data.byteLength })),
        bpm: DEFAULT_BPM,
        beatsPerBar: 4,
        offset: 0,
        tonic: DEFAULT_TONIC,
        mode: 'major',
        voicing: 'triad',
        chart: [null, null, null, null],
        repeat: true,
        source: typed,
        ...(suggestion ? { sourceSuggestion: suggestion } : {})
      };
      setBusy('saving');
      let id: number;
      try { id = await saveSong(meta, files); } catch (error) {
        reportStorageError('song', error);
        setProblem(storageProblem(error));
        return;
      }
      if (token !== generation.current || !mounted.current) return;
      open({ ...meta, id }, decoded.buffers, decoded.bytes);
    } catch (error) {
      setProblem((error as { zip?: boolean }).zip ? 'zip' : 'failed');
    } finally {
      if (token === generation.current) setBusy(null);
    }
  };

  const onOpen = async (meta: SongMeta) => {
    const token = ++generation.current;
    closeCurrent();
    setProblem(null);
    setWarning(null);
    setDownloadFailed(null);
    setBusy('loading');
    try {
      const files = await loadSongFiles(meta.id);
      if (token !== generation.current) return;
      const decoded = await decodeAll(files, token);
      if (!decoded || token !== generation.current) return;
      open(meta, decoded.buffers, decoded.bytes);
    } catch {
      if (token === generation.current) setProblem('load');
    } finally {
      if (token === generation.current) setBusy(null);
    }
  };

  /** Opens a bundled song, downloading it from this site the first time. A second tap opens the saved copy. */
  const onBuiltin = async (entry: BuiltinSong) => {
    const stored = songs.find(item => item.builtinId === entry.id);
    if (stored) { await onOpen(stored); return; }
    const token = ++generation.current;
    closeCurrent();
    setProblem(null);
    setWarning(null);
    setDownloadFailed(null);
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    const total = builtinBytes(entry);
    setDownload({ id: entry.id, done: 0, total });
    setBusy('downloading');
    try {
      let again: SongMeta | undefined;
      try { again = (await listSongs()).find(item => item.builtinId === entry.id); } catch (error) {
        reportStorageError('song', error);
        if (token === generation.current) setProblem(storageProblem(error));
        return;
      }
      if (again) { setBusy(null); setDownload(null); await onOpen(again); return; }
      let done = 0;
      const files: ImportedFile[] = [];
      try {
        for (const stem of entry.stems) {
          const data = await fetchWithProgress(`${import.meta.env.BASE_URL}stems/${entry.id}/${stem.file}`, controller.signal, bytes => {
            done += bytes;
            if (token === generation.current) setDownload({ id: entry.id, done, total });
          });
          if (token !== generation.current) return;
          files.push({ name: stem.file, type: 'audio/mpeg', data });
        }
      } catch {
        if (token === generation.current) setDownloadFailed(entry.id);
        return;
      }
      setBusy('decoding');
      let decoded: { buffers: AudioBuffer[]; bytes: number } | null;
      try { decoded = await decodeAll(files, token); } catch { if (token === generation.current) setProblem('decode'); return; }
      if (!decoded || token !== generation.current) return;
      const meta: Omit<SongMeta, 'id'> = {
        name: entry.title,
        createdAt: Date.now(),
        bytes: files.reduce((sum, file) => sum + file.data.byteLength, 0),
        stems: entry.stems.map((stem, index) => ({ name: stem.name, role: stem.role, volume: 0.8, muted: stem.muted, solo: false, bytes: files[index]!.data.byteLength })),
        bpm: entry.bpm,
        beatsPerBar: entry.beatsPerBar,
        offset: entry.estimate.offset,
        tonic: entry.tonic,
        mode: entry.mode,
        voicing: 'triad',
        chart: entry.estimate.chart ? [...entry.estimate.chart] : [null, null, null, null],
        repeat: entry.estimate.repeat,
        source: { catalogId: entry.id, title: entry.title, author: builtinAuthor(entry), url: entry.url, license: entry.license.name, licenseUrl: entry.license.url },
        builtinId: entry.id
      };
      setBusy('saving');
      let id: number;
      try { id = await saveSong(meta, files); } catch (error) {
        reportStorageError('song', error);
        if (token === generation.current) setProblem(storageProblem(error));
        return;
      }
      if (token !== generation.current || !mounted.current) return;
      open({ ...meta, id }, decoded.buffers, decoded.bytes);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (token === generation.current) { setBusy(null); setDownload(null); }
    }
  };

  const onDelete = async (meta: SongMeta) => {
    if (!window.confirm(t('songs.deleteConfirm', { name: meta.name }))) return;
    try {
      await deleteSong(meta.id);
      if (song?.id === meta.id) {
        playerRef.current?.stop();
        playerRef.current?.setBuffers([]);
        setSong(null);
        setLoaded(null);
        setPlaying(false);
      }
    } catch (error) {
      reportStorageError('song', error);
      setProblem(storageProblem(error));
    }
  };

  const playOptions = useCallback((from: number, range: LoopRange | null) => song && ({
    from, speed, phone: isPhone(), loop: range, countInBeats: countIn ? song.beatsPerBar : 0,
    timing: { bpm: song.bpm, beatsPerBar: song.beatsPerBar, offset: song.offset }, chart: song.chart, repeat: song.repeat
  }), [countIn, song, speed]);

  const play = (from = cursor, range = loop) => {
    const context = ensureContext();
    const options = playOptions(from, range);
    if (!options || !loaded) return;
    void context.resume();
    setStretchFailed(false);
    playerRef.current!.play(options);
    setPlaying(playerRef.current!.playing);
  };

  const stop = () => {
    const at = playerRef.current?.position();
    playerRef.current?.stop();
    setPlaying(false);
    if (at !== null && at !== undefined) setCursor(Math.max(0, Math.min(at, playerRef.current?.duration ?? at)));
  };

  // Live position while playing.
  useEffect(() => {
    if (!playing) { setPosition(cursor); setCountingIn(false); return; }
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      const at = player?.position();
      if (at !== null && at !== undefined) setPosition(at);
      setCountingIn(!!player && !!contextRef.current && contextRef.current.currentTime < player.startTime);
    }, 80);
    return () => window.clearInterval(timer);
  }, [playing, cursor]);

  // Mixer, drums and chart changes apply live.
  useEffect(() => { if (song) playerRef.current?.setGains(stemGains(song.stems)); }, [song]);
  useEffect(() => { playerRef.current?.setDrums(drums, drumVolume); }, [drums, drumVolume]);
  useEffect(() => {
    if (song) playerRef.current?.updateChart({ bpm: song.bpm, beatsPerBar: song.beatsPerBar, offset: song.offset }, song.chart, song.repeat);
  }, [song]);

  const changeLoop = (range: LoopRange | null) => {
    setLoop(range);
    if (playing) {
      const at = playerRef.current?.position() ?? cursor;
      play(Math.max(0, at), range);
    }
  };

  const duration = loaded?.duration ?? 0;
  const timing = song ? { bpm: song.bpm, beatsPerBar: song.beatsPerBar, offset: song.offset } : null;
  const place = timing ? barAt(position, timing) : { bar: -1, beat: 0 };
  const chordNow = song ? currentAndNext(song.chart, place.bar, song.repeat) : null;
  const numerals = song ? diatonicNumerals(song.mode, 'triad') : [];
  const roles = song?.stems.map(stem => stem.role) ?? [];
  const guitarBass = guitarAndBass(roles);
  const guitarBassMuted = guitarBass.length > 0 && guitarBass.every(index => song?.stems[index]?.muted);
  const totalBytes = useMemo(() => songs.reduce((sum, item) => sum + item.bytes, 0), [songs]);
  const ownSongs = useMemo(() => songs.filter(item => !item.builtinId), [songs]);
  const builtin = findBuiltin(song?.builtinId);

  const setStem = (index: number, change: Partial<SongMeta['stems'][number]>) => {
    if (!song) return;
    persist({ ...song, stems: song.stems.map((stem, at) => at === index ? { ...stem, ...change } : stem) });
  };
  const setSongField = <K extends keyof SongMeta>(key: K, value: SongMeta[K]) => { if (song) persist({ ...song, [key]: value }); };
  const suggested = song?.sourceSuggestion ? STEM_SOURCES.find(item => item.id === song.sourceSuggestion) : undefined;
  /** The user's answer to "is this the catalog song?": only "yes" writes the credit; either answer is kept. */
  const answerSuggestion = (accept: boolean) => {
    if (!song) return;
    const credit = accept && suggested ? toSongSource(suggested) : null;
    if (!credit || !suggested) { persist({ ...song, sourceSuggestion: undefined }); return; }
    persist({
      ...song,
      sourceSuggestion: undefined,
      source: credit,
      name: suggested.title,
      bpm: song.bpm === DEFAULT_BPM && suggested.bpm ? suggested.bpm : song.bpm,
      tonic: song.tonic === DEFAULT_TONIC && suggested.key ? suggested.key : song.tonic
    });
  };

  return (
    <section className="module songs-view studio" aria-labelledby="songs-title">
      <header className="module-header">
        <p className="eyebrow">{t('songs.eyebrow')}</p>
        <h1 id="songs-title">{t('songs.title')}</h1>
        <p>{t('songs.intro')}</p>
        <p className="notice" data-testid="songs-privacy">{t('songs.privacy')}</p>
      </header>

      <section className="panel builtin-songs" aria-labelledby="builtin-title" data-testid="builtin-songs">
        <h2 id="builtin-title">{t('songs.builtin.title')}</h2>
        <p>{t('songs.builtin.intro')}</p>
        <ul className="song-list builtin-list">
          {BUILTIN_SONGS.map(entry => {
            const stored = songs.find(item => item.builtinId === entry.id);
            const size = mb(builtinBytes(entry));
            const key = entry.modeUnstated ? t('songs.builtin.keyNoMode', { tonic: entry.tonic }) : `${entry.tonic} ${t(`jam.mode.${entry.mode}`)}`;
            const active = download?.id === entry.id ? download : null;
            return (
              <li key={entry.id} data-testid="builtin-song" data-id={entry.id} data-stored={stored ? 'true' : 'false'} aria-current={song?.builtinId === entry.id ? 'true' : undefined}>
                <div className="builtin-info">
                  <b>{entry.title}</b>
                  <small>{builtinAuthor(entry)} · {entry.year}</small>
                  <small data-testid="builtin-meta">{t('songs.builtin.meta', {
                    style: t(`songs.builtin.style.${entry.style}`),
                    key: entry.keyEstimated ? t('songs.builtin.keyEstimated', { key }) : key,
                    bpm: entry.bpm, duration: formatSeconds(entry.duration), size
                  })}</small>
                  <small>{t('songs.builtin.tracks', { list: entry.stems.map(stem => stem.name).join(' · ') })}</small>
                  <small data-testid="builtin-license">
                    <a href={entry.license.url} target="_blank" rel="noopener noreferrer">{entry.license.name}</a>{' · '}
                    <a href={entry.url} target="_blank" rel="noopener noreferrer">{t('songs.builtin.page')}</a>
                    {isNonCommercial(entry) && <> · <b className="nc-badge" data-testid="builtin-nc">{t('songs.builtin.ncShort')}</b></>}
                  </small>
                  {stored && <small className="saved-badge" data-testid="builtin-saved">✓ {t('songs.builtin.saved')}</small>}
                </div>
                <div className="btn-row">
                  <button type="button" className="btn primary" data-testid="builtin-load" disabled={busy !== null} onClick={() => void onBuiltin(entry)}>
                    {stored ? t('songs.builtin.open') : downloadFailed === entry.id ? t('songs.builtin.retry') : t('songs.builtin.load', { size })}
                  </button>
                  {stored && <button type="button" className="btn danger" data-testid="builtin-delete" onClick={() => void onDelete(stored)}>{t('songs.builtin.delete')}</button>}
                </div>
                {active && (
                  <div className="builtin-progress" role="status" data-testid="builtin-progress">
                    <progress max={active.total} value={Math.min(active.done, active.total)} />
                    <span>{t('songs.builtin.downloading', { done: mb(active.done), total: mb(active.total) })}</span>
                  </div>
                )}
                {downloadFailed === entry.id && <p className="warning" role="alert" data-testid="builtin-failed">{t('songs.builtin.failed')}</p>}
              </li>
            );
          })}
        </ul>
        <p className="hint">{t('songs.builtin.modified')}</p>
      </section>

      <section className="panel" aria-labelledby="songs-import-title">
        <h2 id="songs-import-title">{t('songs.import.title')}</h2>
        <p>{t('songs.import.hint')}</p>
        <label className="btn primary file-button">
          {t('songs.import.choose')}
          <input type="file" data-testid="songs-import" multiple accept=".zip,audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.aif,.aiff" className="visually-hidden"
            disabled={busy !== null} onChange={event => { void onImport(event.target.files); event.target.value = ''; }} />
        </label>
        <details className="source-form">
          <summary>{t('songs.import.sourceToggle')}</summary>
          <p className="hint">{t('songs.import.sourceHint')}</p>
          {(['title', 'author', 'url', 'license', 'licenseUrl'] as const).map(field => (
            <label key={field}>{t(`songs.import.field.${field}`)}
              <input type={field.endsWith('rl') ? 'url' : 'text'} value={sourceForm[field]} data-testid={`source-${field}`}
                onChange={event => setSourceForm(form => ({ ...form, [field]: event.target.value }))} />
            </label>
          ))}
        </details>
        {busy && <p role="status" data-testid="songs-busy">{t(`songs.busy.${busy}`)}</p>}
        {problem && <p className="warning" role="alert" data-testid="songs-error">{t(`songs.problem.${problem}`)}</p>}
        {warning && <p className="warning" data-testid="songs-warning">{t('songs.large')}</p>}
        <p className="hint" data-testid="storage-used">
          {t('songs.storage', { songs: mb(totalBytes), count: songs.length })}
          {usage ? ` ${t('songs.storageQuota', { usage: mb(usage.usage), quota: mb(usage.quota) })}` : ''}
        </p>
      </section>

      {ownSongs.length > 0 && (
        <section className="panel" aria-labelledby="songs-list-title">
          <h2 id="songs-list-title">{t('songs.list.title')}</h2>
          <ul className="song-list">
            {ownSongs.map(item => (
              <li key={item.id} data-testid="song-item" aria-current={song?.id === item.id ? 'true' : undefined}>
                <div>
                  <b>{item.name}</b>
                  <small>{t('songs.list.meta', { stems: item.stems.length, size: mb(item.bytes) })}</small>
                </div>
                <div className="btn-row">
                  <button type="button" className="btn" data-testid="song-open" disabled={busy !== null} onClick={() => void onOpen(item)}>{t('songs.list.open')}</button>
                  <button type="button" className="btn danger" data-testid="song-delete" onClick={() => void onDelete(item)}>{t('songs.list.delete')}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {song && loaded && timing && (
        <>
          <section className="panel song-player" aria-labelledby="song-name">
            <h2 id="song-name" data-testid="song-name">{song.name}</h2>
            {song.source
              ? <p className="attribution" data-testid="song-attribution">
                  {t('songs.attribution', { title: song.source.title, author: song.source.author })}{' '}
                  {song.source.license && (song.source.licenseUrl
                    ? <a href={song.source.licenseUrl} target="_blank" rel="noopener noreferrer">{song.source.license}</a>
                    : <span>{song.source.license}</span>)}{' · '}
                  <a href={song.source.url} target="_blank" rel="noopener noreferrer">{t('songs.sourcePage')}</a>
                </p>
              : <p className="hint" data-testid="song-own">{t('songs.ownFile')}</p>}
            {builtin && (
              <div className="notice builtin-notes" data-testid="builtin-notes">
                <p>{t('songs.builtin.modified')}</p>
                {isNonCommercial(builtin) && <p data-testid="song-nc">{t('songs.builtin.nc')}</p>}
                <p>{t(`songs.builtin.note.${builtin.id}`)}</p>
              </div>
            )}
            {!song.source && suggested?.license && (
              <div className="notice" role="group" aria-labelledby="source-suggest-text" data-testid="source-suggest">
                <p id="source-suggest-text">{t('songs.suggest.text', { title: suggested.title, author: suggested.author, license: suggested.license.name })}</p>
                <div className="btn-row">
                  <button type="button" className="btn primary" data-testid="source-suggest-yes" onClick={() => answerSuggestion(true)}>{t('songs.suggest.yes')}</button>
                  <button type="button" className="btn" data-testid="source-suggest-no" onClick={() => answerSuggestion(false)}>{t('songs.suggest.no')}</button>
                </div>
              </div>
            )}
            {singleMix && <p className="notice" data-testid="songs-single-mix">{t('songs.singleMix')}</p>}
            {saveFailed && <p className="warning" role="alert" data-testid="song-save-failed">{t('songs.saveFailed')}</p>}

            <div className="song-now" aria-live="polite">
              <div className="chord-card">
                <small>{t('songs.now')}</small>
                <b data-testid="chord-now">{chordNow?.current ? chordLabel(song.tonic, song.mode, song.voicing, chordNow.current) : '—'}</b>
              </div>
              <div className="chord-card next">
                <small>{t('songs.next')}</small>
                <b data-testid="chord-next">{chordNow?.next ? chordLabel(song.tonic, song.mode, song.voicing, chordNow.next) : '—'}</b>
              </div>
              <p data-testid="song-position">
                {countingIn ? t('songs.countIn') : formatSeconds(Math.max(0, position))}
                {' / '}{formatSeconds(duration)}
                {place.bar >= 0 && <span data-testid="song-bar"> · {t('songs.bar', { bar: place.bar + 1, beat: place.beat + 1 })}</span>}
              </p>
            </div>

            <div className="transport btn-row">
              {playing
                ? <button type="button" className="btn primary" data-testid="song-stop" onClick={stop}>{t('songs.stop')}</button>
                : <button type="button" className="btn primary" data-testid="song-play" onClick={() => play()}>{t('songs.play')}</button>}
              <label className="check"><input type="checkbox" data-testid="count-in" checked={countIn} onChange={event => setCountIn(event.target.checked)} /> {t('songs.countInToggle')}</label>
            </div>
            <label className="seek">{t('songs.seek')}
              <input type="range" min={0} max={Math.max(0.1, duration)} step={0.1} value={Math.min(cursor, duration)} data-testid="song-seek" disabled={playing}
                onChange={event => { setCursor(Number(event.target.value)); }} />
            </label>
            <div className="btn-row loop-row">
              <button type="button" className="btn" data-testid="loop-a" onClick={() => changeLoop(normalizeLoop(Math.max(0, position), loop?.b ?? duration, duration))}>{t('songs.loopA')}</button>
              <button type="button" className="btn" data-testid="loop-b" onClick={() => changeLoop(normalizeLoop(loop?.a ?? 0, Math.max(0, position), duration))}>{t('songs.loopB')}</button>
              <button type="button" className="btn" data-testid="loop-clear" disabled={!loop} onClick={() => changeLoop(null)}>{t('songs.loopClear')}</button>
              <span data-testid="loop-range">{loop ? t('songs.loopRange', { a: formatSeconds(loop.a), b: formatSeconds(loop.b) }) : t('songs.loopOff')}</span>
            </div>
            <label>{t('songs.speed')}
              <select data-testid="song-speed" value={speed} disabled={playing} onChange={event => {
                taps.current = [];
                setSpeed(Number(event.target.value));
                setStretchFailed(false);
              }}>
                {Array.from({ length: 11 }, (_, i) => 100 - i * 5).map(percent => (
                  <option key={percent} value={percent / 100}>{percent}%</option>
                ))}
              </select>
            </label>
            <span data-testid="song-practice-bpm"> {t('songs.practiceBpm', { bpm: Number((song.bpm * speed).toFixed(2)) })}</span>
            <p className="hint">{t('songs.stretchHint')}</p>
            {stretchFailed && <p role="alert" data-testid="song-speed-error">{t('songs.stretchFailed')}</p>}
          </section>

          <section className="panel" aria-labelledby="song-mixer-title">
            <h2 id="song-mixer-title">{t('songs.mixer.title')}</h2>
            <button type="button" className="btn" data-testid="mute-guitar-bass" aria-pressed={guitarBassMuted} disabled={guitarBass.length === 0}
              onClick={() => persist({ ...song, stems: song.stems.map((stem, index) => guitarBass.includes(index) ? { ...stem, muted: !guitarBassMuted } : stem) })}>
              {t(guitarBassMuted ? 'songs.mixer.unmuteGuitarBass' : 'songs.mixer.muteGuitarBass')}
            </button>
            {guitarBass.length === 0 && <p className="hint">{t('songs.mixer.noGuitarBass')}</p>}
            <ul className="stem-list">
              {song.stems.map((stem, index) => (
                <li key={index} data-testid="stem-row" data-role={stem.role} data-muted={stem.muted} data-solo={stem.solo}>
                  <b className="stem-name">{stem.name}</b>
                  <label>{t('songs.mixer.role')}
                    <select value={stem.role} data-testid={`stem-role-${index}`} onChange={event => setStem(index, { role: event.target.value as StemRole })}>
                      {STEM_ROLES.map(role => <option key={role} value={role}>{t(`songs.role.${role}`)}</option>)}
                    </select>
                  </label>
                  <label className="stem-volume">{t('songs.mixer.volume')}
                    <input type="range" min={0} max={1.5} step={0.05} value={stem.volume} data-testid={`stem-volume-${index}`}
                      onChange={event => setStem(index, { volume: Number(event.target.value) })} />
                  </label>
                  <div className="btn-row">
                    <button type="button" className="btn" aria-pressed={stem.muted} data-testid={`stem-mute-${index}`} onClick={() => setStem(index, { muted: !stem.muted })}>
                      {stem.muted ? t('songs.mixer.muted') : t('songs.mixer.mute')}
                    </button>
                    <button type="button" className="btn" aria-pressed={stem.solo} data-testid={`stem-solo-${index}`} onClick={() => setStem(index, { solo: !stem.solo })}>
                      {stem.solo ? t('songs.mixer.soloOn') : t('songs.mixer.solo')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            {!playing && !busy && playerRef.current
              ? <SongExport key={JSON.stringify([song.id, stemGains(song.stems), cursor, loop, speed, drums])}
                  player={playerRef.current} gains={stemGains(song.stems)} from={loop?.a ?? cursor}
                  end={loop?.b ?? duration} speed={speed} drums={drums} />
              : <p className="hint">{t('songs.exportPause')}</p>}
          </section>

          <section className="panel" aria-labelledby="song-timing-title">
            <h2 id="song-timing-title">{t('songs.timing.title')}</h2>
            <div className="controls">
              <label>{t('songs.timing.bpm')}
                <input type="number" min={30} max={260} step={0.1} value={song.bpm} data-testid="song-bpm"
                  onChange={event => { const value = Number(event.target.value); if (value > 0) setSongField('bpm', clampSongBpm(value)); }} />
              </label>
              <button type="button" className="btn" data-testid="song-tap" onClick={() => {
                taps.current = [...taps.current, performance.now() * speed].slice(-12);
                const bpm = tapTempo(taps.current);
                if (bpm) setSongField('bpm', bpm);
              }}>{t('songs.timing.tap')}</button>
              <label>{t('songs.timing.meter')}
                <select value={song.beatsPerBar} data-testid="song-meter" onChange={event => setSongField('beatsPerBar', Number(event.target.value))}>
                  {SONG_METERS.map(value => <option key={value} value={value}>{value}/4</option>)}
                </select>
              </label>
              <label>{t('songs.timing.offset')}
                <input type="number" min={0} step={0.01} value={song.offset} data-testid="song-offset"
                  onChange={event => { const value = Number(event.target.value); if (value >= 0) setSongField('offset', value); }} />
              </label>
              <button type="button" className="btn" data-testid="offset-here" onClick={() => setSongField('offset', Math.round(Math.max(0, position) * 100) / 100)}>{t('songs.timing.offsetHere')}</button>
            </div>
            <p className="hint">{t('songs.timing.hint')}</p>
            {builtin && <p className="notice" data-testid="builtin-estimate">{t('songs.builtin.estimate')}</p>}
          </section>

          <section className="panel" aria-labelledby="song-chart-title">
            <h2 id="song-chart-title">{t('songs.chart.title')}</h2>
            {builtin && <p className="notice">{t(builtin.estimate.chart ? 'songs.builtin.estimate' : 'songs.builtin.chartBlank')}</p>}
            <div className="controls">
              <label>{t('jam.key')}
                <select value={song.tonic} data-testid="song-tonic" onChange={event => setSongField('tonic', event.target.value)}>
                  {ROOTS.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label>{t('jam.mode.label')}
                <select value={song.mode} data-testid="song-mode" onChange={event => {
                  const mode = event.target.value as SongMeta['mode'];
                  const from = diatonicNumerals(song.mode, 'triad');
                  const to = diatonicNumerals(mode, 'triad');
                  persist({ ...song, mode, chart: song.chart.map(bar => bar === null ? null : to[from.indexOf(bar)] ?? null) });
                }}>
                  <option value="major">{t('jam.mode.major')}</option>
                  <option value="minor">{t('jam.mode.minor')}</option>
                </select>
              </label>
              {builtin?.modeUnstated && <p className="hint" data-testid="builtin-mode-note">{t('songs.builtin.modeEditorNote', { tonic: builtin.tonic })}</p>}
              <label>{t('jam.voicing.label')}
                <select value={song.voicing} data-testid="song-voicing" onChange={event => setSongField('voicing', event.target.value as SongMeta['voicing'])}>
                  <option value="triad">{t('jam.voicing.triad')}</option>
                  <option value="seventh">{t('jam.voicing.seventh')}</option>
                </select>
              </label>
              <label className="check"><input type="checkbox" data-testid="song-repeat" checked={song.repeat} onChange={event => setSongField('repeat', event.target.checked)} /> {t('songs.chart.repeat')}</label>
            </div>
            <ol className="chart-bars">
              {song.chart.map((bar, index) => (
                <li key={index} aria-current={place.bar >= 0 && (song.repeat ? place.bar % song.chart.length : place.bar) === index ? 'true' : undefined}>
                  <label>
                    <span>{t('songs.chart.bar', { bar: index + 1 })}</span>
                    <select value={bar ?? ''} data-testid={`chart-bar-${index}`}
                      onChange={event => persist({ ...song, chart: song.chart.map((value, at) => at === index ? (event.target.value || null) : value) })}>
                      <option value="">{t('songs.chart.rest')}</option>
                      {numerals.map(numeral => <option key={numeral} value={numeral}>{displayNumeral(numeral)} · {chordLabel(song.tonic, song.mode, song.voicing, numeral)}</option>)}
                    </select>
                  </label>
                </li>
              ))}
            </ol>
            <div className="btn-row">
              <button type="button" className="btn" data-testid="chart-add" disabled={song.chart.length >= 64}
                onClick={() => persist({ ...song, chart: [...song.chart, song.chart[song.chart.length - 1] ?? null] })}>{t('songs.chart.add')}</button>
              <button type="button" className="btn" data-testid="chart-remove" disabled={song.chart.length <= 1}
                onClick={() => persist({ ...song, chart: song.chart.slice(0, -1) })}>{t('songs.chart.remove')}</button>
            </div>
            <div className="controls drums-controls">
              <label className="check"><input type="checkbox" data-testid="drums-toggle" checked={drums} onChange={event => setDrums(event.target.checked)} /> {t('songs.drums.toggle')}</label>
              <label>{t('songs.drums.volume')}
                <input type="range" min={0} max={1} step={0.05} value={drumVolume} data-testid="drums-volume" onChange={event => setDrumVolume(Number(event.target.value))} />
              </label>
            </div>
            <p className="hint">{t('songs.drums.hint')}</p>
          </section>
        </>
      )}

      <section className="panel" aria-labelledby="songs-sources-title">
        <h2 id="songs-sources-title">{t('songs.sources.title')}</h2>
        <p>{t('songs.sources.intro')}</p>
        <ul className="source-list" data-testid="source-list">
          {STEM_SOURCES.map(source => (
            <li key={source.id} data-testid="stem-source" data-kind={source.kind}>
              <a href={source.url} target="_blank" rel="noopener noreferrer"><b>{source.title}</b></a>
              <small>
                {source.author}{source.year ? ` · ${source.year}` : ''} · {t(`songs.kind.${source.kind}`)}
                {source.bpm ? ` · ${t('songs.sources.bpm', { bpm: source.bpm })}` : ''}
                {source.key ? ` · ${t('songs.sources.key', { key: source.key })}` : ''}
              </small>
              {source.license
                ? <small><a href={source.license.url} target="_blank" rel="noopener noreferrer">{source.license.name}</a></small>
                : null}
              <p>{t(`songs.source.${source.id}`)}</p>
            </li>
          ))}
        </ul>
        <p className="hint">{t('songs.sources.offline')}</p>
      </section>
    </section>
  );
}
