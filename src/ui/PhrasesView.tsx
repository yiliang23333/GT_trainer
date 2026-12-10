import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { phrasePlan } from '../audio/schedule';
import { PHRASE_BEATS_PER_BAR, phrases, STYLES, type Style } from '../content';
import { getScale } from '../theory/scales';
import { phraseNotes, toAlphaTex, toTextTab } from '../theory/tab';
import { AlphaTabScore } from './AlphaTabScore';
import { AudioStatus } from './KeysView';
import { hashQuery } from './Nav';
import { usePlayback } from './usePlayback';

type ScoreState = 'loading' | 'ready' | 'failed';

export function PhrasesView() {
  const { t } = useTranslation();
  const [linked] = useState(() => phrases.find(item => item.id === hashQuery().get('id')));
  const [style, setStyle] = useState<Style>(linked?.style ?? 'blues');
  const visible = phrases.filter(item => item.style === style);
  const [phraseId, setPhraseId] = useState(linked?.id ?? visible[0]?.id ?? '');
  const phrase = visible.find(item => item.id === phraseId) ?? visible[0];
  const [bpm, setBpm] = useState<number | null>(null);
  const [scoreState, setScoreState] = useState<ScoreState>('loading');
  const playback = usePlayback();
  const onScoreState = useCallback((state: ScoreState) => setScoreState(state), []);

  const tempo = bpm ?? phrase?.bpm ?? 90;
  const tex = useMemo(() => phrase ? toAlphaTex(phrase.events, phrase.bpm, PHRASE_BEATS_PER_BAR) : '', [phrase]);
  const textTab = useMemo(() => phrase ? toTextTab(phrase.events, PHRASE_BEATS_PER_BAR).join('\n') : '', [phrase]);
  const notes = useMemo(() => phrase ? phraseNotes(phrase.events).notes : [], [phrase]);
  const scale = phrase ? getScale(phrase.root, phrase.scale) : null;
  const playing = playback.playingId === `phrase-${phrase?.id}`;
  const choose = (id: string) => { playback.stop(); setPhraseId(id); setBpm(null); };

  return (
    <div className="module">
      <p className="eyebrow">{t('phrases.eyebrow')}</p>
      <h1>{t('phrases.title')}</h1>
      <p className="hint">{t('phrases.intro')}</p>
      <div className="btn-row" role="group" aria-label={t('phrases.styleLabel')}>
        {STYLES.map(item => <button key={item} type="button" className="btn" aria-pressed={style === item} onClick={() => {
          setStyle(item); choose(phrases.find(entry => entry.style === item)?.id ?? '');
        }}>{t(`content.styles.${item}.name`)}</button>)}
      </div>
      {visible.length > 1 && <div className="btn-row" role="group" aria-label={t('phrases.phraseLabel')}>
        {visible.map(item => <button key={item.id} type="button" className="btn small" aria-pressed={item.id === phrase?.id} onClick={() => choose(item.id)}>
          {t(item.titleKey)}
        </button>)}
      </div>}
      {phrase && scale && <article className="card" data-testid="phrase-card">
        <h2>{t(phrase.titleKey)}</h2>
        <p>{t(phrase.noteKey)}</p>
        <dl className="facts">
          <dt>{t('phrases.scale')}</dt><dd data-testid="phrase-scale">{phrase.root} {t(`content.scales.${phrase.scale}`)} ({scale.notes.join(' ')})</dd>
          <dt>{t('phrases.chords')}</dt><dd>{phrase.chords.join(' · ')}</dd>
        </dl>
        <AudioStatus status={playback.status} />
        <div className="controls">
          <label>{t('keys.tempo', { bpm: tempo })}
            <input type="range" min={40} max={200} step={4} value={tempo} onChange={event => setBpm(Number(event.target.value))} />
          </label>
        </div>
        <div className="btn-row">
          <button type="button" className="btn primary" disabled={playback.status === 'unsupported'} data-testid="phrase-play"
            onClick={() => void playback.play(`phrase-${phrase.id}`, phrasePlan(notes, tempo))}>{playing ? t('keys.restart') : t('keys.play')}</button>
          <button type="button" className="btn" disabled={!playback.playingId} onClick={playback.stop}>{t('keys.stop')}</button>
          <a className="btn" href={`#/jam?phrase=${encodeURIComponent(phrase.id)}`} data-testid="phrase-jam" onClick={playback.stop}>{t('jam.withBacking')}</a>
        </div>
        <ol className="phrase-notes" aria-label={t('phrases.noteList')}>
          {phrase.events.filter(event => event.kind === 'note').map((event, index) => {
            const current = playing && playback.slot === index;
            return <li key={index} aria-current={current ? 'step' : undefined} className={current ? 'current' : ''}>
              {t('position', { string: event.kind === 'note' ? event.string : 0, fret: event.kind === 'note' ? event.fret : 0 })}
            </li>;
          })}
        </ol>
        <h3>{t('phrases.tab')}</h3>
        <AlphaTabScore key={phrase.id} tex={tex} label={t('phrases.scoreLabel', { title: t(phrase.titleKey) })} onState={onScoreState} />
        {scoreState === 'failed' && <p className="hint" data-testid="phrase-fallback">{t('phrases.fallback')}</p>}
        <details open={scoreState === 'failed'}>
          <summary>{t('phrases.textTab')}</summary>
          <pre className="tab-view" data-testid="phrase-text-tab">{textTab}</pre>
        </details>
      </article>}
    </div>
  );
}
