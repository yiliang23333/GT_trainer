import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    jamAudio: { contexts: AudioContext[]; sources: number };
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
  await page.addInitScript(() => {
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
  await page.waitForTimeout(900);
  await page.getByTestId('jam-rec-stop').click();
  await expect(page.getByTestId('jam-take-save')).toHaveAttribute('data-state', 'saved', { timeout: 10000 });
  await expect(page.getByTestId('jam-status')).toHaveAttribute('data-playing', 'true');
  await page.getByTestId('jam-stop').click();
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
  const tempo = await page.getByTestId('phrase-tempo').inputValue();
  await page.getByTestId('phrase-next-step').click();
  await expect(card).toHaveAttribute('data-step', 'apply');
  await page.getByTestId('phrase-jam').click();
  await expect(page).toHaveURL(new RegExp(`#/jam\\?phrase=${id}&bpm=${tempo}`));
  await expect(page.getByTestId('jam-bpm')).toHaveValue(tempo);
  await page.getByTestId('jam-back-phrase').click();
  await expect(card).toHaveAttribute('data-phrase', id!);
  await expect(card).toHaveAttribute('data-step', 'apply');
  await page.getByTestId('phrase-practised').click();
  await expect(page.getByTestId('phrase-practised')).toHaveAttribute('aria-pressed', 'true');

  await page.goto('./#/phrases');
  await page.reload();
  await expect(card).toHaveAttribute('data-phrase', id!);
  await expect(card).toHaveAttribute('data-step', 'apply');
  await expect(page.getByTestId('phrase-practised')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`[data-testid="phrase-lesson"][data-phrase="${id}"] .icon`)).toHaveCount(1);
});