import { readFile } from 'node:fs/promises';
import { encodeWav } from '../src/audio/studioDsp';
import { unzipSync } from 'fflate';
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

test('a cabinet WAV survives preset download, reimport and reload; convolution attenuates only the wet path', async ({ page }) => {
  test.setTimeout(60000);
  await page.getByTestId('amp-fx-reverb').click();
  const exchange = page.getByTestId('amp-exchange');
  await exchange.locator('summary').first().click();
  const file = page.getByTestId('amp-exchange-file');
  const impulse = new Float32Array(480);
  impulse[0] = 0.25;
  await file.setInputFiles({ name: 'Quarter.wav', mimeType: 'audio/wav', buffer: Buffer.from(encodeWav(impulse, 48000)) });
  await expect(page.getByTestId('amp-draft-ir')).toHaveAttribute('aria-pressed', 'true');
  const confirm = page.getByTestId('amp-exchange-confirm');
  await confirm.click();
  await page.getByTestId('amp-exchange-source').selectOption({ label: 'Quarter' });
  const downloading = page.waitForEvent('download');
  await page.getByTestId('amp-exchange-download').click();
  const buffer = await readFile(await (await downloading).path());
  expect(JSON.parse(buffer.toString()).amp.ir.rate).toBe(48000);
  await file.setInputFiles({ name: 'tone.json', mimeType: 'application/json', buffer });
  await expect(confirm).toBeDisabled();
  await page.getByTestId('amp-exchange-name').fill('Reloaded');
  await confirm.click();
  await page.reload();
  await page.getByTestId('amp-preset').selectOption({ label: 'Reloaded' });
  await expect(page.getByTestId('amp-ir')).toHaveAttribute('aria-pressed', 'true');
  await openInput(page);
  const peak = () => page.getByTestId('studio-level').evaluate(node => Number(node.getAttribute('data-peak')));
  await expect.poll(peak).toBeGreaterThan(-20);
  const wet = Number(await (await recordTake(page, 700)).getAttribute('data-rms'));
  const previous = await page.getByTestId('take-export').getAttribute('href');
  await page.getByTestId('amp-ir').click();
  await expect(page.getByTestId('amp-cab-original')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(peak).toBeGreaterThan(-20);
  const take = await recordTake(page, 1000);
  await expect(page.getByTestId('take-export')).not.toHaveAttribute('href', previous!);
  const normal = Number(await take.getAttribute('data-rms'));
  expect(normal - wet).toBeGreaterThan(10);
  expect(normal - wet).toBeLessThan(14);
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

test('gate suppresses quiet input after a note without muting the dry meter', async ({ page }) => {
  await page.getByTestId('amp-fx-reverb').click();
  await page.getByTestId('amp-cab-open').click();
  await page.getByTestId('amp-fx-gate').click();
  await page.getByTestId('amp-card-gate').locator('summary').click();
  await page.locator('#amp-gate-threshold').fill('-24');
  await openInput(page);
  const dryPeak = async () => Number(await page.getByTestId('studio-level').getAttribute('data-peak'));
  await expect.poll(dryPeak).toBeGreaterThan(-20);
  await page.getByRole('button', { name: '● 开始录音' }).click();
  await expect(page.getByTestId('rec-elapsed')).toBeVisible();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.studioMic.level(0.01));
  await expect.poll(dryPeak).toBeLessThan(-30);
  await page.waitForTimeout(600);
  expect(await dryPeak()).toBeGreaterThan(-50);
  await page.getByRole('button', { name: '■ 停止' }).click();
  await expect(page.getByTestId('take')).toBeVisible();
  const peaks = await page.getByTestId('take-export').evaluate(async link => {
    const wav = await (await fetch((link as HTMLAnchorElement).href)).arrayBuffer();
    const pcm = new Int16Array(wav, 44);
    const peak = (part: Int16Array) => part.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    return [peak(pcm), peak(pcm.subarray(-4096))];
  });
  expect(peaks[0]).toBeGreaterThan(1000);
  expect(peaks[1]).toBeLessThan(10);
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

  // The loop mix was never saved, so switching modules asks first; cancelling keeps the Studio running.
  const prompts: string[] = [];
  page.once('dialog', dialog => { prompts.push(dialog.message()); void dialog.dismiss(); });
  await page.getByRole('navigation').getByRole('button', { name: '练耳' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');
  expect(prompts[0]).toContain('未保存');
  page.once('dialog', dialog => void dialog.accept());
  await page.getByRole('navigation').getByRole('button', { name: '练耳' }).click();
  await expect(page).toHaveURL(/#\/ear$/);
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

test('saves a finished take to the library, keeps it across module switch and reload, then plays, renames, exports and deletes', async ({ page }) => {
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await openInput(page);
  await recordTake(page, 900);
  await expect(page.getByTestId('take-save')).toHaveAttribute('data-state', 'saved');
  await expect(page.getByTestId('library-item')).toHaveCount(1);

  // A saved take leaves without a prompt; after reload nothing opens the input or plays by itself.
  await page.getByRole('navigation').getByRole('button', { name: '和弦', exact: true }).click();
  await expect(page).toHaveURL(/#\/chords$/);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: '录音室' }).click();
  const item = page.getByTestId('library-item');
  await expect(item).toHaveCount(1);
  expect(Number(await item.getAttribute('data-seconds'))).toBeGreaterThan(0.6);
  expect(await page.evaluate(() => window.studioMic.calls)).toBe(0);
  await expect(page.getByTestId('library-playing')).toHaveCount(0);
  await expect(page.locator('.library .wave rect')).toHaveCount(48);

  await item.getByTestId('library-play').click();
  await expect(page.getByTestId('library-playing')).toBeVisible();
  await item.getByTestId('library-play').click();
  await expect(page.getByTestId('library-playing')).toHaveCount(0);

  await item.getByRole('button', { name: '改名' }).click();
  await page.getByLabel('录音名称').fill('Blues 练习 1');
  await page.getByRole('button', { name: '保存名称' }).click();
  await expect(item.getByTestId('library-name')).toHaveText('Blues 练习 1');

  const [download] = await Promise.all([page.waitForEvent('download'), item.getByTestId('library-export').click()]);
  expect(download.suggestedFilename()).toBe('Blues 练习 1.wav');
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  const samples = new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2);
  expect(Math.max(...samples.slice(0, 20000).map(Math.abs))).toBeGreaterThan(1000);

  const [archive] = await Promise.all([page.waitForEvent('download'), page.getByTestId('library-zip').click()]);
  const wavs = unzipSync(await readFile(await archive.path()));
  expect(Object.keys(wavs)).toEqual([expect.stringMatching(/^\d+-Blues 练习 1\.wav$/)]);
  expect(Buffer.from(Object.values(wavs)[0]!).equals(bytes)).toBe(true);

  await item.getByTestId('library-delete').click();
  await item.getByRole('button', { name: '取消' }).click();
  await expect(page.getByTestId('library-item')).toHaveCount(1);
  await item.getByTestId('library-delete').click();
  await page.getByTestId('library-confirm-delete').click();
  await expect(page.getByTestId('library-item')).toHaveCount(0);
  await expect(page.getByTestId('library-empty')).toBeVisible();
});

test('a failed library write never shows saved, keeps WAV export and can be retried', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as unknown as { failAudio: boolean };
    w.failAudio = true;
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['add']>) {
      if (w.failAudio && this.name === 'recordingAudio') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return add.apply(this, args);
    };
  });
  await openInput(page);
  await recordTake(page, 700);
  const status = page.getByTestId('take-save');
  await expect(status).toHaveAttribute('data-state', 'error');
  await expect(status).toContainText('存储空间不足');
  await expect(status).not.toContainText('已保存');
  await expect(page.getByTestId('library-item')).toHaveCount(0);
  await expect(page.getByTestId('take-export')).toHaveAttribute('download', /^gt-take-.*\.wav$/);

  // Replacing the unsaved take needs a second, explicit tap.
  await page.getByRole('button', { name: '● 开始录音' }).click();
  await expect(page.getByTestId('studio-confirm')).toBeVisible();
  await page.getByTestId('studio-confirm').getByRole('button', { name: '取消' }).click();
  await expect(page.getByTestId('rec-elapsed')).toHaveCount(0);

  await page.evaluate(() => { (window as unknown as { failAudio: boolean }).failAudio = false; });
  await page.getByTestId('take-save-retry').click();
  await expect(status).toHaveAttribute('data-state', 'saved');
  await expect(page.getByTestId('library-item')).toHaveCount(1);
});
test('browser Back from a Studio with an unsaved loop asks first; cancelling keeps the loop, confirming leaves', async ({ page }) => {
  // Build real history: Studio → Ear → Studio, so Back has an in-app entry to go to.
  await page.getByRole('navigation').getByRole('button', { name: '练耳' }).click();
  await expect(page).toHaveURL(/#\/ear$/);
  await page.getByRole('navigation').getByRole('button', { name: '录音室' }).click();
  await expect(page).toHaveURL(/#\/studio$/);
  await openInput(page);
  const state = page.getByTestId('loop-state');
  await page.getByRole('button', { name: '● 录循环' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '⟲ 闭合循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');

  const prompts: string[] = [];
  page.once('dialog', dialog => { prompts.push(dialog.message()); void dialog.dismiss(); });
  await page.goBack();
  await expect.poll(() => prompts.length).toBe(1);
  expect(prompts[0]).toContain('未保存');
  await expect(page).toHaveURL(/#\/studio$/);
  await expect(state).toHaveAttribute('data-state', 'playing');
  await expect(state).toHaveAttribute('data-layers', '1');
  await page.getByRole('button', { name: '■ 停止循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'stopped');
  await page.getByRole('button', { name: '▶ 播放循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');
  expect(await page.evaluate(() => window.studioMic.track?.readyState)).toBe('live');

  page.once('dialog', dialog => { prompts.push(dialog.message()); void dialog.accept(); });
  await page.goBack();
  await expect(page).toHaveURL(/#\/ear$/);
  await expect(page.getByTestId('loop-state')).toHaveCount(0);
  expect(prompts).toHaveLength(2);
  expect(await page.evaluate(() => window.studioMic.track?.readyState)).toBe('ended');
});

declare global {
  interface Window {
    audioProbe: { contexts: number; starts: number };
    releaseAudioRead: () => void;
  }
}

test('a library load that finishes after leaving the Studio stays silent; normal playback still works', async ({ page }) => {
  await openInput(page);
  await recordTake(page, 700);
  await expect(page.getByTestId('take-save')).toHaveAttribute('data-state', 'saved');

  await page.addInitScript(() => {
    window.audioProbe = { contexts: 0, starts: 0 };
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) { super(options); window.audioProbe.contexts++; }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: Parameters<AudioBufferSourceNode['start']>) {
      window.audioProbe.starts++;
      return start.apply(this, args);
    };
  });
  await page.reload();
  const item = page.getByTestId('library-item');
  await expect(item).toHaveCount(1);

  await holdAudioReads(page);

  await item.getByTestId('library-play').click();
  await expect(item.getByTestId('library-play')).toBeDisabled();
  expect(await page.evaluate(() => window.audioProbe.contexts)).toBe(1);
  await page.getByRole('navigation').getByRole('button', { name: '和弦', exact: true }).click();
  await expect(page).toHaveURL(/#\/chords$/);
  const before = await page.evaluate(() => ({ ...window.audioProbe }));
  await page.evaluate(() => window.releaseAudioRead());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => ({ ...window.audioProbe }))).toEqual(before);

  await page.getByRole('navigation').getByRole('button', { name: '录音室' }).click();
  await page.getByTestId('library-item').getByTestId('library-play').click();
  await expect(page.getByTestId('library-playing')).toBeVisible();
  expect(await page.evaluate(() => window.audioProbe.starts)).toBeGreaterThan(before.starts);
});

/** Holds a readwrite transaction on the audio store so the app's read really waits until releaseAudioRead(). */
const holdAudioReads = (page: Page) => page.evaluate(() => new Promise<void>((resolve, reject) => {
  const request = indexedDB.open('gt-trainer');
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
    const db = request.result;
    const store = db.transaction('recordingAudio', 'readwrite').objectStore('recordingAudio');
    let held = true;
    window.releaseAudioRead = () => { held = false; };
    const spin = () => { if (held) store.get(-1).onsuccess = spin; else db.close(); };
    spin();
    resolve();
  };
}));

test('closing and reopening the input while a library load is pending still plays it', async ({ page }) => {
  await openInput(page);
  await recordTake(page, 700);
  await expect(page.getByTestId('take-save')).toHaveAttribute('data-state', 'saved');
  await page.reload();
  const item = page.getByTestId('library-item');
  await expect(item).toHaveCount(1);

  await holdAudioReads(page);
  await item.getByTestId('library-play').click();
  await expect(item.getByTestId('library-play')).toBeDisabled();
  await openInput(page);
  await page.getByRole('button', { name: '关闭输入' }).click();
  await openInput(page);
  await expect(page).toHaveURL(/#\/studio$/);
  await page.evaluate(() => window.releaseAudioRead());
  await expect(page.getByTestId('library-playing')).toBeVisible();
});