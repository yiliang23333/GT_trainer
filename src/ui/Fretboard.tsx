import { STRINGS, type Position } from '../theory/fretboard';
import { positionKey } from '../theory/neck';
import './modules.css';

export type MarkTone = 'root' | 'tone' | 'muted' | 'correct' | 'missed' | 'extra';
export interface BoardMark {
  label: string;
  tone: MarkTone;
}

const SYMBOL: Partial<Record<MarkTone, string>> = { root: '◆', correct: '✓', missed: '○', extra: '✕' };
const INLAYS = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];

interface Props {
  testId: string;
  label: string;
  from: number;
  to: number;
  marks: ReadonlyMap<string, BoardMark>;
  describe: (position: Position, mark: BoardMark | undefined) => string;
  openLabel: string;
  window?: { start: number; end: number } | undefined;
  onSelect?: ((position: Position) => void) | undefined;
  pressed?: ReadonlySet<string> | undefined;
  locked?: boolean | undefined;
}

/** Shared diagram for scales, chord voicings and the scale-position quiz. Feedback uses symbols as well as colour. */
export function Fretboard({ testId, label, from, to, marks, describe, openLabel, window, onSelect, pressed, locked }: Props) {
  const frets = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const columns = { gridTemplateColumns: `48px repeat(${frets.length}, minmax(44px, 1fr))` };
  const inWindow = (fret: number) => Boolean(window && fret >= window.start && fret <= window.end);
  return (
    <div className="board-scroll" role="region" aria-label={label} tabIndex={0} data-testid={testId}>
      <div className="diagram" style={{ minWidth: 48 + frets.length * 48 }}>
        <div className="diagram-row diagram-frets" style={columns} aria-hidden="true">
          <span />
          {frets.map(fret => <span key={fret} className={inWindow(fret) ? 'in-window' : ''}>{fret === 0 ? openLabel : fret}{INLAYS.includes(fret) ? ' ·' : ''}</span>)}
        </div>
        {STRINGS.map(string => (
          <div className="diagram-row diagram-string" style={columns} key={string}>
            <span className="string-label">{string}</span>
            {frets.map(fret => {
              const position = { string, fret };
              const key = positionKey(position);
              const mark = marks.get(key);
              const symbol = mark ? SYMBOL[mark.tone] : undefined;
              const className = `cell ${mark ? `mark-${mark.tone}` : ''} ${inWindow(fret) ? 'in-window' : ''} ${pressed?.has(key) ? 'pressed' : ''}`;
              const content = mark ? <>{symbol && <span aria-hidden="true">{symbol}</span>}<b>{mark.label}</b></> : null;
              if (onSelect) {
                return (
                  <button
                    key={fret}
                    type="button"
                    className={className}
                    data-testid={`${testId}-${key}`}
                    aria-label={describe(position, mark)}
                    aria-pressed={pressed?.has(key) ?? false}
                    aria-disabled={locked ?? false}
                    onClick={() => { if (!locked) onSelect(position); }}
                  >{content ?? (pressed?.has(key) ? <b aria-hidden="true">●</b> : null)}</button>
                );
              }
              return (
                <span key={fret} className={className} data-testid={`${testId}-${key}`} title={mark ? describe(position, mark) : undefined}>
                  {content}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
