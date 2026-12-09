import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DRILL_EVERY, type DrillConfig } from '../practice/drill';
import { canPractice, MAX_FRET, QUESTION_TYPES, rangePositions, type PracticeRange, type QuestionType } from '../practice/session';
import { STRINGS, type StringNumber } from '../theory/fretboard';

const PRESETS: readonly [number, number][] = [[0, 12], [0, 5], [5, 9], [9, 12]];

interface Props {
  type: QuestionType;
  range: PracticeRange;
  onChange: (type: QuestionType, range: PracticeRange) => void;
  drill: boolean;
  drillConfig: DrillConfig;
  onDrill: (enabled: boolean, config: DrillConfig) => void;
  cues: boolean;
  onCues: (enabled: boolean) => void;
  listening: boolean;
}

export function PracticeSettings({ type, range, onChange, drill, drillConfig, onDrill, cues, onCues, listening }: Props) {
  const { t } = useTranslation();
  const [rejected, setRejected] = useState<'empty' | 'sweep' | null>(null);
  const apply = (nextType: QuestionType, nextRange: PracticeRange) => {
    if (!canPractice(nextType, nextRange)) { setRejected(rangePositions(nextRange).length === 0 ? 'empty' : 'sweep'); return; }
    setRejected(null);
    onChange(nextType, nextRange);
  };
  const toggleString = (string: StringNumber) => {
    const strings = range.strings.includes(string) ? range.strings.filter(item => item !== string) : [...range.strings, string];
    apply(type, { ...range, strings });
  };
  const allStrings = range.strings.length === STRINGS.length;
  const summary = t('settings.summary', {
    type: t(`settings.type.${type}`),
    strings: allStrings ? t('settings.allStrings') : t('settings.someStrings', { list: [...range.strings].sort().join('/') }),
    min: range.minFret,
    max: range.maxFret,
    naturals: range.naturalsOnly ? t('settings.summaryNaturals') : ''
  });
  const frets = Array.from({ length: MAX_FRET + 1 }, (_, fret) => fret);

  return (
    <details className="settings" data-testid="settings">
      <summary><span>{t('settings.title')}</span><small data-testid="settings-summary">{summary}{drill ? ` · ${t('drill.label')}` : ''}</small></summary>
      <fieldset>
        <legend>{t('settings.type.label')}</legend>
        <div className="segmented wrap">
          {QUESTION_TYPES.map(item => <button key={item} aria-pressed={type === item} onClick={() => apply(item, range)}>{t(`settings.type.${item}`)}</button>)}
        </div>
        {type === 'sweep' && <p className="hint">{t('sweep.hint')}</p>}
      </fieldset>
      <fieldset>
        <legend>{t('settings.strings')}</legend>
        <div className="chips">
          {[...STRINGS].reverse().map(string => (
            <button key={string} aria-pressed={range.strings.includes(string)} onClick={() => toggleString(string)}>{t('settings.stringChip', { string })}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('settings.frets')}</legend>
        <div className="chips">
          {PRESETS.map(([min, max]) => (
            <button key={`${min}-${max}`} aria-pressed={range.minFret === min && range.maxFret === max} onClick={() => apply(type, { ...range, minFret: min, maxFret: max })}>
              {t('settings.preset', { min, max })}
            </button>
          ))}
        </div>
        <div className="fret-selects">
          <label>{t('settings.from')}
            <select value={range.minFret} data-testid="min-fret" onChange={event => apply(type, { ...range, minFret: Number(event.target.value), maxFret: Math.max(range.maxFret, Number(event.target.value)) })}>
              {frets.map(fret => <option key={fret} value={fret}>{fret}</option>)}
            </select>
          </label>
          <label>{t('settings.to')}
            <select value={range.maxFret} data-testid="max-fret" onChange={event => apply(type, { ...range, maxFret: Number(event.target.value), minFret: Math.min(range.minFret, Number(event.target.value)) })}>
              {frets.map(fret => <option key={fret} value={fret}>{fret}</option>)}
            </select>
          </label>
        </div>
        <label className="check"><input type="checkbox" checked={range.naturalsOnly} onChange={event => apply(type, { ...range, naturalsOnly: event.target.checked })} />{t('settings.naturals')}</label>
      </fieldset>
      {rejected && <p className="mic-alert" role="alert">{t(rejected === 'sweep' ? 'settings.sweepUnavailable' : 'settings.empty')}</p>}
      <fieldset>
        <legend>{t('drill.label')}</legend>
        <label className="check"><input type="checkbox" data-testid="drill-toggle" checked={drill} onChange={event => onDrill(event.target.checked, drillConfig)} />{t('drill.label')}</label>
        <p className="hint">{t('drill.hint')}</p>
        {drill && <div className="fret-selects">
          <label>{t('drill.every')}
            <select value={drillConfig.everyBeats} data-testid="drill-every" onChange={event => {
              const everyBeats = Number(event.target.value);
              onDrill(true, { everyBeats, windowBeats: Math.min(drillConfig.windowBeats, everyBeats) });
            }}>
              {DRILL_EVERY.map(count => <option key={count} value={count}>{t('drill.beats', { count })}</option>)}
            </select>
          </label>
          <label>{t('drill.window')}
            <select value={drillConfig.windowBeats} data-testid="drill-window" onChange={event => onDrill(true, { ...drillConfig, windowBeats: Number(event.target.value) })}>
              {[1, 2, 3, 4, 6, 8].filter(count => count <= drillConfig.everyBeats).map(count => <option key={count} value={count}>{t('drill.beats', { count })}</option>)}
            </select>
          </label>
        </div>}
      </fieldset>
      {listening && <fieldset>
        <legend>{t('cue.label')}</legend>
        <label className="check"><input type="checkbox" checked={cues} onChange={event => onCues(event.target.checked)} />{t('cue.label')}</label>
        <p className="hint">{t('cue.hint')}</p>
      </fieldset>}
    </details>
  );
}
