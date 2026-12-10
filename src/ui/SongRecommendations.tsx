import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { listenLinks, referenceSongs, type ReferenceSong } from '../content/jam';
import type { FormRecommendation, HarmonyRecommendation, InspirationRecommendation } from '../content/songRecommend';
import type { JamChord } from '../theory/jam';
import { displayNumeral } from '../theory/keys';
import { Icon } from './Icon';

const TOP_HARMONY = 4;
const TOP_INSPIRATION = 3;

interface Props {
  chords: readonly JamChord[];
  tonic: string;
  harmony: readonly HarmonyRecommendation[];
  form: readonly FormRecommendation[];
  inspiration: readonly InspirationRecommendation[];
}

/** A stretch that lines up only as a skeleton (triad vs seventh, power chord) is labelled as similar, never as the same. */
export const harmonyLabel = (item: Pick<HarmonyRecommendation, 'tier' | 'approx'>): string =>
  item.tier === 'segment' && item.approx ? 'segmentApprox' : item.tier;

/** Reference songs ranked by how their verified harmony relates to the chords that are playing now. */
export function SongRecommendations({ chords, tonic, harmony, form, inspiration }: Props) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const symbols = chords.map(chord => chord.symbol).filter((symbol, index, list) => index === 0 || symbol !== list[index - 1]);
  const keyName = (root: string, mode: 'major' | 'minor') => `${root} ${t(`jam.mode.${mode}`)}`;

  const pitchNote = (item: HarmonyRecommendation): string => {
    if (item.shift === null) return t('jam.songs.match.keyUnknown');
    if (item.shift === 0) return t('jam.songs.match.samePitch');
    const section = item.harmony;
    const up = item.shift <= 6;
    return t('jam.songs.match.transpose', {
      song: keyName(section.tonic ?? 'C', section.mode),
      count: up ? item.shift : 12 - item.shift,
      direction: t(up ? 'jam.songs.match.higher' : 'jam.songs.match.lower')
    });
  };

  const topHarmony = harmony.slice(0, TOP_HARMONY);
  const topInspiration = inspiration.slice(0, TOP_INSPIRATION);
  return (
    <section className="panel" aria-labelledby="jam-songs" data-testid="jam-songs">
      <h2 id="jam-songs">{t('jam.songs.label')}</h2>
      <p className="song-summary" role="status" data-testid="jam-songs-summary" data-chords={symbols.join(' ')}>
        {t('jam.songs.summary', { chords: symbols.join('–'), key: tonic })}
      </p>
      <p className="hint">{t('jam.songs.intro')}</p>
      <p className="hint">{t('jam.songs.how')}</p>

      {topHarmony.length > 0
        ? <ul className="song-cards" data-testid="jam-song-matches">
          {topHarmony.map(item => <SongCard key={item.song.id} song={item.song} kind="harmony" tier={item.tier}>
            <p className="song-why" data-testid="jam-song-why">
              <span className="song-tier">{t(`jam.songs.tier.${harmonyLabel(item)}`)}</span>{' '}
              {t(`jam.songs.why.${harmonyLabel(item)}`, {
                section: t(`jam.songs.section.${item.harmony.section}`),
                pattern: item.harmony.bars.map(displayNumeral).join('–'),
                count: item.length
              })}
            </p>
            <p className="hint" data-testid="jam-song-pitch">{pitchNote(item)}</p>
          </SongCard>)}
        </ul>
        : <p className="song-nomatch" data-testid="jam-songs-nomatch"><Icon name="alert" />{t('jam.songs.noMatch')}</p>}

      {form.length > 0 && <>
        <h3>{t('jam.songs.formLabel')}</h3>
        <ul className="song-cards" data-testid="jam-song-form">
          {form.map(item => <SongCard key={item.song.id} song={item.song} kind="form" tier="form">
            <p className="song-why" data-testid="jam-song-why">
              <span className="song-tier">{t('jam.songs.tier.form')}</span>{' '}{t('jam.songs.why.form')}
            </p>
          </SongCard>)}
        </ul>
      </>}

      {topInspiration.length > 0 && <>
        <h3>{t('jam.songs.inspirationLabel')}</h3>
        <p className="hint">{t('jam.songs.inspirationHint')}</p>
        <ul className="song-cards" data-testid="jam-song-inspiration">
          {topInspiration.map(item => {
            // A key match only says the key is shared; whether the chords differ depends on whether any chords were verified.
            const reason = item.reason === 'key' && item.song.harmony.length === 0 ? 'keyUnverified' : item.reason;
            return <SongCard key={item.song.id} song={item.song} kind="inspiration" tier={item.reason}>
              <p className="song-why" data-testid="jam-song-why">
                <span className="song-tier">{t(`jam.songs.tier.${item.reason}`)}</span>{' '}
                {t(`jam.songs.why.${reason}`, {
                  key: item.song.key ? keyName(item.song.key.tonic, item.song.key.mode) : '',
                  scale: item.color ? t(`content.scales.${item.color}`) : '',
                  style: item.song.styles[0] ? t(`content.styles.${item.song.styles[0]}.name`) : ''
                })}
              </p>
            </SongCard>;
          })}
        </ul>
      </>}
      {topHarmony.length === 0 && form.length === 0 && topInspiration.length === 0 && <p className="hint" data-testid="jam-songs-empty">{t('jam.songs.empty')}</p>}

      <p className="hint"><Icon name="alert" />{t('jam.songs.offline')}</p>
      <button type="button" className="btn small song-library-toggle" aria-expanded={showAll} data-testid="jam-songs-all" onClick={() => setShowAll(value => !value)}>
        {showAll ? t('jam.songs.hideAll') : t('jam.songs.browseAll', { count: referenceSongs.length })}
      </button>
      {showAll && <ul className="song-cards" data-testid="jam-song-library">
        {referenceSongs.map(song => <SongCard key={song.id} song={song} kind="library" tier="" />)}
      </ul>}
    </section>
  );
}

function SongCard({ song, kind, tier, children }: { song: ReferenceSong; kind: string; tier: string; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <li className="card song-card" data-testid="jam-song" data-song={song.id} data-kind={kind} data-tier={tier}>
      <h3>{song.title} <small>— {song.artist}{song.year ? `, ${song.year}` : ''}</small></h3>
      {children}
      <p>{t(song.factKey)}</p>
      <p className="hint">{t(song.listenKey)}</p>
      {song.versionsNote && <p className="hint"><Icon name="alert" />{t('jam.songs.versionsNote')}</p>}
      <p className="song-links">
        <span>{t('jam.songs.sources')}: </span>
        {song.sources.map(url => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{new URL(url).host.replace(/^www\./, '')}<span className="visually-hidden"> {t('jam.songs.newTab')}</span></a>)}
      </p>
      <p className="song-links">
        <span>{t('jam.songs.listen')} </span>
        {listenLinks(song).map(link => <a key={link.service} href={link.url} target="_blank" rel="noopener noreferrer">{t(`jam.songs.${link.service}`)}<span className="visually-hidden"> {t('jam.songs.newTab')}</span></a>)}
      </p>
    </li>
  );
}
