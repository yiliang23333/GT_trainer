import Dexie, { type Table } from 'dexie';
import type { Completion } from '../practice/goals';
import type { Attempt } from '../practice/stats';

export interface StoredAttempt extends Attempt { id?: number }
export type RecordingKind = 'take' | 'loop';
/** Library listing data only; the audio lives in `recordingAudio` and is read one item at a time. */
export interface RecordingMeta {
  id: number;
  name: string;
  kind: RecordingKind;
  createdAt: number;
  seconds: number;
  sampleRate: number;
  peakDb: number;
  /** Small waveform computed from the real samples when saved. */
  peaks: number[];
  bytes: number;
}
export interface RecordingAudio { id: number; wav: ArrayBuffer }

/** A user-imported song: stems' settings and chart live here, the original files in songFiles. */
export interface SongStemMeta { name: string; role: import('../audio/stems').StemRole; volume: number; muted: boolean; solo: boolean; bytes: number }
export interface SongSource { catalogId?: string; title: string; author: string; url: string; license: string; licenseUrl: string }
export interface SongMeta {
  id: number;
  name: string;
  createdAt: number;
  bytes: number;
  stems: SongStemMeta[];
  bpm: number;
  beatsPerBar: number;
  offset: number;
  tonic: string;
  mode: 'major' | 'minor';
  voicing: 'triad' | 'seventh';
  chart: (string | null)[];
  repeat: boolean;
  /** Only set when the user typed the source in or confirmed a catalog suggestion; otherwise "my file". */
  source: SongSource | null;
  /** Catalog id whose file list exactly equals the import, awaiting the user's yes/no. Removed once answered. */
  sourceSuggestion?: string | undefined;
  /** Set for the bundled CC practice songs (content/builtinStems.json); not indexed, so no schema change. */
  builtinId?: string;
}
export interface SongFile { id?: number; songId: number; index: number; name: string; type: string; data: ArrayBuffer }

class TrainerDb extends Dexie {
  attempts!: Table<StoredAttempt, number>;
  recordings!: Table<RecordingMeta, number>;
  recordingAudio!: Table<RecordingAudio, number>;
  practiceLog!: Table<Completion, string>;
  songs!: Table<SongMeta, number>;
  songFiles!: Table<SongFile, number>;
  constructor() {
    super('gt-trainer');
    this.version(1).stores({ attempts: '++id, runId, time' });
    // v2 only adds tables; existing attempts are kept as they are.
    this.version(2).stores({
      attempts: '++id, runId, time',
      recordings: '++id, createdAt',
      recordingAudio: 'id',
      practiceLog: 'id, completedAt'
    });
    // v3 only adds the imported-song tables; attempts, recordings and the practice log are untouched.
    this.version(3).stores({
      attempts: '++id, runId, time',
      recordings: '++id, createdAt',
      recordingAudio: 'id',
      practiceLog: 'id, completedAt',
      songs: '++id, createdAt',
      songFiles: '++id, songId'
    });
  }
}

let db: TrainerDb | null = null;
function open(): TrainerDb {
  db ??= new TrainerDb();
  return db;
}
export { open as trainerDb };

export type StorageProblem = 'quota' | 'unavailable' | 'failed';

/** Maps IndexedDB/Dexie failures to what the user can act on. */
export function storageProblem(error: unknown): StorageProblem {
  const names = new Set<string>();
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const item = current as { name?: unknown; inner?: unknown };
    if (typeof item.name === 'string') names.add(item.name);
    current = item.inner;
  }
  if (names.has('QuotaExceededError')) return 'quota';
  if (['MissingAPIError', 'OpenFailedError', 'DatabaseClosedError', 'InvalidStateError', 'SecurityError', 'UnknownError', 'VersionError'].some(name => names.has(name))) return 'unavailable';
  return 'failed';
}

/** Every store failure is announced so the UI can show it; practice itself keeps working. */
export const STORAGE_ERROR_EVENT = 'gt-storage-error';
export function reportStorageError(area: 'stats' | 'log' | 'recording' | 'song', error: unknown): void {
  console.error(`Saving ${area} failed`, error);
  window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail: { area, problem: storageProblem(error) } }));
}

/** Only judged answers are stored, on this device. */
export async function saveAttempts(attempts: readonly Attempt[]): Promise<void> {
  if (attempts.length > 0) await open().attempts.bulkAdd(attempts.map(attempt => ({ ...attempt })));
}

