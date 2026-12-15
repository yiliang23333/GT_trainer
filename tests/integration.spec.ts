import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    rig: {
      tracks: MediaStreamTrack[];
      /** App-created audio contexts (fake-input contexts are excluded). */
      contexts: AudioContext[];
      pluck: (midis: number[]) => void;
      silence: () => void;
    };
  }
}

/**
 * Cross-module flow on one page load: tuner → play-along → Studio recording/loop → back to practice.
 * Every getUserMedia call gets a fresh pluckable fake stream so device release can be checked per module.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const unavailable = () => { throw new Error('No input'); };
    window.rig = { tracks: [], contexts: [], pluck: unavailable, silence: unavailable };
    const Native = window.AudioContext;
    let internal = false;
    class Tracked extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        if (!internal) window.rig.contexts.push(this);
      }
    }
    window.AudioContext = Tracked;
    navigator.mediaDevices.getUserMedia = async () => {
      internal = true;
      const context = new AudioContext();
      internal = false;
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const wave = context.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.5, 0.33, 0.25]));
      let voices: OscillatorNode[] = [];
      const stop = () => { for (const voice of voices) voice.stop(); voices = []; };
      window.rig.pluck = midis => {
        stop();
        const start = context.currentTime + 0.02;
        for (const midi of midis) {
          const osc = context.createOscillator();
          osc.setPeriodicWave(wave);
          osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
          const gain = context.createGain();
          gain.gain.setValueAtTime(0, start);
          gain.gain.linearRampToValueAtTime(0.3, start + 0.004);
          gain.gain.setTargetAtTime(0.12, start + 0.004, 0.4);
          osc.connect(gain).connect(destination);
          osc.start();
          voices.push(osc);
        }
      };
      window.rig.silence = stop;
      const track = destination.stream.getAudioTracks()[0];
      if (track) window.rig.tracks.push(track);
      return destination.stream;
    };
  });
  await page.goto('./#/fretboard');
});

const pluck = async (page: Page, midis: number[]) => { await page.evaluate(value => window.rig.pluck(value), midis); };
const silence = async (page: Page) => { await page.evaluate(() => window.rig.silence()); };
const liveTracks = (page: Page) => page.evaluate(() => window.rig.tracks.filter(track => track.readyState === 'live').length);

test('harmony listens after count-in, follows changes and logs scored notes separately', async ({ page }) => {
  await page.goto('./#/harmony?id=tones-thirds-pop');
  await page.getByTestId('harmony-listen').check();
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await page.getByTestId('harmony-bpm').fill('90');
  await page.getByTestId('harmony-toggle').click();
  const verdict = page.getByTestId('harmony-verdict');
  await expect(verdict).toContainText('E ·');
  await pluck(page, [52]);
  await expect(verdict).toContainText('命中：E');
  await silence(page);
  await expect(verdict).toContainText('B ·');
  await pluck(page, [52]);
  await expect(verdict).toContainText('未命中：E');
  await expect(page.getByTestId('harmony-score')).toContainText('1 / 2');
  await page.getByTestId('harmony-toggle').click();
  await expect(page.getByTestId('harmony-best')).toContainText('还没有');
  await page.goto('./#/fretboard');
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-runs')).toContainText('和声 · 2');
});

test('harmony skips unsupported changes and recognizes a fresh open C strum', async ({ page }) => {
  await page.goto('./#/harmony?id=change-barre-f');
  await page.getByTestId('harmony-listen').check();
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await page.getByTestId('harmony-bpm').fill('100');
  await page.getByTestId('harmony-toggle').click();
  const verdict = page.getByTestId('harmony-verdict');
  await expect(verdict).toContainText('F 暂不支持');
  await pluck(page, [48, 52, 55, 60, 64]);
  await expect(verdict).toContainText('Bb 暂不支持');
  await silence(page);
  await expect(verdict).toContainText('C ·');
  await expect(page.getByTestId('harmony-score')).toContainText('0 / 0');
  await pluck(page, [48, 52, 55, 60, 64]);
  await expect(page.getByTestId('harmony-score')).toContainText('1 / 1');
});

test('tuner → play-along → Studio record/loop → practice: devices released, sound stopped, stats kept', async ({ page }) => {
  test.setTimeout(60000);
  const footer = page.getByTestId('footer-note');
  await expect(footer).toContainText('监听模式只在本机分析干声');

  // Tuner, then the play-along scale on the same microphone.
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await pluck(page, [45]);
  await expect(page.getByTestId('tuner-note')).toHaveText('A2');
  await silence(page);
  await page.getByRole('button', { name: '调好了，开始练习' }).click();
  await page.getByTestId('open-play').click();
  await expect(page.getByRole('heading', { name: '听我练' })).toBeVisible();
  const enable = page.getByRole('button', { name: '开启麦克风' });
  if (await enable.isVisible()) await enable.click();
  await silence(page);
  const judged = page.locator('[data-testid="play-steps"] li.ok, [data-testid="play-steps"] li.bad');
  for (const [index, midi] of [45, 48, 50, 52, 55, 57, 55, 52, 50, 48, 45].entries()) {
    await expect(page.getByTestId('play-live')).toHaveAttribute('data-ready', 'true');
    await pluck(page, [midi]);
    await expect(judged).toHaveCount(index + 1);
    await silence(page);
  }
  await expect(page.getByTestId('play-summary')).toContainText('共 11 个音');

  // Studio: the practice microphone is released before the Studio opens its own input.
  await page.getByRole('navigation').getByRole('button', { name: '录音室' }).click();
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect(footer).toContainText('完成的录音自动存入本机录音库');
  const beforeStudio = await page.evaluate(() => window.rig.contexts.length);
  await page.getByRole('button', { name: '开启输入' }).click();
  await expect(page.getByTestId('studio-input-status')).toHaveText('输入已开启（未直通到扬声器）。');
  await expect.poll(() => liveTracks(page)).toBe(1);
  await pluck(page, [57, 64]);
  await page.getByRole('button', { name: '● 开始录音' }).click();
  await expect(page.getByTestId('rec-elapsed')).toContainText(/0:0[1-9]\./);
  await expect.poll(async () => Number(await page.getByTestId('studio-level').getAttribute('data-peak'))).toBeGreaterThan(-40);
  await page.getByRole('button', { name: '■ 停止' }).click();
  expect(Number(await page.getByTestId('take').getAttribute('data-peak'))).toBeGreaterThan(-40);
  await expect(page.getByTestId('take-save')).toHaveAttribute('data-state', 'saved');
  const state = page.getByTestId('loop-state');
  await page.getByRole('button', { name: '● 录循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'recording');
  const loopStart = await page.evaluate(() => window.rig.contexts.at(-1)!.currentTime);
  await expect.poll(() => page.evaluate(() => window.rig.contexts.at(-1)!.currentTime)).toBeGreaterThan(loopStart + 0.25);
  await page.getByRole('button', { name: '⟲ 闭合循环' }).click();
  await expect(state).toHaveAttribute('data-state', 'playing');
  const studioContexts = await page.evaluate(from => window.rig.contexts.slice(from).map(context => context.state), beforeStudio);
  expect(studioContexts).toContain('running');
  // A loop mix is only kept after an explicit snapshot; saving it lets the module switch go through without a prompt.
  await page.getByTestId('loop-save-retry').click();
  await expect(page.getByTestId('loop-save')).toHaveAttribute('data-state', 'saved');
  await expect(page.getByTestId('library-item')).toHaveCount(2);

  // Back to the fretboard: Studio input ended, its audio context closed (loop silenced), stats intact.
  await page.getByRole('navigation').getByRole('button', { name: '指板找音' }).click();
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect.poll(() => page.evaluate(from => window.rig.contexts.slice(from).every(context => context.state === 'closed'), beforeStudio)).toBe(true);
  await expect(footer).toContainText('监听模式只在本机分析干声');
  // The play-along view is still selected but does not reopen the microphone on its own.
  await expect(page.getByRole('heading', { name: '听我练' })).toBeVisible();
  expect(await liveTracks(page)).toBe(0);
  await page.getByRole('button', { name: '返回指板练习' }).click();
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-runs')).toContainText('音阶 · 11');

  // Practice microphone can be reopened after the Studio.
  await page.getByRole('button', { name: '返回练习' }).click();
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await expect.poll(() => liveTracks(page)).toBe(1);
});
