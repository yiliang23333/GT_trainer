import { expect, test, type Page } from '@playwright/test';
import { zipSync } from 'fflate';
import type { SongMeta } from '../src/storage/db';

// Mixer and credit changes render optimistically. Reload only after IndexedDB committed the edit.
function storedSong(page: Page) {
  return page.evaluate(() => new Promise<SongMeta | undefined>((resolve, reject) => {
    const request = indexedDB.open('gt-trainer');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const all = request.result.transaction('songs').objectStore('songs').getAll();
      request.result.close();
      all.onerror = () => reject(all.error);
      all.onsuccess = () => resolve(all.result[0]);
    };
  }));
}

declare global {
  interface Window {
    songProbe: {
      stems: { when: number; offset: number; duration: number }[];
      kicks: number[];
      clicks: number[];
      blocks: { when: number; duration: number; crossings: number }[];
      contexts: AudioContext[];
    };
  }
}

/** A mono 16-bit PCM WAV of a sine; decodeAudioData sniffs the content, so it decodes even when named *.mp3. */
function wav(seconds: number, frequency: number, rate = 22050): Uint8Array {
  const frames = Math.round(seconds * rate);
  const buffer = new ArrayBuffer(44 + frames * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) => { for (let index = 0; index < value.length; index++) view.setUint8(at + index, value.charCodeAt(index)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + frames * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, frames * 2, true);
  for (let index = 0; index < frames; index++) view.setInt16(44 + index * 2, Math.round(Math.sin(2 * Math.PI * frequency * index / rate) * 8000), true);
  return new Uint8Array(buffer);
}

/** Same file names as the Admiral Bob ccMixter ZIP, including the macOS metadata junk it ships with. */
function ccMixterZip(): Buffer {
  const folder = 'Vocalist Sting Operation/';
  const names = ['bass.mp3', 'drums.mp3', 'lead guitar.mp3', 'organ.mp3', 'rhodes.mp3', 'rhythm guitar.mp3'];
  const files: Record<string, Uint8Array> = {};
  names.forEach((name, index) => { files[folder + name] = wav(4, 110 * (index + 1)); });
  files['__MACOSX/Vocalist Sting Operation/._bass.mp3'] = new Uint8Array([0, 5, 22, 7, 0, 2, 0, 0]);
  files[folder + '._lead guitar.mp3'] = new Uint8Array([0, 5, 22, 7]);
  files[folder + 'readme.txt'] = new TextEncoder().encode('stems');
  return Buffer.from(zipSync(files));
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.songProbe = { stems: [], kicks: [], clicks: [], contexts: [], blocks: [] };
    const Original = window.AudioContext;
    class Tracked extends Original {
      constructor(options?: AudioContextOptions) { super(options); window.songProbe.contexts.push(this); }
    }
    window.AudioContext = Tracked;
    const bufferStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, when?: number, offset?: number, duration?: number) {
      // Stems are the long buffers; generated hats/snares use a short noise buffer.
      if (this.buffer && this.buffer.duration > 2) window.songProbe.stems.push({ when: when ?? 0, offset: offset ?? 0, duration: this.buffer.duration });
      return bufferStart.call(this, when, offset, duration);
    };
    const oscStart = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      // The synthesised kick is the only sine oscillator (clicks are square, the snare body is triangle).
      if (this.type === 'sine') window.songProbe.kicks.push(when ?? 0);
      if (this.type === 'square') window.songProbe.clicks.push(when ?? 0);
      return oscStart.call(this, when);
    };
  });
});

const importZip = async (page: Page) => {
  await page.goto('./#/songs');
  await page.getByTestId('songs-import').setInputFiles({ name: 'Vocalist Sting Operation.zip', mimeType: 'application/zip', buffer: ccMixterZip() });
  await expect(page.getByTestId('song-name')).toBeVisible({ timeout: 20000 });
};

