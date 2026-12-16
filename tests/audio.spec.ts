import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

declare global {
  interface Window {
    fakeAudio: { requests: (string | null)[]; masterValues: number[]; targets: number[] };
  }
}

/**
 * Two fake inputs: only the "PreSonus" interface carries a guitar tone (A2), the built-in mic is silent,
 * so the tuner can only show A2 if detection really uses the selected device. A sessionStorage flag can
 * make the remembered interface disappear to exercise the fallback.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.fakeAudio = { requests: [], masterValues: [], targets: [] };
    const devices = [
      { deviceId: 'builtin', groupId: 'a', kind: 'audioinput', label: 'MacBook Pro Microphone' },
      { deviceId: 'presonus', groupId: 'b', kind: 'audioinput', label: 'PreSonus USB Interface' }
    ];
    const missing = () => sessionStorage.getItem('unplugged') === '1';
    navigator.mediaDevices.enumerateDevices = async () => devices
      .filter(device => !(missing() && device.deviceId === 'presonus'))
      .map(device => ({ ...device, toJSON: () => device }) as MediaDeviceInfo);
    navigator.mediaDevices.getUserMedia = async constraints => {
      const audio = constraints?.audio;
      const exact = typeof audio === 'object' && audio && typeof audio.deviceId === 'object' && audio.deviceId && 'exact' in audio.deviceId ? String(audio.deviceId.exact) : null;
      window.fakeAudio.requests.push(exact);
      if (exact && (exact !== 'presonus' || missing())) throw new DOMException('gone', 'OverconstrainedError');
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const gain = context.createGain();
      gain.gain.value = exact === 'presonus' ? 0.3 : 0;
      const oscillator = context.createOscillator();
      oscillator.frequency.value = 110;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      return destination.stream;
    };
    // Observe the master output: the gain node connected to each context's destination.
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode && this instanceof GainNode) window.fakeAudio.masterValues.push(Math.round(this.gain.value * 1000) / 1000);
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
    const target = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (this: AudioParam, value: number, start: number, constant: number) {
      window.fakeAudio.targets.push(value);
      return target.call(this, value, start, constant);
    };
  });
});

const openMore = async (page: Page) => {
  const more = page.getByTestId('audio-more');
  if (!(await more.evaluate(element => (element as HTMLDetailsElement).open))) await more.locator(':scope > summary').click();
};

test('the selected interface is used for detection on every page, remembered, and falls back with a notice', async ({ page }) => {
  await page.goto('./#/fretboard');
  await page.getByTestId('audio-input-on').click();
  await expect(page.getByTestId('audio-input')).toHaveAttribute('data-state', 'running');
  await openMore(page);
  await page.getByTestId('audio-device').selectOption('presonus');
  await expect(page.getByTestId('tuner-note')).toHaveText('A2');
  expect(await page.evaluate(() => window.fakeAudio.requests.at(-1))).toBe('presonus');

  // Another practice page keeps the same input open; coming back still detects from it.
  await page.evaluate(() => { window.location.hash = '#/scales'; });
  await expect(page.getByTestId('audio-input')).toHaveAttribute('data-state', 'running');
  await page.evaluate(() => { window.location.hash = '#/fretboard'; });
  await expect(page.getByTestId('tuner-note')).toHaveText('A2');
  const requests = await page.evaluate(() => window.fakeAudio.requests.length);

  await page.reload();
  await expect(page.getByTestId('audio-input')).not.toHaveAttribute('data-state', 'running');
  expect(await page.evaluate(() => window.fakeAudio.requests.length)).toBe(0);
  await page.getByTestId('audio-input-on').click();
  await expect(page.getByTestId('tuner-note')).toHaveText('A2');
  expect(await page.evaluate(() => window.fakeAudio.requests)).toEqual(['presonus']);
  expect(requests).toBe(2);

  await page.evaluate(() => sessionStorage.setItem('unplugged', '1'));
  await page.reload();
  await page.getByTestId('audio-input-on').click();
  await expect(page.getByTestId('audio-input')).toHaveAttribute('data-state', 'running');
  await expect(page.getByTestId('audio-fallback')).toBeVisible();
  expect(await page.evaluate(() => window.fakeAudio.requests)).toEqual(['presonus', null]);
});

test('master volume persists, applies to new and playing outputs, and mute silences them', async ({ page }) => {
  await page.goto('./#/jam');
  await page.getByTestId('master-volume').fill('0.4');
  await expect(page.getByTestId('master-value')).toHaveText('40%');
  await page.getByTestId('jam-start').click();
  await expect.poll(() => page.evaluate(() => window.fakeAudio.masterValues.filter((v) => v > 0))).toContain(0.4);
  await page.getByTestId('master-mute').click();
  await expect.poll(() => page.evaluate(() => window.fakeAudio.targets)).toContain(0);
  await page.getByTestId('master-mute').click();
  await page.getByTestId('jam-stop').click();

  await page.reload();
  await expect(page.getByTestId('master-volume')).toHaveValue('0.4');
  await expect(page.getByTestId('master-mute')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('jam-start').click();
  await expect.poll(() => page.evaluate(() => window.fakeAudio.masterValues.filter((v) => v > 0))).toEqual([0.4]);
  await page.getByTestId('jam-stop').click();
});

test('maps a ValhallaDelay clipboard preset without applying it until chosen', async ({ page }) => {
  await page.goto('./#/fretboard');
  await openMore(page);
  const exchange = page.getByTestId('global-amp-exchange');
  await exchange.locator('summary').first().click();
  const paste = page.getByTestId('global-amp-exchange-xml');
  const parse = page.getByTestId('global-amp-exchange-parse');
  await paste.fill('<ValhallaDelay pluginVersion="1.8.2" presetName="My eighth" Mix="0.35" Feedback="0.98" DelayL_Ms="0.4" Mode="0.7"/>');
  await parse.click();
  await expect(exchange).toContainText('DelayL_Ms');
  await expect(page.getByTestId('global-amp-fx-delay')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('global-amp-draft-card-delay').locator('summary').click();
  await expect(page.locator('#global-amp-draft-delay-time')).toHaveValue('380');
  await page.locator('#global-amp-draft-delay-time').fill('430');
  await page.getByTestId('global-amp-exchange-confirm').click();
  await expect(page.getByTestId('global-amp-exchange-saved')).toContainText('My eighth');
  const select = page.getByTestId('global-amp-preset');
  await expect(select).toHaveValue('classic-rock');
  await select.selectOption({ label: 'My eighth' });
  await expect(page.getByTestId('global-amp-fx-delay')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#global-amp-delay-feedback')).toHaveValue('0.85');
  await expect(page.locator('#global-amp-delay-mix')).toHaveValue('0.35');
  await expect(page.locator('#global-amp-delay-time')).toHaveValue('430');
  await parse.click();
  await expect(page.getByTestId('global-amp-exchange-confirm')).toBeDisabled();
  await paste.fill('<ValhallaDelay pluginVersion="1.8.2" Mix="5"/>');
  await parse.click();
  await expect(page.getByTestId('global-amp-exchange-error')).toBeVisible();
  await page.getByTestId('global-amp-exchange-file').setInputFiles({ name: 'old.cst', mimeType: 'application/octet-stream', buffer: Buffer.from('not a preset') });
  await expect(page.getByTestId('global-amp-exchange-error')).toContainText('Logic');
  const download = page.waitForEvent('download');
  await page.getByTestId('global-amp-exchange-download').click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(file.amp.delay).toEqual({ on: true, time: 430, feedback: 0.85, mix: 0.35 });
  expect(Object.keys(file).sort()).toEqual(['amp', 'format', 'name', 'order', 'version']);
  expect(await page.evaluate(() => window.fakeAudio.requests)).toEqual([]);
});

test('an amp preset can be tweaked, shows it was modified, restores, and is remembered', async ({ page }) => {
  await page.goto('./#/fretboard');
  await openMore(page);
  await page.getByTestId('global-amp-preset').selectOption('classic-rock');
  await expect(page.locator('#global-amp-drive')).toHaveValue('6');
  await expect(page.getByTestId('global-amp-modified')).toHaveCount(0);
  await page.locator('#global-amp-drive').fill('9');
  await expect(page.getByTestId('global-amp-modified')).toBeVisible();
  await page.getByTestId('global-amp-restore').click();
  await expect(page.locator('#global-amp-drive')).toHaveValue('6');
  await expect(page.getByTestId('global-amp-modified')).toHaveCount(0);

  await page.locator('#global-amp-drive').fill('8.5');
  await page.reload();
  await openMore(page);
  await expect(page.getByTestId('global-amp-preset')).toHaveValue('classic-rock');
  await expect(page.locator('#global-amp-drive')).toHaveValue('8.5');
  await expect(page.getByTestId('global-amp-modified')).toBeVisible();
});

test('effects switch on and off individually, a full-chain preset is saved, reused after reload, and detection stays dry', async ({ page }) => {
  await page.goto('./#/fretboard');
  await openMore(page);
  await page.getByTestId('global-amp-preset').selectOption('high-gain');
  await page.getByTestId('global-amp-cab-closed').click();
  await page.getByTestId('global-amp-fx-gate').click();
  await page.getByTestId('global-amp-card-gate').locator('summary').click();
  await page.locator('#global-amp-gate-threshold').fill('-32');
  await expect(page.getByTestId('global-amp-fx-pedal')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('global-amp-fx-delay')).toHaveAttribute('aria-pressed', 'false');

  // Turning the delay on and adjusting it marks the preset as modified.
  await page.getByTestId('global-amp-fx-delay').click();
  await expect(page.getByTestId('global-amp-fx-delay')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('global-amp-card-delay').locator('summary').click();
  await page.locator('#global-amp-delay-time').fill('450');
  await page.locator('#global-amp-delay-feedback').fill('0.4');
  await page.getByTestId('global-amp-fx-comp').click();
  await page.locator('#global-amp-eq-mid').fill('3');
  await expect(page.getByTestId('global-amp-modified')).toBeVisible();

  await page.getByTestId('global-amp-save').click();
  await page.getByTestId('global-amp-name').fill('Lead with echo');
  await page.getByTestId('global-amp-save-confirm').click();
  await expect(page.getByTestId('global-amp-saved')).toContainText('Lead with echo');
  await expect(page.getByTestId('global-amp-modified')).toHaveCount(0);

  // A different preset, then the saved one again after a reload: every effect comes back.
  await page.getByTestId('global-amp-preset').selectOption('clean');
  await expect(page.getByTestId('global-amp-cab-original')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('global-amp-fx-gate')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('global-amp-fx-delay')).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await openMore(page);
  await expect(page.getByTestId('global-amp-preset')).toHaveValue('clean');
  const mine = await page.getByTestId('global-amp-preset').locator('option', { hasText: 'Lead with echo' }).getAttribute('value');
  await page.getByTestId('global-amp-preset').selectOption(mine!);
  await expect(page.getByTestId('global-amp-cab-closed')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('global-amp-fx-gate')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#global-amp-gate-threshold')).toHaveValue('-32');
  await expect(page.getByTestId('global-amp-fx-delay')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('global-amp-fx-comp')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('global-amp-fx-pedal')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#global-amp-delay-time')).toHaveValue('450');
  await expect(page.locator('#global-amp-eq-mid')).toHaveValue('3');
  await expect(page.getByTestId('global-amp-modified')).toHaveCount(0);

  // With a heavy chain (pedal, compressor, delay) the tuner still reads the dry note.
  await page.getByTestId('audio-input-on').click();
  await page.getByTestId('audio-device').selectOption('presonus');
  await expect(page.getByTestId('tuner-note')).toHaveText('A2');
});

test('settings saved before the effects chain keep their tone with every effect off', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('gt-trainer.audio.v1', JSON.stringify({
      master: { volume: 0.6, muted: false },
      input: { deviceId: '', label: '', channel: 'mix', trim: 3 },
      amp: { enabled: true, drive: 7.5, tone: 4, level: -9 },
      ampPreset: 'rock',
      customPresets: [{ id: 'custom-old', name: 'Old crunch', amp: { drive: 4, tone: 6, level: -2 } }]
    }));
  });
  await page.goto('./#/fretboard');
  await openMore(page);
  await expect(page.getByTestId('master-volume')).toHaveValue('0.6');
  await expect(page.getByTestId('global-amp-preset')).toHaveValue('classic-rock');
  await expect(page.locator('#global-amp-drive')).toHaveValue('7.5');
  for (const fx of ['gate', 'comp', 'pedal', 'delay', 'reverb']) await expect(page.getByTestId(`global-amp-fx-${fx}`)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('global-amp-cab-original')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#global-amp-eq-bass')).toHaveValue('0');
  await expect(page.getByTestId('global-amp-modified')).toBeVisible();
  await page.getByTestId('global-amp-preset').selectOption('custom-old');
  await expect(page.locator('#global-amp-drive')).toHaveValue('4');
  await expect(page.getByTestId('global-amp-modified')).toHaveCount(0);
});