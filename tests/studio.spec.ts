import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    studioMic: { track: MediaStreamTrack | null; calls: number; level: (gain: number) => void };
  }
}

/** Replaces getUserMedia with a steady 220 Hz oscillator stream so recordings have known, non-empty content. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.studioMic = { track: null, calls: 0, level: () => undefined };
    navigator.mediaDevices.getUserMedia = async () => {
      window.studioMic.calls++;
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const gain = context.createGain();
      gain.gain.value = 0.25;
      const oscillator = context.createOscillator();
      oscillator.frequency.value = 220;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      window.studioMic.level = value => gain.gain.setValueAtTime(value, context.currentTime);
      window.studioMic.track = destination.stream.getAudioTracks()[0] ?? null;
      return destination.stream;
    };
  });
  await page.goto('./#/studio');
});

const openInput = async (page: Page) => {
  await page.getByRole('button', { name: '开启输入' }).click();
  await expect(page.getByTestId('studio-input-status')).toHaveText('输入已开启（未直通到扬声器）。');
};

const recordTake = async (page: Page, ms: number) => {
  await page.getByRole('button', { name: '● 开始录音' }).click();
  await expect(page.getByTestId('rec-elapsed')).toBeVisible();
  await page.waitForTimeout(ms);
  await page.getByRole('button', { name: '■ 停止' }).click();
  const take = page.getByTestId('take');
  await expect(take).toBeVisible();
  return take;
};

test('opens the input with monitoring off, records a non-empty take, plays and exports WAV', async ({ page }) => {
  await expect(page.getByRole('heading', { name: '录音与循环' })).toBeVisible();
  await expect(page.getByRole('button', { name: '● 开始录音' })).toBeDisabled();
  await openInput(page);
  await expect(page.getByTestId('monitor-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => Number(await page.getByTestId('studio-level').getAttribute('data-peak'))).toBeGreaterThan(-30);

  const take = await recordTake(page, 1200);
  expect(Number(await take.getAttribute('data-seconds'))).toBeGreaterThan(0.8);
  expect(Number(await take.getAttribute('data-peak'))).toBeGreaterThan(-30);

  await page.getByRole('button', { name: '▶ 回放' }).click();
  await expect(page.getByTestId('take-playing')).toBeVisible();
  await page.getByRole('button', { name: '■ 停止回放' }).click();
  await expect(page.getByTestId('take-playing')).toHaveCount(0);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('take-export').click()]);
  expect(download.suggestedFilename()).toMatch(/^gt-take-.*\.wav$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(bytes.subarray(8, 12).toString('ascii')).toBe('WAVE');
  expect(bytes.length).toBeGreaterThan(44 + 20000);
  const samples = new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2);
  expect(Math.max(...samples.slice(0, 40000).map(Math.abs))).toBeGreaterThan(1000);
});

test('amp drive changes the recorded sound compared with bypass', async ({ page }) => {
  await openInput(page);
  const wetTake = await recordTake(page, 700);
  const wetRms = Number(await wetTake.getAttribute('data-rms'));
  const wetSeconds = await wetTake.getAttribute('data-seconds');
  await page.getByTestId('amp-toggle').click();
  await expect(page.getByTestId('amp-state')).toHaveText('效果：旁通（干声）');
  const dryTake = await recordTake(page, 900);
  await expect(dryTake).not.toHaveAttribute('data-seconds', wetSeconds ?? '');
  const dryRms = Number(await dryTake.getAttribute('data-rms'));
  expect(Math.abs(wetRms - dryRms)).toBeGreaterThan(1);
});

test('records a loop, overdubs a layer, stops, plays and releases the input when leaving', async ({ page }) => {
  await openInput(page);
  const state = page.getByTestId('loop-state');
  await page.getByRole('button', { name: '● 录循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'recording');
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '⟲ 闭合循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');
  await expect(state).toHaveAttribute('data-layers', '1');
  expect(Number(await state.getAttribute('data-seconds'))).toBeGreaterThan(0.5);

  await page.getByRole('button', { name: '＋ 叠录' }).click();
  await expect(state).toHaveAttribute('data-state', 'overdub');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: '✓ 结束叠录' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');
  await expect(state).toHaveAttribute('data-layers', '2');

  await page.locator('#loop-volume').fill('0.3');
  await expect(page.locator('output[for="loop-volume"]')).toHaveText('30%');
  await page.getByRole('button', { name: '■ 停止循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'stopped');
  await page.getByRole('button', { name: '↶ 撤销上一层' }).click();
  await expect(state).toHaveAttribute('data-layers', '1');
  await page.getByRole('button', { name: '▶ 播放循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');
  await expect(page.getByTestId('loop-export')).toHaveAttribute('download', /^gt-loop-.*\.wav$/);

  await page.getByRole('navigation').getByRole('button', { name: '练耳' }).click();
  expect(await page.evaluate(() => window.studioMic.track?.readyState)).toBe('ended');
});

test('releases the input and stops sound when the page is hidden', async ({ page }) => {
  await openInput(page);
  await page.getByTestId('monitor-toggle').click();
  await expect(page.getByTestId('monitor-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('studio-notice')).toHaveText('页面已切到后台或离开：输入已释放、声音已停止，录音仍保留。');
  await expect(page.getByTestId('studio-input-status')).toHaveText('页面切到后台或离开，输入已释放；点击重新开启。');
  expect(await page.evaluate(() => window.studioMic.track?.readyState)).toBe('ended');
  await expect(page.getByTestId('monitor-toggle')).toHaveAttribute('aria-pressed', 'false');
});