test('exports one audible stem at half tempo without changing pitch or the saved files', async ({ page }) => {
  await importZip(page);
  await page.getByTestId('stem-solo-1').click();
  await page.getByTestId('stem-mute-1').click();
  await expect(page.getByTestId('song-export')).toBeDisabled();
  await page.getByTestId('stem-mute-1').click();
  await page.getByTestId('song-speed').selectOption('0.5');
  await page.getByTestId('song-seek').focus();
  await page.keyboard.press('ArrowRight');
  await page.getByTestId('song-export').click();
  const link = page.getByTestId('song-download');
  const result = await link.evaluate(async (a: HTMLAnchorElement) => {
    const wav = await (await fetch(a.href)).arrayBuffer();
    const rate = new DataView(wav).getUint32(24, true);
    const data = new Int16Array(wav, 44);
    let crossings = 0, energy = 0;
    for (let i = 1; i < data.length; i++) {
      if (data[i - 1]! < 0 && data[i]! >= 0) crossings++;
      energy += (data[i]! / 32768) ** 2;
    }
    return { duration: data.length / rate, frequency: crossings * rate / data.length, rms: Math.sqrt(energy / data.length) };
  });
  expect(result.duration).toBeCloseTo(7.8, 2);
  expect(result.frequency).toBeCloseTo(220, 0);
  expect(result.rms).toBeCloseTo(8000 * 0.8 / 32768 / Math.SQRT2, 2);
  const download = page.waitForEvent('download');
  await link.click();
  expect((await download).suggestedFilename()).toBe('gt-stems.wav');
  await page.getByTestId('drums-toggle').check();
  await expect(link).toHaveCount(0);
  await expect(page.getByTestId('song-export')).toBeDisabled();
  expect((await storedSong(page))?.stems).toHaveLength(6);
});

test('imports a ccMixter-style ZIP, ignores macOS junk, credits the source and mutes guitar and bass in one tap', async ({ page }) => {
  await importZip(page);
  const rows = page.getByTestId('stem-row');
  await expect(rows).toHaveCount(6);
  expect(await rows.evaluateAll(items => items.map(item => item.getAttribute('data-role')))).toEqual(['bass', 'drums', 'guitar', 'keys', 'keys', 'guitar']);
  await expect(page.getByTestId('song-name')).toHaveText('Vocalist Sting Operation');
  // An exact file-set match is only suggested; nothing is credited until the user confirms.
  await expect(page.getByTestId('song-attribution')).toHaveCount(0);
  await expect(page.getByTestId('song-own')).toBeVisible();
  await expect(page.getByTestId('source-suggest')).toContainText('Admiral Bob');
  await page.getByTestId('source-suggest-yes').click();
  await expect(page.getByTestId('source-suggest')).toHaveCount(0);
  const credit = page.getByTestId('song-attribution');
  await expect(credit).toContainText('Admiral Bob');
  await expect(credit.getByRole('link', { name: 'CC BY 3.0' })).toHaveAttribute('href', /creativecommons\.org\/licenses\/by\/3\.0/);
  await expect(credit.getByRole('link', { name: '来源页面' })).toHaveAttribute('href', 'https://ccmixter.org/files/admiralbob77/65897');
  await expect(page.getByTestId('songs-single-mix')).toHaveCount(0);

  await page.getByTestId('mute-guitar-bass').click();
  expect(await rows.evaluateAll(items => items.map(item => item.getAttribute('data-muted')))).toEqual(['true', 'false', 'true', 'false', 'false', 'true']);
  await page.getByTestId('stem-solo-1').click();
  await expect(rows.nth(1)).toHaveAttribute('data-solo', 'true');

  // Settings persist with the song after a reload.
  await expect.poll(async () => (await storedSong(page))?.stems[1]?.solo).toBe(true);
  await page.reload();
  await expect(page.getByTestId('song-item')).toHaveCount(1);
  await page.getByTestId('song-open').click();
  await expect(page.getByTestId('song-name')).toBeVisible({ timeout: 20000 });
  expect(await page.getByTestId('stem-row').evaluateAll(items => items.map(item => `${item.getAttribute('data-muted')}/${item.getAttribute('data-solo')}`)))
    .toEqual(['true/false', 'false/true', 'true/false', 'false/false', 'false/false', 'true/false']);
  await expect(page.getByTestId('song-tonic')).toHaveValue('A');
  await expect(page.getByTestId('song-bpm')).toHaveValue('79');
  await expect(page.getByTestId('song-attribution')).toContainText('Admiral Bob');
  await expect(page.getByTestId('source-suggest')).toHaveCount(0);
});

