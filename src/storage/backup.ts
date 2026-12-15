import { strToU8, unzipSync, zipSync } from 'fflate';
import { LEGACY_PRESET_IDS } from '../audio/ampPresets';
import { isAudioEntry, isStemRole, SONG_MAX_BPM, SONG_METERS, SONG_MIN_BPM } from '../audio/stems';
import { findBuiltin } from '../content/builtinStems';
import { GOAL_KINDS, type Completion } from '../practice/goals';
import { QUESTION_TYPES } from '../practice/session';
import { isRoot } from '../theory/neck';
import { diatonicNumerals } from '../theory/jam';
import { AUDIO_KEY, parseAudioSettings } from './audioSettings';
import { trainerDb, type RecordingAudio, type RecordingMeta, type SongFile, type SongMeta, type StoredAttempt } from './db';
import { HARMONY_PROGRESS_KEY, parseHarmonyProgress } from './harmonyProgress';
import { JAM_LIBRARY_KEY, parseJamLibrary } from './jamLibrary';
import { isLessonStep, PHRASE_PROGRESS_KEY, parsePhraseBpm } from './phraseProgress';
import { parsePrefs, PREFS_KEY } from './prefs';

const keys = [PREFS_KEY, AUDIO_KEY, JAM_LIBRARY_KEY, PHRASE_PROGRESS_KEY, HARMONY_PROGRESS_KEY];
type Settings = Record<string, string | null>;
export interface Snapshot {
  settings: Settings;
  attempts: StoredAttempt[];
  practiceLog: Completion[];
  recordings: RecordingMeta[];
  recordingAudio: RecordingAudio[];
  songs: SongMeta[];
  songFiles: SongFile[];
}
const format = 'gt-trainer';
const version = 1;
const schema = 3;
const maxBytes = 256 * 1024 * 1024;
const maxManifest = 16 * 1024 * 1024;
export class BackupError extends Error {
  constructor(readonly reason: 'invalid' | 'version' | 'size' | 'rollback' | 'changed') { super(reason); }
}
function check(condition: unknown): asserts condition {
  if (!condition) throw new BackupError('invalid');
}
function limit(bytes: number, max = maxBytes) {
  if (bytes > max) throw new BackupError('size');
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const bool = (v: unknown) => typeof v === 'boolean';
const uint = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const id = (v: unknown) => uint(v) && v > 0 && v < Number.MAX_SAFE_INTEGER;
const time = (v: number) => Number.isFinite(v) && v >= 0 && v <= 8640000000000000;
const ms = (v: number | null) => v === null || time(v);

// Normal app reads can silently default invalid fields; a restore must not. Old tones can omit newer effects.
function matchesSettings(raw: unknown, parsed: unknown, allowMissing = false): boolean {
  if (Array.isArray(raw)) return Array.isArray(parsed) && raw.length === parsed.length
    && raw.every((item, index) => matchesSettings(item, parsed[index], allowMissing));
  if (object(raw)) return object(parsed) && (allowMissing || Object.keys(raw).length === Object.keys(parsed).length)
    && Object.entries(raw).every(([key, value]) => Object.hasOwn(parsed, key) && matchesSettings(value, parsed[key], allowMissing));
  return raw === parsed;
}

function checkSettings(settings: Settings) {
  check(object(settings) && Object.keys(settings).length === keys.length);
  for (const key of keys) {
    const raw = settings[key];
    if (raw === null) continue;
    check(text(raw));
    const value: unknown = JSON.parse(raw);
    check(object(value));
    if (key === PREFS_KEY) {
      check(matchesSettings(value, parsePrefs(raw)));
    } else if (key === AUDIO_KEY) {
      const parsed = parseAudioSettings(raw);
      check(matchesSettings(value.master, parsed.master) && matchesSettings(value.input, parsed.input)
        && object(value.amp) && bool(value.amp.enabled) && Number.isFinite(value.amp.drive)
        && Number.isFinite(value.amp.tone) && Number.isFinite(value.amp.level));
      if (text(value.ampPreset) && Object.hasOwn(LEGACY_PRESET_IDS, value.ampPreset)) value.ampPreset = parsed.ampPreset;
      check(matchesSettings(value, parsed, true));
    } else if (key === JAM_LIBRARY_KEY) {
      check(parseJamLibrary(raw).skipped === 0);
    } else if (key === PHRASE_PROGRESS_KEY) {
      const current = value.current;
      check(value.version === 1 && Array.isArray(value.practised) && value.practised.every(text));
      check(current === null || (object(current) && text(current.id) && isLessonStep(current.step)
        && (current.bpm === undefined || parsePhraseBpm(current.bpm) === current.bpm)));
    } else {
      check(value.version === 1 && object(value.clean) && (value.current === null || text(value.current)));
      const ids = Object.keys(value.clean);
      check(Object.keys(parseHarmonyProgress(raw, new Set(ids)).progress.clean).length === ids.length);
    }
  }
}

function checkRows(rows: { id?: number | string }[], stringKey = false) {
  check(Array.isArray(rows) && rows.every(row => object(row) && (stringKey ? text(row.id) && row.id.length : id(row.id))));
  check(new Set(rows.map(row => row.id)).size === rows.length);
}

function checkRecording(meta: RecordingMeta, wav: ArrayBuffer) {
  check(text(meta.name) && ['take', 'loop'].includes(meta.kind) && time(meta.createdAt) && Number.isFinite(meta.peakDb));
  check(Array.isArray(meta.peaks) && meta.peaks.length <= 1024 && meta.peaks.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
  check(wav instanceof ArrayBuffer && wav.byteLength === meta.bytes && meta.bytes > 44 && meta.bytes % 2 === 0);
  // Check the exact mono PCM layout written by encodeWav without allocating decoded samples.
  const view = new DataView(wav);
  const rate = meta.sampleRate;
  check(view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57415645
    && view.getUint32(12) === 0x666d7420 && view.getUint32(36) === 0x64617461
    && view.getUint32(4, true) === meta.bytes - 8 && view.getUint32(40, true) === meta.bytes - 44
    && view.getUint32(16, true) === 16 && view.getUint16(20, true) === 1 && view.getUint16(22, true) === 1
    && view.getUint32(24, true) === rate && rate >= 3000 && rate <= 768000 && view.getUint32(28, true) === rate * 2
    && view.getUint16(32, true) === 2 && view.getUint16(34, true) === 16 && meta.seconds === (meta.bytes - 44) / (2 * rate));
}

function checkSong(song: SongMeta) {
  check(text(song.name) && time(song.createdAt) && id(song.bytes) && isRoot(song.tonic)
    && ['major', 'minor'].includes(song.mode) && ['triad', 'seventh'].includes(song.voicing)
    && Number.isFinite(song.bpm) && song.bpm >= SONG_MIN_BPM && song.bpm <= SONG_MAX_BPM
    && SONG_METERS.some(m => m === song.beatsPerBar) && time(song.offset) && bool(song.repeat)
    && Array.isArray(song.chart) && song.chart.length > 0 && song.chart.length <= 64
    && (song.builtinId === undefined || findBuiltin(song.builtinId)) && (song.sourceSuggestion === undefined || text(song.sourceSuggestion)));
  const allowed = diatonicNumerals(song.mode, 'triad');
  check(song.chart.every(bar => bar === null || allowed.includes(bar)));
  const source = song.source;
  if (source !== null) {
    check(object(source) && text(source.title) && text(source.author) && text(source.license)
      && (source.catalogId === undefined || text(source.catalogId)) && text(source.url) && source.url.startsWith('https://')
      && text(source.licenseUrl) && (!source.licenseUrl || source.licenseUrl.startsWith('https://')));
  }
  check(Array.isArray(song.stems) && song.stems.length > 0 && song.stems.every(stem => object(stem)
    && text(stem.name) && isStemRole(stem.role) && Number.isFinite(stem.volume) && stem.volume >= 0 && stem.volume <= 1.5
    && bool(stem.muted) && bool(stem.solo) && id(stem.bytes)));
  check(song.stems.reduce((sum, stem) => sum + stem.bytes, 0) === song.bytes);
}

function validate(data: Snapshot) {
  checkSettings(data.settings);
  checkRows(data.attempts);
  for (const a of data.attempts) {
    check(text(a.runId) && time(a.time) && text(a.note) && Number.isInteger(a.expectedMidi) && a.expectedMidi >= -1 && a.expectedMidi <= 127
      && [...QUESTION_TYPES, 'scale', 'chord', 'harmony'].includes(a.questionType) && ['listen', 'tap'].includes(a.input) && bool(a.timed)
      && ['correct', 'wrong', 'timeout'].includes(a.outcome) && ms(a.reactionMs)
      && (a.timing === undefined || ['early', 'on', 'late'].includes(a.timing)) && (a.offsetMs === undefined || Number.isFinite(a.offsetMs)));
  }
  checkRows(data.practiceLog, true);
  for (const c of data.practiceLog) {
    check(GOAL_KINDS.includes(c.kind) && time(c.startedAt) && time(c.completedAt) && uint(c.total) && uint(c.correct) && c.correct <= c.total
      && ms(c.averageMs) && Array.isArray(c.misses) && c.misses.every(text) && (c.focus === null || (Array.isArray(c.focus) && c.focus.every(text))));
  }
  checkRows(data.recordings);
  checkRows(data.recordingAudio);
  const recordings = new Map(data.recordings.map(row => [row.id, row]));
  check(recordings.size === data.recordingAudio.length);
  for (const { id, wav } of data.recordingAudio) {
    const meta = recordings.get(id);
    check(meta);
    checkRecording(meta, wav);
  }
  checkRows(data.songs);
  checkRows(data.songFiles);
  const stems = new Map<string, number>();
  for (const song of data.songs) {
    checkSong(song);
    song.stems.forEach((stem, index) => stems.set(`${song.id}:${index}`, stem.bytes));
  }
  for (const file of data.songFiles) {
    const key = `${file.songId}:${file.index}`;
    check(id(file.songId) && uint(file.index) && text(file.name) && isAudioEntry(file.name) && text(file.type)
      && file.data instanceof ArrayBuffer && stems.get(key) === file.data.byteLength);
    stems.delete(key);
  }
  check(stems.size === 0);
}

const digest = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');

function zip(files: Record<string, Uint8Array<ArrayBuffer>>) {
  limit(Object.values(files).reduce((size, bytes) => size + bytes.length, 0));
  const bytes = zipSync(files, { level: 0 });
  limit(bytes.length);
  return new Blob([bytes], { type: 'application/zip' });
}

export async function packBackup(data: Snapshot): Promise<Blob> {
  validate(data);
  const files: Record<string, Uint8Array<ArrayBuffer>> = {};
  const hashes: Record<string, string> = {};
  const recordingAudio = data.recordingAudio.map(({ id, wav }) => {
    files[`recordings/${id}.wav`] = new Uint8Array(wav);
    return { id };
  });
  const songFiles = data.songFiles.map(({ data, ...row }) => {
    files[`stems/${row.id}.bin`] = new Uint8Array(data);
    return row;
  });
  for (const [name, bytes] of Object.entries(files)) hashes[name] = await digest(bytes);
  const manifest = strToU8(JSON.stringify({ ...data, format, version, schema, createdAt: Date.now(), recordingAudio, songFiles, hashes }));
  limit(manifest.length, maxManifest);
  return zip({ ...files, 'manifest.json': manifest, 'manifest.sha256': strToU8(await digest(manifest)) });
}

export async function readBackup(blob: Blob) {
  limit(blob.size);
  try {
    const seen = new Set<string>();
    let total = 0;
    // Our ZIPs use stored entries only. Reject compressed, duplicated and unknown entries before extraction.
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: entry => {
      check(entry.compression === 0 && entry.originalSize === entry.size && !seen.has(entry.name)
        && /^(manifest\.(json|sha256)|recordings\/\d+\.wav|stems\/\d+\.bin)$/.test(entry.name));
      seen.add(entry.name);
      total += entry.size;
      check(total <= blob.size);
      if (entry.name.startsWith('manifest.')) limit(entry.size, entry.name === 'manifest.json' ? maxManifest : 64);
      return true;
    } });
    const manifest = files['manifest.json'];
    const decode = new TextDecoder('utf-8', { fatal: true });
    check(manifest && files['manifest.sha256'] && await digest(manifest) === decode.decode(files['manifest.sha256']));
    const raw: unknown = JSON.parse(decode.decode(manifest));
    check(object(raw) && raw.format === format);
    if (raw.version !== version || raw.schema !== schema) throw new BackupError('version');
    check(uint(raw.createdAt) && time(raw.createdAt) && object(raw.hashes));
    const hashes = raw.hashes;
    const audio = async (name: string) => {
      const bytes = files[name];
      check(seen.delete(name) && bytes && await digest(bytes) === hashes[name]);
      return bytes.buffer;
    };
    const preferences = raw.settings;
    check(object(preferences) && Object.keys(preferences).length === keys.length && Array.isArray(raw.attempts) && Array.isArray(raw.practiceLog)
      && Array.isArray(raw.recordings) && Array.isArray(raw.recordingAudio)
      && Array.isArray(raw.songs) && Array.isArray(raw.songFiles));
    const data: Snapshot = {
      settings: Object.fromEntries(keys.map(key => {
        const value = preferences[key];
        check(value === null || text(value));
        return [key, value];
      })),
      attempts: raw.attempts, practiceLog: raw.practiceLog, recordings: raw.recordings,
      recordingAudio: raw.recordingAudio, songs: raw.songs, songFiles: raw.songFiles
    };
    checkRows(data.recordingAudio);
    checkRows(data.songFiles);
    for (const row of data.recordingAudio) row.wav = await audio(`recordings/${row.id}.wav`);
    for (const row of data.songFiles) row.data = await audio(`stems/${row.id}.bin`);
    check(seen.size === 2 && Object.keys(hashes).length === data.recordingAudio.length + data.songFiles.length);
    validate(data);
    return { data, createdAt: raw.createdAt };
  } catch (error) {
    if (error instanceof BackupError) throw error;
    throw new BackupError('invalid');
  }
}

