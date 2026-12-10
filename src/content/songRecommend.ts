import type { GrooveId } from '../audio/jamPattern';
import type { KeyMode } from '../theory/keys';
import { chroma } from '../theory/neck';
import { matchProgression, tierRank, type ChordToken, type MatchTier } from '../theory/progressionMatch';
import type { ScaleId } from '../theory/scales';
import type { Style } from './index';
import type { ReferenceSong, SongHarmony } from './jam';

export interface HarmonyRecommendation {
  song: ReferenceSong;
  tier: MatchTier;
  harmony: SongHarmony;
  length: number;
  approx: boolean;
  /** 0 = same pitches as the user's chords; a number = semitones apart; null = the section's key is not stated. */
  shift: number | null;
}

export type InspirationReason = 'key' | 'color' | 'style';
export interface InspirationRecommendation { song: ReferenceSong; reason: InspirationReason; color: ScaleId | null }
/** A song whose sources only verify its form (e.g. a twelve-bar blues), never presented as the same chords. */
export interface FormRecommendation { song: ReferenceSong; harmony: SongHarmony }

export interface SongContext {
  tokens: readonly ChordToken[];
  tonic: string;
  mode: KeyMode;
  scaleIds: readonly ScaleId[];
  style: Style | null;
}

export const GROOVE_STYLE: Record<GrooveId, Style | null> = {
  pop: null, rock: 'rock', shuffle: 'blues', funk: 'funk', swing: 'jazz', gallop: 'metal'
};

/**
 * Ranks reference songs by how their verified chord patterns relate to the user's current chords.
 * Form-only evidence (the bars are a generic template, not the song's verified chords) goes to `form`;
 * songs with only key/mode/style evidence go to `inspiration`. Neither is presented as a chord match.
 */
export function recommendSongs(context: SongContext, songs: readonly ReferenceSong[]): { harmony: HarmonyRecommendation[]; form: FormRecommendation[]; inspiration: InspirationRecommendation[] } {
  const harmony: HarmonyRecommendation[] = [];
  const form: FormRecommendation[] = [];
  for (const song of songs) {
    let best: HarmonyRecommendation | null = null;
    let formSection: SongHarmony | null = null;
    for (const section of song.harmony) {
      const match = matchProgression(context.tokens, section.tokens, section.loop, section.formOnly);
      if (!match) continue;
      if (section.formOnly) { formSection ??= section; continue; }
      const candidate: HarmonyRecommendation = {
        song, harmony: section, tier: match.tier, length: match.length, approx: match.approx,
        shift: section.tonic === null ? null : match.shift
      };
      if (!best || compare(candidate, best) < 0) best = candidate;
    }
    if (best) harmony.push(best);
    else if (formSection) form.push({ song, harmony: formSection });
  }
  harmony.sort((a, b) => compare(a, b) || songs.indexOf(a.song) - songs.indexOf(b.song));

  const matched = new Set([...harmony, ...form].map(item => item.song.id));
  const inspiration: InspirationRecommendation[] = [];
  const order: Record<InspirationReason, number> = { key: 0, color: 1, style: 2 };
  for (const song of songs) {
    if (matched.has(song.id)) continue;
    const color = song.colors.find(id => context.scaleIds.includes(id)) ?? null;
    if (song.key && song.key.mode === context.mode && chroma(song.key.tonic) === chroma(context.tonic)) inspiration.push({ song, reason: 'key', color: null });
    else if (color) inspiration.push({ song, reason: 'color', color });
    else if (context.style && song.styles.includes(context.style)) inspiration.push({ song, reason: 'style', color: null });
  }
  inspiration.sort((a, b) => order[a.reason] - order[b.reason] || songs.indexOf(a.song) - songs.indexOf(b.song));
  return { harmony, form, inspiration };
}

function compare(a: HarmonyRecommendation, b: HarmonyRecommendation): number {
  return tierRank(a.tier) - tierRank(b.tier)
    || Number(a.approx) - Number(b.approx)
    || b.length - a.length
    // Same pitches first, then sections in a stated key, then key-less patterns.
    || rankShift(a.shift) - rankShift(b.shift);
}

const rankShift = (shift: number | null) => shift === 0 ? 0 : shift === null ? 2 : 1;