test('own files whose names merely overlap a catalog entry get no credit and no suggestion', async ({ page }) => {
  await page.goto('./#/songs');
  await page.getByTestId('songs-import').setInputFiles([
    { name: 'bass.mp3', mimeType: 'audio/wav', buffer: Buffer.from(wav(3, 110)) },
    { name: 'drums.mp3', mimeType: 'audio/wav', buffer: Buffer.from(wav(3, 220)) }
  ]);
  await expect(page.getByTestId('song-name')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('song-name')).not.toHaveText('Vocalist Sting Operation');
  await expect(page.getByTestId('song-own')).toBeVisible();
  await expect(page.getByTestId('song-attribution')).toHaveCount(0);
  await expect(page.getByTestId('source-suggest')).toHaveCount(0);
  await expect(page.getByTestId('song-bpm')).toHaveValue('120');
});

test('answering "No" to a catalog suggestion keeps the files as my files, also after a reload', async ({ page }) => {
  await importZip(page);
  await expect(page.getByTestId('source-suggest')).toBeVisible();
  await page.getByTestId('source-suggest-no').click();
  await expect(page.getByTestId('source-suggest')).toHaveCount(0);
  await expect(page.getByTestId('song-own')).toBeVisible();
  await expect.poll(async () => {
    const song = await storedSong(page);
    return song && !song.sourceSuggestion;
  }).toBe(true);
  await page.reload();
  await page.getByTestId('song-open').click();
  await expect(page.getByTestId('song-name')).toHaveText('Vocalist Sting Operation', { timeout: 20000 });
  await expect(page.getByTestId('song-own')).toBeVisible();
  await expect(page.getByTestId('song-attribution')).toHaveCount(0);
  await expect(page.getByTestId('source-suggest')).toHaveCount(0);
  await expect(page.getByTestId('song-bpm')).toHaveValue('120');
});

test('starts every stem at the same instant and lines generated kicks up with the chord chart', async ({ page }) => {
  await importZip(page);
  await page.getByTestId('source-suggest-yes').click();
  await expect(page.getByTestId('song-tonic')).toHaveValue('A');
  await page.getByTestId('count-in').uncheck();
  await page.getByTestId('song-bpm').fill('120');
  await page.getByTestId('chart-bar-0').selectOption('I');
  await page.getByTestId('chart-bar-1').selectOption('');
  await page.getByTestId('chart-remove').click();
  await page.getByTestId('chart-remove').click();
  await page.getByTestId('song-repeat').uncheck();
  await page.getByTestId('drums-toggle').check();
  await expect(page.getByTestId('chord-now')).toHaveText('A');

  await page.getByTestId('song-play').click();
  await expect(page.getByTestId('song-stop')).toBeVisible();
  await page.waitForTimeout(3300);
  const probe = await page.evaluate(() => ({ ...window.songProbe, contexts: window.songProbe.contexts.length }));
  await page.getByTestId('song-stop').click();

  expect(probe.stems).toHaveLength(6);
  const start = probe.stems[0]!.when;
  for (const stem of probe.stems) { expect(stem.when).toBe(start); expect(stem.offset).toBe(0); }
  // 4/4 at 120 BPM: bar 1 (A) has kicks on beats 1 and 3; bar 2 is a rest, so no drums there.
  const kicks = probe.kicks.map(when => Math.round((when - start) * 1000));
  expect(kicks).toEqual([0, 1000]);
  expect(probe.contexts).toBe(1);
});