/** Newest attempts, oldest first, capped so the stats page stays fast. */
export async function loadAttempts(limit = 5000): Promise<Attempt[]> {
  const rows = await open().attempts.orderBy('time').reverse().limit(limit).toArray();
  return rows.reverse().map(({ id: _id, ...attempt }) => attempt);
}

/** Clears practice answers and completed short practices; recordings are never touched here. */
export async function clearAttempts(): Promise<void> {
  const store = open();
  await store.transaction('rw', store.attempts, store.practiceLog, async () => {
    await store.attempts.clear();
    await store.practiceLog.clear();
  });
}

/** Keyed by the goal id, so saving the same completion twice cannot count it twice. */
export async function saveCompletion(completion: Completion): Promise<void> {
  await open().practiceLog.put({ ...completion });
}

export async function loadCompletions(limit = 50): Promise<Completion[]> {
  return open().practiceLog.orderBy('completedAt').reverse().limit(limit).toArray();
}

// ---- recording library ----
export const LIBRARY_EVENT = 'gt-library-changed';
const changed = () => window.dispatchEvent(new Event(LIBRARY_EVENT));

/** Writes metadata and audio in one transaction; resolves only after both are stored. */
export async function saveRecording(meta: Omit<RecordingMeta, 'id'>, wav: ArrayBuffer): Promise<number> {
  const store = open();
  const id = await store.transaction('rw', store.recordings, store.recordingAudio, async () => {
    const created = await store.recordings.add(meta as RecordingMeta);
    await store.recordingAudio.add({ id: created, wav });
    return created;
  });
  changed();
  return id;
}

export async function listRecordings(): Promise<RecordingMeta[]> {
  return open().recordings.orderBy('createdAt').reverse().toArray();
}

export async function loadRecordingAudio(id: number): Promise<ArrayBuffer> {
  const row = await open().recordingAudio.get(id);
  if (!row) throw new Error('Recording audio missing');
  return row.wav;
}

export async function renameRecording(id: number, name: string): Promise<void> {
  const updated = await open().recordings.update(id, { name });
  if (updated !== 1) throw new Error('Recording missing');
  changed();
}

export async function deleteRecording(id: number): Promise<void> {
  const store = open();
  await store.transaction('rw', store.recordings, store.recordingAudio, async () => {
    await store.recordings.delete(id);
    await store.recordingAudio.delete(id);
  });
  changed();
}

// ---- imported songs (user's own files, this device only) ----
export const SONGS_EVENT = 'gt-songs-changed';
const songsChanged = () => window.dispatchEvent(new Event(SONGS_EVENT));

export async function saveSong(meta: Omit<SongMeta, 'id'>, files: readonly { name: string; type: string; data: ArrayBuffer }[]): Promise<number> {
  const store = open();
  const id = await store.transaction('rw', store.songs, store.songFiles, async () => {
    const created = await store.songs.add(meta as SongMeta);
    await store.songFiles.bulkAdd(files.map((file, index) => ({ songId: created, index, name: file.name, type: file.type, data: file.data })));
    return created;
  });
  songsChanged();
  return id;
}

export async function listSongs(): Promise<SongMeta[]> {
  return open().songs.orderBy('createdAt').reverse().toArray();
}

export async function loadSongFiles(songId: number): Promise<{ name: string; type: string; data: ArrayBuffer }[]> {
  const rows = await open().songFiles.where('songId').equals(songId).toArray();
  return rows.sort((a, b) => a.index - b.index).map(({ name, type, data }) => ({ name, type, data }));
}

/** Saves mixer, timing and chart edits; the audio files are never rewritten. */
export async function updateSong(id: number, changes: Partial<Omit<SongMeta, 'id' | 'createdAt' | 'bytes'>>): Promise<void> {
  const updated = await open().songs.update(id, changes);
  if (updated !== 1 && Object.keys(changes).length > 0) {
    const exists = await open().songs.get(id);
    if (!exists) throw new Error('Song missing');
  }
  songsChanged();
}

export async function deleteSong(id: number): Promise<void> {
  const store = open();
  await store.transaction('rw', store.songs, store.songFiles, async () => {
    await store.songs.delete(id);
    await store.songFiles.where('songId').equals(id).delete();
  });
  songsChanged();
}