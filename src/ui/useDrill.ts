import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { classifyOnset, closesOnBeat, openWindow, opensQuestion, reactionMs, type DrillConfig, type DrillWindow } from '../practice/drill';
import { nextQuestion, timeoutQuestion, type Session } from '../practice/session';
import type { Metronome } from './useMetronome';

export type DrillPhase = 'off' | 'waiting' | 'open' | 'closed';

/**
 * Beat-synced questions: a question opens on every `everyBeats`-th metronome beat and times
 * out when its window's last beat arrives unanswered. Only notes whose onset falls inside
 * the open window are judged.
 */
export function useDrill(enabled: boolean, config: DrillConfig, metronome: Metronome, setSession: Dispatch<SetStateAction<Session>>) {
  const active = enabled && metronome.running;
  const window = useRef<DrillWindow | null>(null);
  const [phase, setPhase] = useState<DrillPhase>('off');
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    window.current = null;
    if (!active) { setPhase(enabled ? 'waiting' : 'off'); return; }
    setPhase('waiting');
    return metronome.subscribe(beat => {
      const current = window.current;
      if (current && closesOnBeat(current, beat.index, config)) {
        window.current = null;
        setSession(timeoutQuestion);
        setPhase('closed');
      }
      if (opensQuestion(beat.index, config)) {
        setSession(session => session.answer ? nextQuestion(session, Math.random()) : session);
        window.current = openWindow(beat.index, beat.time, beat.beatMs, config);
        setPhase('open');
        setRemaining(config.windowBeats);
      } else if (window.current) {
        setRemaining(window.current.openIndex + config.windowBeats - beat.index);
      }
    });
  }, [active, enabled, config, metronome.subscribe, setSession]);

  /** Reaction time for an onset inside the open window, or null when it must be ignored. */
  const accept = useCallback((onset: number): number | null => {
    const current = window.current;
    if (!current || classifyOnset(current, onset) !== 'inside') return null;
    return reactionMs(current, onset);
  }, []);
  /** Closes the window after an answer so a later note can't be judged again. */
  const close = useCallback(() => {
    window.current = null;
    setPhase(previous => previous === 'open' ? 'closed' : previous);
  }, []);

  return { active, phase, remaining, accept, close };
}