test('scheduled PCM lasts twice as long at half speed, with no track gaps or rate shift', async ({ page }) => {
  await page.goto('./#/songs');
  await page.getByTestId('songs-import').setInputFiles([220, 440].map(hz => ({
    name: `tone-${hz}.wav`, mimeType: 'audio/wav', buffer: Buffer.from(wav(1.5, hz))
  })));
  await page.getByTestId('song-speed').selectOption('0.5');
  await page.getByTestId('count-in').uncheck();
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const previous = [0, 0];
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, duration?: number) {
      if (this.buffer) {
        const data = this.buffer.getChannelData(0);
        const track = window.songProbe.blocks.length % 2;
        let crossings = Number(previous[track]! < 0 && data[0]! >= 0);
        for (let i = 1; i < data.length; i++) if (data[i - 1]! < 0 && data[i]! >= 0) crossings++;
        previous[track] = data[data.length - 1]!;
        if (this.playbackRate.value !== 1 || offset !== 0) throw new Error('Expected unpitched block');
        window.songProbe.blocks.push({ when, duration: this.buffer.duration, crossings });
      }
      start.call(this, when, offset, duration);
    };
  });
  await page.getByTestId('song-play').click();
  await expect(page.getByTestId('song-stop')).toBeVisible();
  await expect(page.getByTestId('song-play')).toBeVisible({ timeout: 7000 });
  await expect(page.getByTestId('song-speed-error')).toHaveCount(0);
  const blocks = await page.evaluate(() => window.songProbe.blocks);
  const crossings = [0, 0];
  let duration = 0;
  for (let i = 0; i < blocks.length; i += 2) {
    const a = blocks[i]!, b = blocks[i + 1]!;
    expect(a.when).toBeCloseTo(blocks[0]!.when + duration, 6);
    expect(a.when).toBe(b.when);
    expect(a.duration).toBe(b.duration);
    duration += a.duration;
    crossings[0]! += a.crossings;
    crossings[1]! += b.crossings;
  }
  expect(duration).toBeCloseTo(3, 3);
  crossings.forEach((count, i) => expect(Math.abs(count / duration - (i + 1) * 220)).toBeLessThan(2));
});

test('half speed scales the count-in, loop, chart and kicks without editing the source BPM', async ({ page }) => {
  await importZip(page);
  await page.getByTestId('song-speed').selectOption('0.5');
  await expect(page.getByTestId('song-practice-bpm')).toContainText('60 BPM');
  await expect(page.getByTestId('song-bpm')).toHaveValue('120');
  await page.getByTestId('song-meter').selectOption('2');
  await page.getByTestId('chart-bar-0').selectOption('I');
  await page.getByTestId('chart-bar-1').selectOption('IV');
  await page.getByTestId('drums-toggle').check();
  await page.getByTestId('song-seek').fill('0.5');
  await page.getByTestId('loop-a').click();
  await page.getByTestId('song-seek').fill('1.5');
  await page.getByTestId('loop-b').click();
  await page.getByTestId('song-play').click();
  await expect(page.getByTestId('song-speed')).toBeDisabled();
  await expect(page.getByTestId('song-position')).toContainText('预备拍');
  await expect(page.getByTestId('song-bar')).toContainText('第 2 小节', { timeout: 5000 });
  await expect.poll(() => page.evaluate(() => window.songProbe.kicks.length), { timeout: 7000 }).toBeGreaterThanOrEqual(2);
  const { clicks, kicks } = await page.evaluate(() => ({ clicks: window.songProbe.clicks, kicks: window.songProbe.kicks }));
  expect(clicks[1]! - clicks[0]!).toBeCloseTo(1, 4);
  expect(kicks[0]! - clicks[0]!).toBeCloseTo(3, 4);
  expect(kicks[1]! - kicks[0]!).toBeCloseTo(2, 4);
  await page.getByTestId('song-stop').click();
  await expect(page.getByTestId('song-speed')).toBeEnabled();
});

test('a failed slow block stops every stem and allows normal playback', async ({ page }) => {
  await importZip(page);
  await page.getByTestId('count-in').uncheck();
  await page.getByTestId('song-speed').selectOption('0.75');
  await page.evaluate(() => {
    const ctx = window.songProbe.contexts.at(-1)!;
    const create = ctx.createBuffer.bind(ctx);
    ctx.createBuffer = () => { ctx.createBuffer = create; throw new RangeError('Out of memory'); };
  });
  await page.getByTestId('song-play').click();
  await expect(page.getByTestId('song-speed-error')).toBeVisible();
  await expect(page.getByTestId('song-speed')).toHaveValue('1');
  await page.getByTestId('song-play').click();
  await expect(page.getByTestId('song-stop')).toBeVisible();
  expect(await page.evaluate(() => window.songProbe.stems.length)).toBe(6);
});

