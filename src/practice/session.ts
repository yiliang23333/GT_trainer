import { isCorrect, NOTE_NAMES, type NoteName, type Position } from '../theory/fretboard';

export interface Session {
  target: NoteName;
  answered: number;
  correct: number;
  answer: { position: Position; correct: boolean } | null;
}

export function startSession(): Session {
  return { target: 'E', answered: 0, correct: 0, answer: null };
}

export function answerQuestion(session: Session, position: Position): Session {
  if (session.answer) return session;
  const correct = isCorrect(position, session.target);
  return {
    ...session,
    answered: session.answered + 1,
    correct: session.correct + Number(correct),
    answer: { position, correct }
  };
}

export function nextQuestion(session: Session, random: number): Session {
  if (!session.answer) return session;
  if (!Number.isFinite(random) || random < 0 || random >= 1) throw new RangeError('Random value must be in [0, 1)');
  const choices = NOTE_NAMES.filter(note => note !== session.target);
  const target = choices[Math.floor(random * choices.length)];
  if (!target) throw new RangeError('Missing target');
  return { ...session, target, answer: null };
}
