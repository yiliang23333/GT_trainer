import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    jamAudio: { contexts: AudioContext[]; sources: number };
    jamFrames: { frame: number; data: Float32Array; band: Float32Array }[];
  }
}

/** Records every AudioContext and every scheduled oscillator start, so tests can tell when sound is produced or released. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.jamAudio = { contexts: [], sources: 0 };
    class Tracked extends Original {
      constructor(options?: AudioContextOptions) { super(options); window.jamAudio.contexts.push(this); }
    }
    window.AudioContext = Tracked;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, ...args: Parameters<OscillatorNode['start']>) {
      if (this.context instanceof Tracked) window.jamAudio.sources++;
      return start.apply(this, args);
    };
  });
});

const live = (page: Page) => page.evaluate(() => window.jamAudio.contexts.filter(context => context.state !== 'closed').length);
const sources = (page: Page) => page.evaluate(() => window.jamAudio.sources);

test('nothing plays until start; start, change preset while playing and stop without stacking', async ({ page }) => {
  await page.goto('./#/jam');
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'false');
  await expect(page.getByTestId('jam-current')).toHaveAttribute('data-symbol', 'Am');
  expect(await page.evaluate(() => window.jamAudio.contexts.length)).toBe(0);

  await page.getByTestId('jam-start').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => Number(await page.getByTestId('jam-status').getAttribute('data-bar')), { timeout: 10000 }).toBeGreaterThan(0);
  expect(await sources(page)).toBeGreaterThan(0);

  await page.getByTestId('jam-presets').locator('[data-preset="metal-e-phrygian"]').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => page.getByTestId('jam-current').getAttribute('data-symbol'), { timeout: 10000 }).toMatch(/^E|^F/);
  expect(await page.evaluate(() => window.jamAudio.contexts.length)).toBe(1);

  await page.getByTestId('jam-stop').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'false');
  const after = await sources(page);
  await page.waitForTimeout(600);
  expect(await sources(page)).toBe(after);

  // Restarting reuses the same context and still schedules a single stream of events.
  await page.getByTestId('jam-start').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  expect(await page.evaluate(() => window.jamAudio.contexts.length)).toBe(1);
  await page.getByTestId('jam-stop').click();
});

test('leaving the Jam page while playing closes the audio and stops scheduling', async ({ page }) => {
  await page.goto('./#/jam');
  await page.getByTestId('jam-start').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  expect(await live(page)).toBe(1);
  await page.evaluate(() => { window.location.hash = '#/scales'; });
  await expect(page.getByTestId('jam-status')).toHaveCount(0);
  await expect.poll(() => live(page)).toBe(0);
  const count = await sources(page);
  await page.waitForTimeout(500);
  expect(await sources(page)).toBe(count);
});

test('a phrase opens Jam with its key and links back to the same phrase', async ({ page }) => {
  await page.goto('./#/phrases');
  const scale = await page.getByTestId('phrase-scale').textContent();
  const title = await page.getByTestId('phrase-card').locator('h2, h3').first().textContent();
  await page.getByTestId('phrase-jam').click();
  await expect(page).toHaveURL(/#\/jam\?phrase=/);
  await expect(page.getByTestId('jam-phrase-banner')).toBeVisible();
  await expect(page.getByTestId('jam-current')).not.toHaveAttribute('data-symbol', '');
  expect(await page.getByTestId('jam-status').getAttribute('data-playing')).toBe('false');
  await page.getByTestId('jam-back-phrase').click();
  await expect(page).toHaveURL(/#\/phrases\?id=.*step=apply/);
  await expect(page.getByTestId('phrase-scale')).toHaveText(scale ?? '');
  await expect(page.getByTestId('phrase-card').locator('h2, h3').first()).toHaveText(title ?? '');
});

test('a custom progression is saved on this device, survives reload and is deleted only after confirming', async ({ page }) => {
  await page.goto('./#/jam?preset=c-major-a-minor');
  await page.getByTestId('jam-editor').locator('summary').click();
  await page.getByTestId('jam-bar-0').selectOption('ii');
  await expect(page.getByTestId('jam-current')).toHaveAttribute('data-symbol', 'Dm');
  await page.getByTestId('jam-add-bar').click();
  await page.getByTestId('jam-name').fill('My ii loop');
  await page.getByTestId('jam-save').click();
  await expect(page.getByTestId('jam-save-state')).toHaveAttribute('data-ok', 'true');

  await page.reload();
  await page.getByTestId('jam-editor').locator('summary').click();
  const item = page.getByTestId('jam-saved').locator('li[data-name="My ii loop"]');
  await expect(item).toBeVisible();
  await page.getByTestId('jam-presets').locator('[data-preset="blues-a-shuffle"]').click();
  await item.getByTestId('jam-load').click();
  await expect(page.getByTestId('jam-title')).toHaveText('My ii loop');
  await expect(page.getByTestId('jam-bars').locator('li')).toHaveCount(5);
  await expect(page.getByTestId('jam-current')).toHaveAttribute('data-symbol', 'Dm');

  await item.getByTestId('jam-delete').click();
  await page.getByRole('button', { name: /取消|Cancel/ }).click();
  await expect(item).toBeVisible();
  await item.getByTestId('jam-delete').click();
  await page.getByTestId('jam-delete-yes').click();
  await expect(item).toHaveCount(0);
  await page.reload();
  await page.getByTestId('jam-editor').locator('summary').click();
  await expect(page.getByTestId('jam-saved').locator('li[data-name="My ii loop"]')).toHaveCount(0);
});

test('reference song cards only link out to allow-listed https pages in a new tab', async ({ page }) => {
  await page.goto('./#/jam?preset=blues-a-shuffle');
  const cards = page.getByTestId('jam-song');
  expect(await cards.count()).toBeGreaterThanOrEqual(3);
  const links = await page.getByTestId('jam-songs').locator('a').evaluateAll(anchors => anchors.map(anchor => ({
    href: anchor.getAttribute('href') ?? '', target: anchor.getAttribute('target'), rel: anchor.getAttribute('rel')
  })));
  expect(links.length).toBeGreaterThan(6);
  for (const link of links) {
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(new URL(link.href).protocol).toBe('https:');
    expect(['en.wikipedia.org', 'www.hooktheory.com', 'www.youtube.com', 'open.spotify.com', 'music.apple.com']).toContain(new URL(link.href).host);
  }
});

test('Studio device check reports a stereo interface and spots a guitar on the left input only', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      destination.channelCount = 2;
      const merger = context.createChannelMerger(2);
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      gain.gain.value = 0.3;
      oscillator.frequency.value = 196;
      oscillator.connect(gain).connect(merger, 0, 0);
      merger.connect(destination);
      oscillator.start();
      const track = destination.stream.getAudioTracks()[0]!;
      const settings = track.getSettings.bind(track);
      Object.defineProperty(track, 'label', { value: 'Yizu PreSonus test interface' });
      track.getSettings = () => ({ ...settings(), channelCount: 2, echoCancellation: false, noiseSuppression: false, autoGainControl: false });
      return destination.stream;
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => { (window as unknown as { copiedReport?: string }).copiedReport = text; } }
    });
  });
  await page.goto('./#/studio');
  await page.getByRole('button', { name: /开启输入|Open input/ }).click();
  await page.getByTestId('device-check').locator('summary').click();
  await expect(page.getByTestId('device-name')).toHaveText('Yizu PreSonus test interface');
  await expect(page.getByTestId('device-channels')).toHaveText('2');
  await expect(page.getByTestId('device-processing-ok')).toBeVisible();
  await expect(page.getByTestId('device-latency')).toContainText('ms');
  await expect(page.getByTestId('device-side-hint')).toHaveAttribute('data-side', 'left', { timeout: 10000 });
  await page.getByTestId('device-use-side').click();
  await expect(page.locator('select').filter({ has: page.locator('option[value="mix"]') })).toHaveValue('1');
  await expect(page.getByTestId('device-side-hint')).toHaveCount(0);
  await page.getByTestId('device-copy').click();
  await expect(page.getByTestId('device-copy-state')).toBeVisible();
  const copied = await page.evaluate(() => (window as unknown as { copiedReport?: string }).copiedReport ?? '');
  expect(copied).toContain('Device: Audio input');
  expect(copied).toContain('Channels: 2');
  expect(copied).not.toContain('Yizu');
  expect(copied).not.toContain('PreSonus');
});

test('records a dry guitar take over the backing into the local library', async ({ page }) => {
  test.setTimeout(60000);
  await page.addInitScript(() => {
    window.jamFrames = [];
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
        super(...args);
        this.port.addEventListener('message', event => window.jamFrames.push(event.data));
      }
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const oscillator = context.createOscillator();
      oscillator.frequency.value = 220;
      oscillator.connect(destination);
      oscillator.start();
      return destination.stream;
    };
  });
  await page.goto('./#/jam');
  await page.getByTestId('jam-start').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  await page.getByTestId('jam-record').locator('summary').click();
  await expect(page.getByTestId('jam-rec')).toBeDisabled();
  await page.getByTestId('jam-open-input').click();
  await expect(page.getByTestId('jam-rec')).toBeEnabled();
  await page.getByTestId('jam-rec').click();
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-bar', '1', { timeout: 10000 });
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-bar', '2', { timeout: 10000 });
  await page.getByTestId('jam-rec-stop').click();
  await expect(page.getByTestId('jam-take-save')).toHaveAttribute('data-state', 'saved', { timeout: 10000 });
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  await page.getByTestId('jam-stop').click();
  await expect(page.getByTestId('jam-mix')).toBeVisible();
  const signals = await page.evaluate(async () => {
    const read = async (id: string) => {
      const link = document.querySelector<HTMLAnchorElement>(`[data-testid="${id}"]`)!;
      const wav = await (await fetch(link.href)).arrayBuffer();
      return { mono: new DataView(wav).getUint16(22, true), samples: new Int16Array(wav, 44) };
    };
    const solo = await read('jam-solo');
    const mix = await read('jam-mix');
    let bandEnergy = 0;
    const recovered = Float32Array.from(mix.samples, (s, i) => (2 * s - solo.samples[i]!) / 32768);
    for (const sample of recovered) bandEnergy += sample ** 2;
    const matching = window.jamFrames.some(({ band, data }) =>
      band.length >= 512 && band.subarray(0, 512).some(s => Math.abs(s) > 0.05) && data.some(s => Math.abs(s) > 0.1) &&
      recovered.some((s, i) => Math.abs(s - band[0]!) < 0.0001 &&
        band.subarray(0, 512).every((v, j) => Math.abs(v - recovered[i + j]!) < 0.0001 &&
          Math.abs(data[j]! - solo.samples[i + j]! / 32768) < 0.0001)));
    const stored = await new Promise<ArrayBuffer[]>((resolve, reject) => {
      const request = indexedDB.open('gt-trainer');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const rows = request.result.transaction('recordingAudio').objectStore('recordingAudio').getAll();
        request.result.close();
        rows.onerror = () => reject(rows.error);
        rows.onsuccess = () => resolve(rows.result.map(row => row.wav));
      };
    });
    const preserved = stored.length === 1 && stored[0]!.byteLength === solo.samples.byteLength + 44 &&
      new Int16Array(stored[0]!, 44).every((sample, i) => sample === solo.samples[i]);
    return { mono: [solo.mono, mix.mono], frames: solo.samples.length, mixFrames: mix.samples.length,
      matching, preserved, bandRms: Math.sqrt(bandEnergy / solo.samples.length) };
  });
  expect(signals.mono).toEqual([1, 1]);
  expect(signals.frames).toBe(signals.mixFrames);
  expect(signals.bandRms).toBeGreaterThan(0.001);
  expect(signals.matching).toBe(true);
  expect(signals.preserved).toBe(true);
  for (const name of ['solo', 'mix']) {
    const downloading = page.waitForEvent('download');
    await page.getByTestId(`jam-${name}`).click();
    expect((await downloading).suggestedFilename()).toBe(name === 'solo' ? 'gt-solo.wav' : 'gt-jam.wav');
  }
  await page.evaluate(() => { window.location.hash = '#/studio'; });
  await expect(page.getByTestId('library-item').first()).toBeVisible();
});

const shownSongs = (page: Page) => page.getByTestId('jam-songs').getByTestId('jam-song');

test('reference songs follow the chords actually on screen, not the preset they came from', async ({ page }) => {
  await page.goto('./#/jam?preset=c-major-a-minor');
  await expect(page.getByTestId('jam-songs-summary')).toHaveAttribute('data-chords', 'Am F C G');
  const letItBe = page.getByTestId('jam-song-matches').locator('[data-song="let-it-be"]');
  await expect(letItBe).toHaveAttribute('data-tier', 'rotation');
  await expect(letItBe.getByTestId('jam-song-why')).toContainText(/I–V–vi–IV|I-V-vi-IV/);

  // Editing a bar turns the source into a custom progression; the list must be recomputed, never fall back to all songs.
  await page.getByTestId('jam-editor').locator('summary').click();
  await page.getByTestId('jam-bar-0').selectOption('ii');
  await expect(page.getByTestId('jam-songs-summary')).toHaveAttribute('data-chords', 'Dm F C G');
  await expect(page.getByTestId('jam-song-library')).toHaveCount(0);
  expect(await shownSongs(page).count()).toBeLessThan(22);
  await expect(page.getByTestId('jam-song-matches').locator('[data-song="let-it-be"][data-tier="rotation"]')).toHaveCount(0);

  await page.getByTestId('jam-bar-0').selectOption('vi');
  await expect(page.getByTestId('jam-song-matches').locator('[data-song="let-it-be"]')).toHaveAttribute('data-tier', 'rotation');

  // Browsing the whole library is a separate, explicit action.
  await page.getByTestId('jam-songs-all').click();
  await expect(page.getByTestId('jam-songs-all')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('jam-song-library').getByTestId('jam-song')).toHaveCount(22);
});

test('recommendation wording never claims more than the evidence: form-only blues, segments and triad skeletons', async ({ page }) => {
  // Twelve-bar blues songs are only verified as a form, so they sit in their own section, never as the same progression.
  await page.goto('./#/jam?preset=blues-a-shuffle');
  const form = page.getByTestId('jam-song-form');
  await expect(form.locator('[data-song="pride-and-joy"]')).toHaveAttribute('data-tier', 'form');
  await expect(form.locator('[data-song="red-house"]')).toHaveAttribute('data-kind', 'form');
  await expect(page.getByTestId('jam-songs').locator('[data-song="pride-and-joy"][data-tier="exact"], [data-song="pride-and-joy"][data-tier="rotation"]')).toHaveCount(0);
  await expect(form.locator('[data-song="pride-and-joy"]')).not.toContainText(/相同的级数顺序|same degree order/i);

  // After an edit, the static song notes must not contradict the live reason (e.g. “same chords, different order”).
  await page.goto('./#/jam?preset=c-major-a-minor');
  await page.reload();
  await page.getByTestId('jam-editor').locator('summary').click();
  await page.getByTestId('jam-bar-0').selectOption('ii');
  await expect(page.getByTestId('jam-songs-summary')).toHaveAttribute('data-chords', 'Dm F C G');
  const letItBe = page.getByTestId('jam-songs').locator('[data-song="let-it-be"]').first();
  await expect(letItBe).toHaveAttribute('data-tier', 'segment');
  await expect(letItBe).not.toContainText(/顺序不同|different order|本预设|this preset/i);
  await expect(letItBe.getByTestId('jam-song-pitch')).not.toContainText(/同调|same key/i);

  // Triads against a seventh-chord ii–V–I are only a skeleton match, and the separator renders cleanly.
  await page.goto('./#/jam?preset=jazz-ii-v-i');
  await page.reload();
  await page.getByTestId('jam-settings').locator('summary').click();
  await page.getByTestId('jam-voicing').selectOption('triad');
  await expect(page.getByTestId('jam-songs-summary')).toHaveAttribute('data-chords', /^Dm G C/);
  const why = page.getByTestId('jam-song-matches').getByTestId('jam-song-why').first();
  await expect(why).not.toContainText('Â');
  await expect(why).toContainText(/骨架|skeleton/i);
  await expect(why).not.toContainText(/相同进行|same progression/i);
});

test('a ii–V–I puts the jazz cadence references first, in any key', async ({ page }) => {
  await page.goto('./#/jam?preset=jazz-ii-v-i');
  const first = page.getByTestId('jam-song-matches').getByTestId('jam-song').first();
  await expect(first).toHaveAttribute('data-song', /autumn-leaves|tune-up/);
  const before = await page.getByTestId('jam-song-matches').getByTestId('jam-song').evaluateAll(cards => cards.map(card => card.getAttribute('data-song')));
  await page.getByTestId('jam-settings').locator('summary').click();
  await page.getByTestId('jam-tonic').selectOption('F');
  await expect(page.getByTestId('jam-songs-summary')).toHaveAttribute('data-chords', /^Gm7 C7 Fmaj7/);
  const after = await page.getByTestId('jam-song-matches').getByTestId('jam-song').evaluateAll(cards => cards.map(card => card.getAttribute('data-song')));
  expect(after).toEqual(before);
});

test('a phrase lesson goes listen → slow → Jam at the slow tempo, returns to the same step and remembers progress', async ({ page }) => {
  await page.goto('./#/phrases');
  await page.getByTestId('phrase-part-2').click();
  await page.getByRole('button', { name: /^(爵士|Jazz)$/ }).click();
  const card = page.getByTestId('phrase-card');
  const id = await card.getAttribute('data-phrase');
  expect(id).toMatch(/^jazz-/);
  await expect(page).toHaveURL(new RegExp(`#/phrases\\?id=${id}&step=listen`));
  await page.getByTestId('phrase-next-step').click();
  await expect(card).toHaveAttribute('data-step', 'slow');
  // A tempo the user picks (not only the suggested default) must survive Jam → back → reload.
  await page.getByTestId('phrase-tempo').evaluate((input: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, '56');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const tempo = '56';
  await expect(page.getByTestId('phrase-tempo')).toHaveValue(tempo);
  await page.getByTestId('phrase-next-step').click();
  await expect(card).toHaveAttribute('data-step', 'apply');
  await expect(page.getByTestId('phrase-tempo')).toHaveValue(tempo);
  await page.getByTestId('phrase-jam').click();
  await expect(page).toHaveURL(new RegExp(`#/jam\\?phrase=${id}&bpm=${tempo}`));
  await expect(page.getByTestId('jam-bpm')).toHaveValue(tempo);
  await expect(page.getByTestId('jam-back-phrase')).toHaveAttribute('href', new RegExp(`step=apply&bpm=${tempo}`));
  await page.getByTestId('jam-back-phrase').click();
  await expect(card).toHaveAttribute('data-phrase', id!);
  await expect(card).toHaveAttribute('data-step', 'apply');
  await expect(page.getByTestId('phrase-tempo')).toHaveValue(tempo);
  await expect(page.getByTestId('phrase-jam')).toHaveAttribute('href', new RegExp(`bpm=${tempo}`));
  await page.getByTestId('phrase-practised').click();
  await expect(page.getByTestId('phrase-practised')).toHaveAttribute('aria-pressed', 'true');

  await page.goto('./#/phrases');
  await page.reload();
  await expect(card).toHaveAttribute('data-phrase', id!);
  await expect(card).toHaveAttribute('data-step', 'apply');
  await expect(page.getByTestId('phrase-tempo')).toHaveValue(tempo);
  await expect(page.getByTestId('phrase-practised')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`[data-testid="phrase-lesson"][data-phrase="${id}"] .icon`)).toHaveCount(1);
});

test('switching to slow practice while the demo plays stops every scheduled note instead of playing on at the old tempo', async ({ page }) => {
  type Voice = { when: number; ended: boolean; cut: boolean };
  type Probe = { voices: Voice[] };
  await page.addInitScript(() => {
    const w = window as unknown as { __osc: Probe };
    w.__osc = { voices: [] };
    const start = OscillatorNode.prototype.start;
    const stop = OscillatorNode.prototype.stop;
    const meta = new WeakMap<OscillatorNode, Voice>();
    OscillatorNode.prototype.start = function (this: OscillatorNode, ...args: [number?]) {
      const voice: Voice = { when: args[0] ?? 0, ended: false, cut: false };
      meta.set(this, voice);
      w.__osc.voices.push(voice);
      this.addEventListener('ended', () => { voice.ended = true; });
      return start.apply(this, args);
    };
    // A no-argument stop() silences the voice immediately; the scheduled stop(end) passes a time.
    OscillatorNode.prototype.stop = function (this: OscillatorNode, ...args: [number?]) {
      const voice = meta.get(this);
      if (voice && args.length === 0 && !voice.ended) voice.cut = true;
      return stop.apply(this, args);
    };
  });
  await page.goto('./#/phrases?id=jazz-ii-v-i-guide-tones&step=listen');
  const card = page.getByTestId('phrase-card');
  await expect(card).toHaveAttribute('data-step', 'listen');
  const written = await page.getByTestId('phrase-tempo').inputValue();
  await page.getByTestId('phrase-play').click();
  await expect(page.getByTestId('phrase-stop')).toBeEnabled();
  const before = await page.evaluate(() => {
    const w = window as unknown as { __osc: Probe };
    return { started: w.__osc.voices.length, pendingFuture: w.__osc.voices.filter((v) => !v.ended).length };
  });
  expect(before.started).toBeGreaterThan(1);
  // Several notes are still waiting at the old tempo, so the check below is meaningful.
  expect(before.pendingFuture).toBeGreaterThan(1);

  await page.getByTestId('phrase-step-slow').click();
  await expect(card).toHaveAttribute('data-step', 'slow');
  await expect(page.getByTestId('phrase-stop')).toBeDisabled();
  await expect(page.getByTestId('phrase-play')).toHaveText(/(播放|Play)$/);
  expect(await page.getByTestId('phrase-tempo').inputValue()).not.toBe(written);
  // Every voice scheduled at the old tempo is either already finished or cut immediately; none is left to sound,
  // and nothing new is scheduled.
  const after = await page.evaluate(() => (window as unknown as { __osc: Probe }).__osc.voices.map((v) => ({ ...v })));
  expect(after.length).toBe(before.started);
  const survivors = after.filter((v) => !v.ended && !v.cut);
  expect(survivors).toEqual([]);
  expect(after.filter((v) => v.cut).length).toBeGreaterThanOrEqual(before.pendingFuture - 1);
  await expect(page.getByTestId('phrase-score-tempo')).toContainText(written);
});