test('A–B loop, count-in and leaving the page release the audio', async ({ page }) => {
  await importZip(page);
  await page.getByTestId('song-seek').fill('1');
  await page.getByTestId('loop-a').click();
  await expect(page.getByTestId('loop-range')).toContainText('0:01');
  await page.getByTestId('song-play').click();
  await expect(page.getByTestId('song-position')).toContainText('预备拍');
  const looped = await page.evaluate(() => window.songProbe.stems.at(-1)!);
  expect(looped.offset).toBeCloseTo(1, 3);
  await page.evaluate(() => { window.location.hash = '#/chords'; });
  await expect.poll(() => page.evaluate(() => window.songProbe.contexts.every(context => context.state === 'closed'))).toBe(true);
});

test('a single own file is "my file", is honest about removing guitar, and delete asks first', async ({ page }) => {
  await page.goto('./#/songs');
  await page.getByTestId('songs-import').setInputFiles([
    { name: 'my band mix.wav', mimeType: 'audio/wav', buffer: Buffer.from(wav(3, 220)) },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }
  ]);
  await expect(page.getByTestId('song-name')).toHaveText('my band mix', { timeout: 20000 });
  await expect(page.getByTestId('song-own')).toBeVisible();
  await expect(page.getByTestId('song-attribution')).toHaveCount(0);
  await expect(page.getByTestId('songs-single-mix')).toBeVisible();
  await expect(page.getByTestId('mute-guitar-bass')).toBeDisabled();
  await expect(page.getByTestId('storage-used')).toContainText('1 首');

  page.once('dialog', dialog => void dialog.dismiss());
  await page.getByTestId('song-delete').click();
  await expect(page.getByTestId('song-item')).toHaveCount(1);
  page.once('dialog', dialog => void dialog.accept());
  await page.getByTestId('song-delete').click();
  await expect(page.getByTestId('song-item')).toHaveCount(0);
  await expect(page.getByTestId('song-name')).toHaveCount(0);
});

test('keeps version-2 attempts and recordings when the database adds the song tables', async ({ page }) => {
  await page.goto('./manifest.webmanifest');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    // Dexie stores version 2 as IndexedDB version 20 with the same stores the published app used.
    const request = indexedDB.open('gt-trainer', 20);
    request.onupgradeneeded = () => {
      const db = request.result;
      const attempts = db.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
      attempts.createIndex('runId', 'runId');
      attempts.createIndex('time', 'time');
      db.createObjectStore('recordings', { keyPath: 'id', autoIncrement: true }).createIndex('createdAt', 'createdAt');
      db.createObjectStore('recordingAudio', { keyPath: 'id' });
      db.createObjectStore('practiceLog', { keyPath: 'id' }).createIndex('completedAt', 'completedAt');
    };
    request.onsuccess = () => {
      const tx = request.result.transaction(['attempts', 'recordings', 'recordingAudio'], 'readwrite');
      const now = Date.now();
      for (let index = 0; index < 3; index++) {
        tx.objectStore('attempts').add({ runId: 'old', time: now - 1000 + index, note: 'E', expectedMidi: 52, questionType: 'mixed', input: 'tap', timed: false, outcome: 'correct', reactionMs: 900 });
      }
      tx.objectStore('recordings').add({ id: 1, name: 'Old take', kind: 'take', createdAt: now - 5000, seconds: 1, sampleRate: 22050, peakDb: -6, peaks: [0.5, 0.4], bytes: 44144 });
      tx.objectStore('recordingAudio').add({ id: 1, wav: new ArrayBuffer(44144) });
      tx.oncomplete = () => { request.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  }));
  await page.goto('./#/songs');
  await page.getByTestId('songs-import').setInputFiles({ name: 'take.wav', mimeType: 'audio/wav', buffer: Buffer.from(wav(3, 330)) });
  await expect(page.getByTestId('song-name')).toBeVisible({ timeout: 20000 });
  await page.goto('./');
  await expect(page.getByTestId('today-summary')).toContainText('作答 3 次');
  await page.goto('./#/studio');
  await expect(page.getByTestId('library-item')).toContainText('Old take');
});

