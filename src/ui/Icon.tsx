/** Small, consistent stroke icons (decorative only; meaning always comes from adjacent text). */
const PATHS = {
  brand: 'M14 3l7 7-3 1-4 4M14 3l-1 3 5 5M13 11l-6.5 6.5a2.1 2.1 0 1 1-3-3L10 8',
  today: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  fretboard: 'M3 6h18M3 10h18M3 14h18M3 18h18M8 4v16M14 4v16',
  scales: 'M4 19h4v-4h4v-4h4V7h4',
  chords: 'M6 7a2 2 0 1 0 0 .01M12 12a2 2 0 1 0 0 .01M18 17a2 2 0 1 0 0 .01M4 4v16M20 4v16',
  keys: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 3v4M21 12h-4M12 21v-4M3 12h4',
  harmony: 'M4 7h6M4 12h6M4 17h6M14 7l3 3 3-3M17 10v7M14 17h6',
  ear: 'M7 10a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5 2M10 10a2 2 0 0 1 4 0',
  phrases: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3M20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3',
  studio: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11a7 7 0 0 0 14 0M12 18v3',
  jam: 'M4 20V10M9 20V4M14 20v-8M19 20V7',
  stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  play: 'M3 12h3l2-6 4 12 3-9 2 3h4',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.01',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  check: 'M5 12.5l4.5 4.5L19 7',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12v.01',
  library: 'M5 4v16M10 4v16M14.5 4.5l5 15M4 20h16',
  volume: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  volumeOff: 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11a7 7 0 0 0 14 0M12 18v3',
  songs: 'M4 6h10M4 10h10M4 14h6M17 4v11M17 15a2.5 2.5 0 1 1-2.5 2.5A2.5 2.5 0 0 1 17 15',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>;
}
