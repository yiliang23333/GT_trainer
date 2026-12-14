import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createChordQuiz, gradeTones, PITCH_CLASSES, type ChordQuiz, type ToneGrade } from '../practice/chordQuiz';
import {
  buildChord, CHORD_GROUPS, chordChromas, findVoicings, intervalFrom, INTERVALS, type ChordGroup, type ChordType, type IntervalId, type Voicing
} from '../theory/chords';
import { positionKey, ROOTS, type Root } from '../theory/neck';
import { Fretboard, type BoardMark } from './Fretboard';

type LabelMode = 'note' | 'degree';

export function ChordsView() {
  const { t } = useTranslation();
  const [root, setRoot] = useState<Root>('C');
  const [intervalId, setIntervalId] = useState<IntervalId>('M3');
  const [type, setType] = useState<ChordType>('major');
  const [labelMode, setLabelMode] = useState<LabelMode>('degree');
  const interval = intervalFrom(root, intervalId);
  const chord = useMemo(() => buildChord(root, type), [root, type]);
  const voicings = useMemo(() => findVoicings(root, type), [root, type]);

  return (
    <div className="module">
      <p className="eyebrow">{t('chords.eyebrow')}</p>
      <h1 data-testid="chord-symbol">{chord.symbol}</h1>
      <div className="controls">
        <label>{t('common.root')}
          <select value={root} onChange={event => setRoot(event.target.value as Root)} data-testid="chord-root">
            {ROOTS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>{t('scales.labels')}
          <select value={labelMode} onChange={event => setLabelMode(event.target.value as LabelMode)}>
            <option value="degree">{t('scales.degrees')}</option>
            <option value="note">{t('scales.noteNames')}</option>
          </select>
        </label>
      </div>

      <section aria-labelledby="interval-title">
        <h2 id="interval-title">{t('chords.intervalTitle')}</h2>
        <div className="btn-row" role="group" aria-label={t('chords.intervalTitle')}>
          {INTERVALS.map(item => <button key={item.id} type="button" className="btn" aria-pressed={intervalId === item.id} onClick={() => setIntervalId(item.id)}>
            {item.id}
          </button>)}
        </div>
        <p className="card" data-testid="interval-result">{t('chords.intervalResult', {
          name: t(`content.intervals.${intervalId}`), root, note: interval.note, semitones: interval.semitones, degree: interval.degree
        })}</p>
      </section>

      <section aria-labelledby="chord-title">
        <h2 id="chord-title">{t('chords.builderTitle')}</h2>
        {(Object.keys(CHORD_GROUPS) as ChordGroup[]).map(group => (
          <div key={group} className="btn-row" role="group" aria-label={t(`chords.group.${group}`)}>
            <span className="group-label">{t(`chords.group.${group}`)}</span>
            {CHORD_GROUPS[group].map(item => <button key={item} type="button" className="btn" aria-pressed={type === item} onClick={() => setType(item)}>
              {t(`content.chordTypes.${item}`)}
            </button>)}
          </div>
        ))}
        <ul className="chips" aria-label={t('chords.tones')} data-testid="chord-tones">
          {chord.notes.map((note, index) => <li key={note}><b>{note}</b><small>{chord.degrees[index]}</small></li>)}
        </ul>
        <p className="hint">{t('chords.formula', { formula: chord.degrees.join(' – ') })}</p>
      </section>

      <section aria-labelledby="voicing-title">
        <h2 id="voicing-title">{t('chords.voicingTitle')}</h2>
        <p className="legend">{t('chords.voicingLegend')}</p>
        {voicings.length === 0 && <p className="card">{t('chords.noVoicing')}</p>}
        <div className="voicings">
          {voicings.map(voicing => <VoicingCard key={voicing.rootString} symbol={chord.symbol} voicing={voicing} labelMode={labelMode} />)}
        </div>
      </section>
      <ChordQuizPanel />
    </div>
  );
}

function VoicingCard({ symbol, voicing, labelMode }: { symbol: string; voicing: Voicing; labelMode: LabelMode }) {
  const { t } = useTranslation();
  const marks = new Map<string, BoardMark>(voicing.notes.map(note => [positionKey(note), {
    label: labelMode === 'note' ? note.note : note.degree,
    tone: note.degree === 'R' ? 'root' : 'tone'
  }]));
  const lowest = Math.min(...voicing.notes.map(note => note.fret));
  const from = lowest === 0 || voicing.baseFret <= 1 ? 0 : voicing.baseFret - 1;
  const to = Math.max(from + 4, ...voicing.notes.map(note => note.fret));
  const muted = voicing.frets.map((fret, index) => fret === null ? 6 - index : null).filter((value): value is number => value !== null);
  const text = voicing.notes.map(note => `${t('position', { string: note.string, fret: note.fret })} ${note.note} (${note.degree})`).join('; ');
  return (
    <article className="card voicing" data-testid={`voicing-${voicing.rootString}`}>
      <h3>{t('chords.rootOn', { string: voicing.rootString })} · <code>{voicing.shape}</code></h3>
      <Fretboard testId={`voicing-board-${voicing.rootString}`} label={t('chords.voicingBoard', { symbol, shape: voicing.shape })}
        from={from} to={to} marks={marks} openLabel={t('open')}
        describe={(position, mark) => `${t('position', { string: position.string, fret: position.fret })}${mark ? ` · ${mark.label}` : ''}`} />
      <p className="hint">{muted.length ? t('chords.muted', { strings: muted.join(', ') }) : t('chords.allStrings')}</p>
      <details><summary>{t('common.textList')}</summary><p className="hint">{text}</p></details>
    </article>
  );
}

function ChordQuizPanel() {
  const { t } = useTranslation();
  const [quiz, setQuiz] = useState<ChordQuiz>(() => createChordQuiz(firstQuiz()));
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [toneGrade, setToneGrade] = useState<ToneGrade | null>(null);
  const [picked, setPicked] = useState<ChordType | null>(null);
  const [score, setScore] = useState({ answered: 0, perfect: 0 });
  const chord = buildChord(quiz.root, quiz.type);
  const answered = quiz.mode === 'nameToTones' ? Boolean(toneGrade) : picked !== null;
  const symbolOf = (type: ChordType) => buildChord(quiz.root, type).symbol;
  const record = (correct: boolean) => setScore(current => ({ answered: current.answered + 1, perfect: current.perfect + Number(correct) }));
  const next = () => { setQuiz(createChordQuiz(Math.random)); setSelected(new Set()); setToneGrade(null); setPicked(null); };
  const expected = new Set(chordChromas(chord));

  return (
    <section aria-labelledby="chord-quiz-title">
      <h2 id="chord-quiz-title">{t('chords.quizTitle')}</h2>
      <p className="progress">{t('common.score', score)}</p>
      {quiz.mode === 'nameToTones' ? <>
        <p data-testid="chord-quiz-prompt">{t('chords.quizNameToTones', { symbol: chord.symbol })}</p>
        <div className="option-grid pitch-grid" role="group" aria-label={t('chords.pitchPicker')}>
          {PITCH_CLASSES.map((label, pc) => {
            const state = toneGrade ? expected.has(pc) ? 'is-answer' : selected.has(pc) ? 'is-wrong' : '' : '';
            return <button key={label} type="button" className={`btn ${state}`} aria-pressed={selected.has(pc)} aria-disabled={answered}
              data-testid={`pc-${pc}`}
              onClick={() => { if (answered) return; setSelected(current => { const nextSet = new Set(current); if (nextSet.has(pc)) nextSet.delete(pc); else nextSet.add(pc); return nextSet; }); }}>
              {label}
            </button>;
          })}
        </div>
        <div className="btn-row">
          <button type="button" className="btn primary" disabled={answered} onClick={() => {
            const grade = gradeTones(quiz.root, quiz.type, selected); setToneGrade(grade); record(grade.correct);
          }}>{t('common.check')}</button>
          <button type="button" className="btn" disabled={!answered} onClick={next}>{t('common.next')}</button>
        </div>
      </> : <>
        <p data-testid="chord-quiz-prompt">{t('chords.quizTonesToName', { tones: chord.notes.join(' – ') })}</p>
        <div className="option-grid" role="group" aria-label={t('chords.namePicker')}>
          {quiz.options.map(option => {
            const state = picked ? option === quiz.type ? 'is-answer' : option === picked ? 'is-wrong' : '' : '';
            return <button key={option} type="button" className={`btn ${state}`} aria-disabled={answered} aria-pressed={picked === option}
              onClick={() => { if (answered) return; setPicked(option); record(option === quiz.type); }}>
              {symbolOf(option)}
            </button>;
          })}
        </div>
        <div className="btn-row"><button type="button" className="btn" disabled={!answered} onClick={next}>{t('common.next')}</button></div>
      </>}
      <div aria-live="polite" className="card" data-testid="chord-quiz-result">
        {answered && <>
          <p className="status-line">{(quiz.mode === 'nameToTones' ? toneGrade?.correct : picked === quiz.type) ? t('chords.quizRight') : t('chords.quizWrong')}</p>
          <p>{t('chords.quizExplain', { symbol: chord.symbol, tones: chord.notes.join(' – '), formula: chord.degrees.join(' – ') })}</p>
        </>}
      </div>
    </section>
  );
}

/** First question is fixed (D dim, name → tones) so the page renders deterministically. */
function firstQuiz(): () => number {
  const values = [0.1, 0.15, 0.2];
  return () => values.shift() ?? Math.random();
}
