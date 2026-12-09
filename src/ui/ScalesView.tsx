import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { styleGuides, type Style } from '../content';
import { createScaleQuiz, gradeSelection, type ScaleQuiz, type SelectionGrade } from '../practice/scaleQuiz';
import type { Position } from '../theory/fretboard';
import { positionKey, ROOTS, type Root } from '../theory/neck';
import {
  CAGED_SHAPES, cagedShape, cagedWindow, getScale, SCALE_IDS, scaleOnFretboard, threeNpsShape,
  type CagedShape, type FretNote, type ScaleId
} from '../theory/scales';
import { Fretboard, type BoardMark } from './Fretboard';

type ShapeMode = 'all' | 'caged' | '3nps';
type LabelMode = 'note' | 'degree';

export function ScalesView() {
  const { t } = useTranslation();
  const [root, setRoot] = useState<Root>('A');
  const [scaleId, setScaleId] = useState<ScaleId>('minorPentatonic');
  const [labelMode, setLabelMode] = useState<LabelMode>('note');
  const [shapeMode, setShapeMode] = useState<ShapeMode>('caged');
  const [caged, setCaged] = useState<CagedShape>('E');
  const [nps, setNps] = useState(0);
  const [style, setStyle] = useState<Style>('blues');

  const scale = useMemo(() => getScale(root, scaleId), [root, scaleId]);
  const npsAvailable = scale.notes.length === 7;
  const activeMode: ShapeMode = shapeMode === '3nps' && !npsAvailable ? 'all' : shapeMode;
  const shapeNotes: FretNote[] | null = activeMode === 'caged' ? cagedShape(scale, caged)
    : activeMode === '3nps' ? threeNpsShape(scale, nps) : null;
  const shapeKeys = new Set(shapeNotes?.map(positionKey));
  const maxFret = Math.max(15, ...(shapeNotes ?? []).map(note => note.fret));
  const allNotes = scaleOnFretboard(scale, 0, maxFret);
  const marks = new Map<string, BoardMark>(allNotes.map(note => {
    const inShape = !shapeNotes || shapeKeys.has(positionKey(note));
    return [positionKey(note), {
      label: labelMode === 'note' ? note.note : note.degree,
      tone: !inShape ? 'muted' : note.isRoot ? 'root' : 'tone'
    }];
  }));
  const window = activeMode === 'caged' ? cagedWindow(root, caged) : undefined;
  const scaleName = (id: ScaleId) => t(`content.scales.${id}`);
  const describe = (position: Position, mark: BoardMark | undefined) =>
    `${t('position', { string: position.string, fret: position.fret })}${mark ? ` · ${mark.label}` : ''}`;
  const summary = (shapeNotes ?? allNotes.filter(note => note.fret <= 12))
    .map(note => `${t('position', { string: note.string, fret: note.fret })} ${labelMode === 'note' ? note.note : note.degree}`).join('; ');
  const guide = styleGuides.find(item => item.style === style);

  return (
    <div className="module">
      <p className="eyebrow">{t('scales.eyebrow')}</p>
      <h1>{root} {scaleName(scaleId)}</h1>
      <div className="controls">
        <label>{t('common.root')}
          <select value={root} onChange={event => setRoot(event.target.value as Root)}>
            {ROOTS.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>{t('scales.scale')}
          <select value={scaleId} onChange={event => setScaleId(event.target.value as ScaleId)} data-testid="scale-select">
            {SCALE_IDS.map(id => <option key={id} value={id}>{scaleName(id)}</option>)}
          </select>
        </label>
        <label>{t('scales.labels')}
          <select value={labelMode} onChange={event => setLabelMode(event.target.value as LabelMode)}>
            <option value="note">{t('scales.noteNames')}</option>
            <option value="degree">{t('scales.degrees')}</option>
          </select>
        </label>
        <label>{t('scales.shapeSystem')}
          <select value={activeMode} onChange={event => setShapeMode(event.target.value as ShapeMode)} data-testid="shape-mode">
            <option value="all">{t('scales.allNotes')}</option>
            <option value="caged">CAGED</option>
            <option value="3nps" disabled={!npsAvailable}>3NPS</option>
          </select>
        </label>
      </div>
      {activeMode === 'caged' && <div className="btn-row" role="group" aria-label={t('scales.cagedShape')}>
        {CAGED_SHAPES.map(shape => <button key={shape} type="button" className="btn" aria-pressed={caged === shape} onClick={() => setCaged(shape)}>
          {t('scales.shapeName', { shape })}
        </button>)}
      </div>}
      {activeMode === '3nps' && <div className="btn-row" role="group" aria-label={t('scales.npsPattern')}>
        {scale.notes.map((note, index) => <button key={note} type="button" className="btn" aria-pressed={nps === index} onClick={() => setNps(index)}>
          {t('scales.npsFrom', { degree: scale.degrees[index], note })}
        </button>)}
      </div>}
      {!npsAvailable && <p className="hint">{t('scales.npsUnavailable')}</p>}
      <ul className="chips" aria-label={t('scales.notes')} data-testid="scale-notes">
        {scale.notes.map((note, index) => <li key={note}><b>{note}</b><small>{scale.degrees[index]}</small></li>)}
      </ul>
      <p className="legend">{t('scales.legend')}{window ? ` ${t('scales.window', window)}` : ''}</p>
      <Fretboard testId="scale-board" label={t('scales.boardLabel', { name: `${root} ${scaleName(scaleId)}` })} from={0} to={maxFret}
        marks={marks} describe={describe} openLabel={t('open')} window={window} />
      <details>
        <summary>{t('common.textList')}</summary>
        <p className="hint" data-testid="scale-summary">{summary}</p>
      </details>

      <section aria-labelledby="style-title">
        <h2 id="style-title">{t('scales.styleTitle')}</h2>
        <div className="btn-row" role="group" aria-label={t('scales.styleTitle')}>
          {styleGuides.map(item => <button key={item.id} type="button" className="btn" aria-pressed={style === item.style} onClick={() => setStyle(item.style)}>
            {t(item.nameKey)}
          </button>)}
        </div>
        {guide && <div className="card">
          <p>{t(guide.noteKey)}</p>
          <div className="btn-row">
            {guide.scaleIds.map(id => <button key={id} type="button" className="btn" onClick={() => { setRoot(guide.practiceTonic); setScaleId(id); }}>
              {t('scales.tryScale', { name: `${guide.practiceTonic} ${scaleName(id)}` })}
            </button>)}
          </div>
        </div>}
      </section>
      <ScaleQuizPanel />
    </div>
  );
}

function ScaleQuizPanel() {
  const { t } = useTranslation();
  const [quiz, setQuiz] = useState<ScaleQuiz>(() => createScaleQuiz(sequenceStart()));
  const [selected, setSelected] = useState<Map<string, Position>>(new Map());
  const [grade, setGrade] = useState<SelectionGrade | null>(null);
  const [score, setScore] = useState({ answered: 0, perfect: 0 });
  const name = `${quiz.root} ${t(`content.scales.${quiz.scaleId}`)}`;
  const from = Math.max(0, quiz.window.start - 1);
  const to = quiz.window.end + 1;
  const marks = new Map<string, BoardMark>();
  if (grade) {
    const scale = getScale(quiz.root, quiz.scaleId);
    const label = (position: Position) => scaleOnFretboard(scale, position.fret, position.fret)
      .find(note => note.string === position.string)?.note ?? '';
    grade.correct.forEach(position => marks.set(positionKey(position), { label: label(position), tone: 'correct' }));
    grade.missed.forEach(position => marks.set(positionKey(position), { label: label(position), tone: 'missed' }));
    grade.extra.forEach(position => marks.set(positionKey(position), { label: '', tone: 'extra' }));
  }
  const toggle = (position: Position) => setSelected(current => {
    const next = new Map(current);
    const key = positionKey(position);
    if (next.has(key)) next.delete(key); else next.set(key, position);
    return next;
  });
  return (
    <section aria-labelledby="scale-quiz-title">
      <h2 id="scale-quiz-title">{t('scales.quizTitle')}</h2>
      <p data-testid="scale-quiz-prompt">{t('scales.quizPrompt', { name, shape: quiz.shape, start: quiz.window.start, end: quiz.window.end })}</p>
      <p className="progress">{t('common.score', score)}</p>
      <Fretboard testId="scale-quiz" label={t('scales.quizBoard')} from={from} to={to} marks={marks} window={quiz.window}
        openLabel={t('open')} pressed={new Set(selected.keys())} locked={Boolean(grade)} onSelect={toggle}
        describe={(position, mark) => `${t('position', { string: position.string, fret: position.fret })}${selected.has(positionKey(position)) ? ` · ${t('common.selected')}` : ''}${mark ? ` · ${t(`scales.mark.${mark.tone}`)}` : ''}`} />
      <div className="btn-row">
        <button type="button" className="btn primary" disabled={Boolean(grade)} onClick={() => {
          const result = gradeSelection(quiz.expected, [...selected.values()]);
          setGrade(result);
          setScore(current => ({ answered: current.answered + 1, perfect: current.perfect + Number(result.perfect) }));
        }}>{t('common.check')}</button>
        <button type="button" className="btn" disabled={!grade} onClick={() => {
          setQuiz(createScaleQuiz(Math.random)); setSelected(new Map()); setGrade(null);
        }}>{t('common.next')}</button>
      </div>
      <div aria-live="polite" className="card" data-testid="scale-quiz-result">
        {grade ? <>
          <p className="status-line">{grade.perfect ? t('scales.quizPerfect') : t('scales.quizPartial', {
            correct: grade.correct.length, total: quiz.expected.length, missed: grade.missed.length, extra: grade.extra.length
          })}</p>
          <p className="legend">{t('scales.quizLegend')}</p>
        </> : <p>{t('scales.quizReady', { count: selected.size })}</p>}
      </div>
    </section>
  );
}

/** First quiz is deterministic (A minor pentatonic, E shape) so the page renders the same way every time. */
function sequenceStart(): () => number {
  const values = [0.75, 0.7, 0.7];
  return () => values.shift() ?? Math.random();
}
