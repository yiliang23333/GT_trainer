import type { View } from './Nav';
import { ScalesView } from './ScalesView';

/** Renders every module except the original note-finding practice, which stays in App.tsx. */
export function ModuleView({ view }: { view: Exclude<View, 'fretboard'> }) {
  switch (view) {
    case 'scales': return <ScalesView />;
  }
}
