import Dexie, { type Table } from 'dexie';
import type { Attempt } from '../practice/stats';

export interface StoredAttempt extends Attempt { id?: number }

class TrainerDb extends Dexie {
  attempts!: Table<StoredAttempt, number>;
  constructor() {
    super('gt-trainer');
    this.version(1).stores({ attempts: '++id, runId, time' });
  }
}

let db: TrainerDb | null = null;
function open(): TrainerDb {
  db ??= new TrainerDb();
  return db;
}

/** Only judged answers are stored, on this device. Audio is never stored. */
export async function saveAttempts(attempts: readonly Attempt[]): Promise<void> {
  if (attempts.length > 0) await open().attempts.bulkAdd(attempts.map(attempt => ({ ...attempt })));
}

/** Newest attempts, oldest first, capped so the stats page stays fast. */
export async function loadAttempts(limit = 5000): Promise<Attempt[]> {
  const rows = await open().attempts.orderBy('time').reverse().limit(limit).toArray();
  return rows.reverse().map(({ id: _id, ...attempt }) => attempt);
}

export async function clearAttempts(): Promise<void> {
  await open().attempts.clear();
}
