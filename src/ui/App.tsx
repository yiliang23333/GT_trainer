import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { answerQuestion, nextQuestion, startSession } from '../practice/session';
import { isCorrect, noteAt, positionsFor, STRINGS, type Position } from '../theory/fretboard';
import { ModuleView } from './ModuleView';
import { ModuleNav, useHashView } from './Nav';

export function App() {
  const { t, i18n } = useTranslation();
  const [session, setSession] = useState(startSession);
  const [view, setView] = useHashView();
  const [pwaError, setPwaError] = useState(false);
  const firstPosition = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const { offlineReady: [offlineReady], needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed', error);
      setPwaError(true);
    }
  });

  useEffect(() => { document.documentElement.lang = i18n.language; }, [i18n.language]);
  useEffect(() => { if (session.answer) nextButton.current?.focus(); }, [session.answer]);

  const describe = (position: Position) => t('position', { string: position.string, fret: position.fret });
  const answer = session.answer;
  return (
    <main>
      <header>
        <strong>{t('brand')}</strong>
        <label>{t('language')}
          <select value={i18n.language} onChange={event => { void i18n.changeLanguage(event.target.value); }}>
            <option value="zh">{t('zh')}</option>
            <option value="en">{t('en')}</option>
          </select>
        </label>
      </header>
      <ModuleNav view={view} onChange={setView} />
      {view !== 'fretboard' ? <ModuleView view={view} /> : <>
      <section className="question" aria-labelledby="question-title">
        <p className="eyebrow">{t('eyebrow')}</p>
        <h1 id="question-title">{t('title')} <span data-testid="target">{session.target}</span></h1>
        <p>{t('instruction')}</p>
        <p className="progress" data-testid="progress">{t('progress', { answered: session.answered, correct: session.correct })}</p>
      </section>
      <section aria-labelledby="board-title">
        <h2 id="board-title">{t('boardTitle')}</h2>
        <p id="board-hint" className="hint">{t('boardHint')}</p>
        <div className="board-scroll" role="region" aria-label={t('boardLabel')} aria-describedby="board-hint" tabIndex={0}>
          <div className="fretboard">
            <div className="fret-row" aria-hidden="true">
              <span />
              {Array.from({ length: 13 }, (_, fret) => <span key={fret}>{fret === 0 ? t('open') : fret}</span>)}
            </div>
            {STRINGS.map(string => (
              <div className="string-row" key={string}>
                <span className="string-label">{string}<small>{noteAt({ string, fret: 0 })}</small></span>
                {Array.from({ length: 13 }, (_, fret) => {
                  const position = { string, fret };
                  const solution = Boolean(answer) && isCorrect(position, session.target);
                  const selected = answer?.position.string === string && answer.position.fret === fret;
                  return (
                    <button
                      key={fret}
                      ref={string === 1 && fret === 0 ? firstPosition : undefined}
                      className={`position ${solution ? 'solution' : ''} ${selected && !solution ? 'wrong' : ''}`}
                      data-testid={`position-${string}-${fret}`}
                      aria-label={describe(position)}
                      aria-pressed={selected}
                      aria-disabled={Boolean(answer)}
                      onClick={() => setSession(current => answerQuestion(current, position))}
                    >
                      {answer ? <><span>{solution ? '✓' : selected ? '✕' : ''}</span>{noteAt(position)}</> : <span aria-hidden="true">{[3, 5, 7, 9, 12].includes(fret) ? '·' : ''}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className={`feedback ${answer ? answer.correct ? 'success' : 'retry' : ''}`} aria-live="polite" aria-atomic="true">
        {answer ? <>
          <h2>{t(answer.correct ? 'correct' : 'incorrect', { target: session.target })}</h2>
          <p>{t('chosen', { position: describe(answer.position), note: noteAt(answer.position) })}</p>
          <p className="solutions">{t('solutions', { target: session.target, positions: positionsFor(session.target).map(describe).join('; ') })}</p>
        </> : <p>{t('ready')}</p>}
      </section>
      <button className="next" ref={nextButton} disabled={!answer} onClick={() => {
        setSession(current => nextQuestion(current, Math.random()));
        firstPosition.current?.focus();
        firstPosition.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }}>{t('next')}</button>
      </>}
      <footer>
        <p>{t('footer')}</p>
        {offlineReady && <p role="status">{t('offlineReady')}</p>}
        {needRefresh && <div role="status"><p>{t('updateReady')}</p><button onClick={() => {
          void updateServiceWorker(true).catch((error: unknown) => {
            console.error('Service worker update failed', error);
            setPwaError(true);
          });
        }}>{t('reload')}</button></div>}
        {pwaError && <p role="alert">{t('pwaError')}</p>}
      </footer>
    </main>
  );
}
