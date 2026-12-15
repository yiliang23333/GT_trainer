import type { View } from './Nav';
import type { Mic } from './useMicrophone';
import { ChordsView } from './ChordsView';
import { EarView } from './EarView';
import { HarmonyView } from './HarmonyView';
import { JamView } from './JamView';
import { KeysView } from './KeysView';
import { PhrasesView } from './PhrasesView';
import { ScalesView } from './ScalesView';
import { SongsView } from './SongsView';
import { StudioView } from './StudioView';

/** Renders every module except Today and the note-finding practice, which App.tsx renders itself. */
export function ModuleView({ view, mic, onEarAnswer }: { view: Exclude<View, 'fretboard' | 'today'>; mic: Mic; onEarAnswer?: (correct: boolean, answer: string) => void }) {
  switch (view) {
    case 'scales': return <ScalesView />;
    case 'chords': return <ChordsView />;
    case 'keys': return <KeysView />;
    case 'harmony': return <HarmonyView mic={mic} />;
    case 'ear': return <EarView onAnswer={onEarAnswer} />;
    case 'phrases': return <PhrasesView />;
    case 'studio': return <StudioView />;
    case 'jam': return <JamView />;
    case 'songs': return <SongsView />;
  }
}