test('built-in CC song: downloads on tap with retry, starts with guitars muted, credits NC licence, works offline, delete and reload', async ({ page }) => {
  let requests = 0;
  let failFirst = true;
  await page.route('**/stems/admiralbob-chardonnay-2007/*.mp3', async route => {
    requests++;
    if (failFirst) { failFirst = false; await route.abort('internetdisconnected'); return; }
    await route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from(wav(4, 220)) });
  });
  await page.goto('./#/songs');
  const item = page.locator('[data-testid="builtin-song"][data-id="admiralbob-chardonnay-2007"]');
  await expect(page.getByTestId('builtin-song')).toHaveCount(3);
  await expect(item.getByTestId('builtin-nc')).toBeVisible();
  await expect(item.getByRole('link', { name: 'CC BY-NC 3.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc/3.0/');
  await expect(item.getByRole('link', { name: /原页面|Original page/ })).toHaveAttribute('rel', 'noopener noreferrer');

  await item.getByTestId('builtin-load').click();
  await expect(item.getByTestId('builtin-failed')).toBeVisible();
  await expect(item).toHaveAttribute('data-stored', 'false');
  await item.getByTestId('builtin-load').click();
  await expect(page.getByTestId('song-name')).toHaveText('Chardonnay 2007 (A good year)', { timeout: 20000 });
  await expect(item).toHaveAttribute('data-stored', 'true');
  // Built-ins are kept apart from the user's own imports.
  await expect(page.getByTestId('song-item')).toHaveCount(0);

  const rows = page.getByTestId('stem-row');
  expect(await rows.evaluateAll(items => items.map(row => [row.getAttribute('data-role'), row.getAttribute('data-muted')]))).toEqual([
    ['bass', 'false'], ['drums', 'false'], ['guitar', 'true'], ['guitar', 'true']
  ]);
  await expect(page.getByTestId('song-bpm')).toHaveValue('105');
  await expect(page.getByTestId('song-offset')).toHaveValue('2.29');
  await expect(page.getByTestId('builtin-estimate')).toBeVisible();
  await expect(page.getByTestId('song-attribution')).toContainText('Admiral Bob feat. Mind Map That!');
  await expect(page.getByTestId('song-nc')).toBeVisible();

  // Mute guitar and bass together, then bring a guitar back on its own.
  await page.getByTestId('mute-guitar-bass').click();
  await expect(rows.nth(0)).toHaveAttribute('data-muted', 'true');
  await page.getByTestId('stem-mute-2').click();
  await expect(rows.nth(2)).toHaveAttribute('data-muted', 'false');

  await page.getByTestId('count-in').uncheck();
  await page.getByTestId('song-play').click();
  await expect.poll(() => page.evaluate(() => window.songProbe.stems.length)).toBe(4);
  await page.getByTestId('song-stop').click();

  // Offline: the saved copy opens without the network, and a second tap does not download again.
  const before = requests;
  await expect.poll(async () => (await storedSong(page))?.stems[2]?.muted).toBe(false);
  await page.unroute('**/stems/admiralbob-chardonnay-2007/*.mp3');
  await page.route('**/stems/**', route => route.abort('internetdisconnected'));
  await page.reload();
  await item.getByTestId('builtin-load').click();
  await expect(page.getByTestId('song-name')).toHaveText('Chardonnay 2007 (A good year)', { timeout: 20000 });
  await expect(rows.nth(2)).toHaveAttribute('data-muted', 'false');
  expect(requests).toBe(before);

  page.once('dialog', dialog => void dialog.accept());
  await item.getByTestId('builtin-delete').click();
  await expect(item).toHaveAttribute('data-stored', 'false');
  await expect(page.getByTestId('song-name')).toHaveCount(0);

  await page.unroute('**/stems/**');
  await page.route('**/stems/admiralbob-chardonnay-2007/*.mp3', route => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from(wav(4, 220)) }));
  await item.getByTestId('builtin-load').click();
  await expect(page.getByTestId('song-name')).toHaveText('Chardonnay 2007 (A good year)', { timeout: 20000 });
  await expect(rows.nth(2)).toHaveAttribute('data-muted', 'true');
});

