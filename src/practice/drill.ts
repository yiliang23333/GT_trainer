/** Beat-synced drill: a question opens on every `everyBeats`-th beat and must be answered within `windowBeats` beats. */
export interface DrillConfig { everyBeats: number; windowBeats: number }
export const DRILL_EVERY = [2, 4, 8] as const;
export const DEFAULT_DRILL: DrillConfig = { everyBeats: 4, windowBeats: 4 };

export interface DrillWindow { openIndex: number; startsAt: number; deadline: number }

export function validDrill(config: DrillConfig): boolean {
  return Number.isInteger(config.everyBeats) && Number.isInteger(config.windowBeats) && config.everyBeats >= 1 && config.windowBeats >= 1 && config.windowBeats <= config.everyBeats;
}

export function opensQuestion(beatIndex: number, config: DrillConfig): boolean {
  return beatIndex % config.everyBeats === 0;
}

/** `beatTime` and `beatMs` are on the performance clock in milliseconds. */
export function openWindow(beatIndex: number, beatTime: number, beatMs: number, config: DrillConfig): DrillWindow {
  return { openIndex: beatIndex, startsAt: beatTime, deadline: beatTime + config.windowBeats * beatMs };
}

/** The window closes on its last beat; using beat indexes keeps this exact when the tempo changes. */
export function closesOnBeat(window: DrillWindow, beatIndex: number, config: DrillConfig): boolean {
  return beatIndex >= window.openIndex + config.windowBeats;
}

export type DrillCheck = 'early' | 'inside' | 'late';
/** Classifies a note by its onset: notes started before the window belong to the previous question. */
export function classifyOnset(window: DrillWindow, onset: number): DrillCheck {
  if (onset < window.startsAt) return 'early';
  return onset <= window.deadline ? 'inside' : 'late';
}

export function reactionMs(window: DrillWindow, onset: number): number {
  return Math.max(0, Math.round(onset - window.startsAt));
}

export function expired(window: DrillWindow, now: number): boolean {
  return now > window.deadline;
}