function settings(): Settings {
  return Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
}
function writeSettings(values: Settings) {
  // Release space before writing replacements, including when restoring after a failed commit.
  for (const key of keys) localStorage.removeItem(key);
  for (const key of keys) {
    const value = values[key];
    if (value != null) localStorage.setItem(key, value);
  }
}

const audioBytes = (rows: { bytes: number }[]) => rows.reduce((sum, row) => sum + row.bytes, 0);
function summary(attempts: number, logs: number, recordings: RecordingMeta[], songs: SongMeta[], values: Settings) {
  return {
    attempts, logs, recordings: recordings.length, songs: songs.length,
    settings: keys.filter(key => values[key] !== null).length,
    mb: ((audioBytes(recordings) + audioBytes(songs)) / 1048576).toFixed(1)
  };
}

export async function previewBackup(file: Blob) {
  const { data, createdAt } = await readBackup(file);
  const db = trainerDb();
  const initial = settings();
  const before = await db.transaction('r', db.tables, async () =>
    summary(await db.attempts.count(), await db.practiceLog.count(), await db.recordings.toArray(), await db.songs.toArray(), initial));
  const after = summary(data.attempts.length, data.practiceLog.length, data.recordings, data.songs, data.settings);
  const restore = async () => {
    if (db.verno !== schema) throw new BackupError('version');
    let wroteSettings = false;
    try {
      await db.transaction('rw', db.tables, async () => {
        if (await db.attempts.count() !== before.attempts || await db.practiceLog.count() !== before.logs
          || await db.recordings.count() !== before.recordings || await db.songs.count() !== before.songs) throw new BackupError('changed');
        for (const table of db.tables) await table.clear();
        await db.attempts.bulkAdd(data.attempts);
        await db.practiceLog.bulkAdd(data.practiceLog);
        await db.recordings.bulkAdd(data.recordings);
        await db.recordingAudio.bulkAdd(data.recordingAudio);
        await db.songs.bulkAdd(data.songs);
        await db.songFiles.bulkAdd(data.songFiles);
        // Synchronous localStorage errors still abort Dexie. A later IndexedDB commit failure needs compensation.
        const current = settings();
        if (keys.some(key => initial[key] !== current[key])) throw new BackupError('changed');
        wroteSettings = true;
        writeSettings(data.settings);
      });
    } catch (error) {
      if (wroteSettings) {
        try { writeSettings(initial); } catch { throw new BackupError('rollback'); }
      }
      throw error;
    }
  };
  return { before, after, createdAt, restore };
}