test('built-in song: a failed library read before download shows a storage error, leaves no half-open state, and can be retried', async ({ page }) => {
  await page.addInitScript(() => {
    const flags = window as unknown as { failSongsRead?: boolean };
    for (const proto of [IDBIndex.prototype, IDBObjectStore.prototype] as unknown as Record<string, (...args: unknown[]) => unknown>[]) {
      for (const method of ['openCursor', 'getAll']) {
        const original = proto[method]!;
        proto[method] = function (this: IDBIndex | IDBObjectStore, ...args: unknown[]) {
          const store = 'objectStore' in this ? this.objectStore.name : this.name;
          if (flags.failSongsRead && store === 'songs') throw new DOMException('read failed', 'UnknownError');
          return original.apply(this, args);
        };
      }
    }
  });
  let requests = 0;
  await page.route('**/stems/admiralbob-vocalist-sting-operation/*.mp3', route => { requests++; return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from(wav(3, 330)) }); });
  await page.goto('./#/songs');
  const item = page.locator('[data-testid="builtin-song"][data-id="admiralbob-vocalist-sting-operation"]');
  // The source page only says "key of A": the card must not present a verified major/minor mode.
  await expect(item.getByTestId('builtin-meta')).toContainText('A 调（来源未注明调式）');
  await expect(item.getByTestId('builtin-meta')).not.toContainText('大调');

  await page.evaluate(() => { (window as unknown as { failSongsRead?: boolean }).failSongsRead = true; });
  await item.getByTestId('builtin-load').click();
  await expect(page.getByTestId('songs-error')).toBeVisible();
  await expect(page.getByTestId('builtin-progress')).toHaveCount(0);
  await expect(page.getByTestId('song-name')).toHaveCount(0);
  await expect(item).toHaveAttribute('data-stored', 'false');
  await expect(item.getByTestId('builtin-load')).toBeEnabled();
  expect(requests).toBe(0);

  await page.evaluate(() => { (window as unknown as { failSongsRead?: boolean }).failSongsRead = false; });
  await item.getByTestId('builtin-load').click();
  await expect(page.getByTestId('song-name')).toHaveText('Vocalist Sting Operation', { timeout: 20000 });
  await expect(page.getByTestId('songs-error')).toHaveCount(0);
  await expect(page.getByTestId('builtin-mode-note')).toContainText('不代表已核实的歌曲调式');
});

test('switching built-in songs lets go of the previous song’s decoded audio before decoding the next', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'needs a forced GC through CDP');
  const cdp = await context.newCDPSession(page);
  await page.exposeFunction('forceGc', () => cdp.send('HeapProfiler.collectGarbage'));
  await page.addInitScript(() => {
    const probe = { refs: [] as { ref: WeakRef<AudioBuffer>; duration: number }[], oldAlive: -1 };
    (window as unknown as { gcProbe: typeof probe }).gcProbe = probe;
    const decode = OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData = async function (this: OfflineAudioContext, data: ArrayBuffer) {
      const buffer = await decode.call(this, data);
      // At the first stem of the second song, count how many of the first song's buffers are still reachable.
      if (Math.round(buffer.duration) === 3 && probe.oldAlive < 0) {
        await (window as unknown as { forceGc: () => Promise<void> }).forceGc();
        probe.oldAlive = probe.refs.filter(item => item.duration > 5 && item.ref.deref()).length;
      }
      probe.refs.push({ ref: new WeakRef(buffer), duration: buffer.duration });
      return buffer;
    };
  });
  await page.route('**/stems/admiralbob-chardonnay-2007/*.mp3', route => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from(wav(6, 220)) }));
  await page.route('**/stems/admiralbob-vocalist-sting-operation/*.mp3', route => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from(wav(3, 330)) }));
  await page.goto('./#/songs');
  await page.locator('[data-testid="builtin-song"][data-id="admiralbob-chardonnay-2007"]').getByTestId('builtin-load').click();
  await expect(page.getByTestId('song-name')).toHaveText('Chardonnay 2007 (A good year)', { timeout: 20000 });
  await page.getByTestId('count-in').uncheck();
  await page.getByTestId('song-play').click();
  await expect.poll(() => page.evaluate(() => window.songProbe.stems.length)).toBe(4);
  await page.getByTestId('song-stop').click();
  await page.locator('[data-testid="builtin-song"][data-id="admiralbob-vocalist-sting-operation"]').getByTestId('builtin-load').click();
  await expect(page.getByTestId('song-name')).toHaveText('Vocalist Sting Operation', { timeout: 20000 });
  expect(await page.evaluate(() => (window as unknown as { gcProbe: { oldAlive: number } }).gcProbe.oldAlive)).toBe(0);
});