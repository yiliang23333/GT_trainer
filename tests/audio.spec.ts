import { expect, test, type Page } from '@playwright/test';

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
  if (!(await more.evaluate(element => (element as HTMLDetailsElement).open))) await more.locator('summary').click();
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

test('an amp preset can be tweaked, shows it was modified, restores, and is remembered', async ({ page }) => {
  await page.goto('./#/fretboard');
  await openMore(page);
  await page.getByTestId('global-amp-preset').selectOption('rock');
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
  await expect(page.getByTestId('global-amp-preset')).toHaveValue('rock');
  await expect(page.locator('#global-amp-drive')).toHaveValue('8.5');
  await expect(page.getByTestId('global-amp-modified')).toBeVisible();
});