export async function exportBackup() {
  const db = trainerDb();
  if (db.verno !== schema) throw new BackupError('version');
  const data = await db.transaction('r', db.tables, async () => {
    const recordings = await db.recordings.toArray();
    const songs = await db.songs.toArray();
    limit(audioBytes(recordings) + audioBytes(songs));
    return {
      recordings, songs, settings: settings(), attempts: await db.attempts.toArray(), practiceLog: await db.practiceLog.toArray(),
      recordingAudio: await db.recordingAudio.toArray(), songFiles: await db.songFiles.toArray()
    };
  });
  return packBackup(data);
}

export async function exportRecordings() {
  const db = trainerDb();
  const files = await db.transaction('r', db.recordings, db.recordingAudio, async () => {
    const recordings = await db.recordings.toArray();
    check(recordings.length);
    limit(audioBytes(recordings));
    const files: Record<string, Uint8Array<ArrayBuffer>> = {};
    for (const item of recordings) {
      const audio = await db.recordingAudio.get(item.id);
      check(audio);
      checkRecording(item, audio.wav);
      const title = item.name.trim().replace(/[\\/:*?"<>|]+/g, '-') || `${item.kind}-${new Date(item.createdAt).toISOString().slice(0, 10)}`;
      files[`${item.id}-${title}.wav`] = new Uint8Array(audio.wav);
    }
    return files;
  });
  return zip(files);
}
