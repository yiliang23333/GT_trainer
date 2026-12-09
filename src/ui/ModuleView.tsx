import type { View } from './Nav';
import { ChordsView } from './ChordsView';
import { EarView } from './EarView';
import { KeysView } from './KeysView';
import { PhrasesView } from './PhrasesView';
import { ScalesView } from './ScalesView';
import { StudioView } from './StudioView';

/** Renders every module except the original note-finding practice, which stays in App.tsx. */
export function ModuleView({ view }: { view: Exclude<View, 'fretboard'> }) {
  switch (view) {
    case 'scales': return <ScalesView />;
    case 'chords': return <ChordsView />;
    case 'keys': return <KeysView />;
    case 'ear': return <EarView />;
    case 'phrases': return <PhrasesView />;
    case 'studio': return <StudioView />;
  }
}
