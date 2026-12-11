import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    pluckMic: {
      deny: boolean;
      track: MediaStreamTrack | null;
      /** Plucks harmonic tones with a sharp attack and slow decay, optionally at a performance-clock time. */
      pluck: (midis: number[], at?: number) => void;
      noise: () => void;
      silence: () => void;
    };
    nextBeat: () => Promise<number>;
  }
}

/**
 * Controllable fake microphone: each plucked note is a harmonic-rich oscillator with an
 * attack/decay envelope, so pitch, attack (onset) and chroma paths all see realistic input.
 * Metronome clicks go to the speakers only and are not in this stream; click rejection is unit-tested.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const unavailable = () => { throw new Error('Microphone not started'); };
    window.pluckMic = { deny: false, track: null, pluck: unavailable, noise: unavailable, silence: unavailable };
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.pluckMic.deny) throw new DOMException('Permission denied', 'NotAllowedError');
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const wave = context.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.5, 0.33, 0.25]));
      let voices: { osc: OscillatorNode; gain: GainNode }[] = [];
      const noiseGain = context.createGain();
      noiseGain.gain.value = 0;
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      noise.connect(noiseGain).connect(destination);
      noise.start();
      const stopVoices = () => {
        for (const voice of voices) { voice.gain.gain.cancelScheduledValues(0); voice.gain.gain.setValueAtTime(0, context.currentTime); voice.osc.stop(context.currentTime + 0.01); }
        voices = [];
      };
      window.pluckMic.pluck = (midis, at) => {
        const start = at === undefined ? context.currentTime + 0.02 : context.currentTime + Math.max(0.01, (at - performance.now()) / 1000);
        stopVoices();
        noiseGain.gain.setValueAtTime(0, context.currentTime);
        const peak = 0.3 / Math.sqrt(midis.length);
        for (const midi of midis) {
          const osc = context.createOscillator();
          osc.setPeriodicWave(wave);
          osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
          const gain = context.createGain();
          gain.gain.setValueAtTime(0, context.currentTime);
          gain.gain.setValueAtTime(0, start);
          gain.gain.linearRampToValueAtTime(peak, start + 0.004);
          gain.gain.setTargetAtTime(peak * 0.4, start + 0.004, 0.4);
          osc.connect(gain).connect(destination);
          osc.start();
          voices.push({ osc, gain });
        }
      };
      window.pluckMic.noise = () => { stopVoices(); noiseGain.gain.setValueAtTime(0.3, context.currentTime); };
      window.pluckMic.silence = () => { stopVoices(); noiseGain.gain.setValueAtTime(0, context.currentTime); };
      window.pluckMic.track = destination.stream.getAudioTracks()[0] ?? null;
      return destination.stream;
    };
    // Resolves with performance.now() when the beat light shows the next beat (≈ the click time).
    // The light is re-mounted on every beat, so watch its parent.
    window.nextBeat = () => new Promise(resolve => {
      const parent = document.querySelector('[data-testid="beat-light"]')?.parentElement;
      if (!parent) throw new Error('No beat light');
      const observer = new MutationObserver(() => { observer.disconnect(); resolve(performance.now()); });
      observer.observe(parent, { childList: true });
    });
  });
  await page.goto('./#/fretboard');
});

const pluck = async (page: Page, midis: number[]) => { await page.evaluate(value => window.pluckMic.pluck(value), midis); };
const silence = async (page: Page) => { await page.evaluate(() => window.pluckMic.silence()); await page.waitForTimeout(250); };

async function openPlayAlong(page: Page) {
  await page.getByTestId('open-play').click();
  await expect(page.getByRole('heading', { name: '听我练' })).toBeVisible();
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await silence(page);
}

const A_MINOR_PENTATONIC = [45, 48, 50, 52, 55, 57, 55, 52, 50, 48, 45];

test('plays a scale note by note: right notes advance, wrong notes stay, unclear noise is not judged', async ({ page }) => {
  await openPlayAlong(page);
  await expect(page.getByTestId('play-target')).toHaveText('A2');
  await expect(page.getByTestId('play-position')).toContainText('5 弦，0 品');

  await pluck(page, [45]);
  await expect(page.getByTestId('play-feedback')).toHaveText(/✓ A 正确/);
  await expect(page.getByTestId('play-target')).toHaveText('C3');
  await silence(page);

  await pluck(page, [50]);
  await expect(page.getByTestId('play-feedback')).toHaveText('✕ 听到 D3，应为 C，再试一次');
  await expect(page.getByTestId('play-target')).toHaveText('C3');
  await silence(page);

  await page.evaluate(() => window.pluckMic.noise());
  await expect(page.getByTestId('play-live')).toHaveText('声音不够清晰（低置信度，不判分）');
  await page.waitForTimeout(400);
  await expect(page.getByTestId('play-target')).toHaveText('C3');
  await expect(page.getByTestId('play-feedback')).toContainText('✕ 听到 D3');
  await silence(page);

  const judged = page.locator('[data-testid="play-steps"] li.ok, [data-testid="play-steps"] li.bad');
  for (const [index, midi] of A_MINOR_PENTATONIC.slice(1).entries()) {
    await pluck(page, [midi]);
    await expect(judged).toHaveCount(index + 2);
    await silence(page);
  }
  await expect(page.getByTestId('play-summary')).toContainText('共 11 个音 · 一次弹对 10 · 弹错 1 次');
  await expect(page.locator('[data-testid="play-steps"] li.ok')).toHaveCount(10);
  await expect(page.locator('[data-testid="play-steps"] li.bad')).toHaveCount(1);

  // Language switch keeps progress; stats record the scale run.
  await page.getByLabel('界面语言').selectOption('en');
  await expect(page.getByTestId('play-summary')).toContainText('11 notes · 10 right first time · 1 wrong notes');
  await page.getByRole('button', { name: 'Back to fretboard practice' }).click();
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-runs')).toContainText('Scale · 11');
});

test('judges timing against the metronome as early or late (estimate) from the pluck attack', async ({ page }) => {
  await openPlayAlong(page);
  await page.getByTestId('play-rhythm').check();
  await expect(page.getByTestId('play-rhythm-hint')).toHaveText('请在下方开启节拍器，才会判断节奏。');
  await page.getByRole('slider', { name: /BPM|速度/ }).fill('60');
  await expect(page.getByTestId('bpm')).toContainText('60');
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('play-rhythm-hint')).toContainText('未做设备延迟校准');

  // 300 ms after a beat at 60 BPM is late; 700 ms after (= 300 ms before the next) is early.
  await page.evaluate(async () => { const beat = await window.nextBeat(); window.pluckMic.pluck([45], beat + 300); });
  await expect(page.getByTestId('play-feedback')).toContainText(/✓ A 正确 · 偏晚 \+\d+ 毫秒（估算）/);
  const late = Number((await page.getByTestId('play-feedback').textContent())?.match(/\+(\d+)/)?.[1]);
  expect(late).toBeGreaterThan(200);
  expect(late).toBeLessThan(420);
  await silence(page);

  await page.evaluate(async () => { const beat = await window.nextBeat(); window.pluckMic.pluck([48], beat + 700); });
  await expect(page.getByTestId('play-feedback')).toContainText(/✓ C 正确 · 偏早 -\d+ 毫秒（估算）/);
  await silence(page);
  await page.getByTestId('metronome-toggle').click();
});

const SHAPES: Record<string, number[]> = { Em: [40, 47, 52, 55, 59, 64], E: [40, 47, 52, 56, 59, 64], Am: [45, 52, 57, 60, 64] };

test('recognises strummed chords, names a wrong chord, and does not score noise', async ({ page }) => {
  await openPlayAlong(page);
  await page.getByTestId('play-tab-chord').click();
  await page.getByTestId('chord-pick').selectOption('Em');
  await expect(page.getByTestId('chord-shape')).toContainText('022000');

  await pluck(page, SHAPES.Em!);
  await expect(page.getByTestId('chord-feedback')).toContainText('✓ Em 正确');
  await expect(page.getByTestId('chord-score')).toHaveText('和弦：正确 1 · 错误 0');
  await expect(page.getByTestId('chord-target')).not.toHaveText('Em', { timeout: 4000 });
  await silence(page);

  await page.getByTestId('chord-pick').selectOption('Am');
  await pluck(page, SHAPES.E!);
  await expect(page.getByTestId('chord-feedback')).toContainText('✕ 听起来像 E，不是 Am');
  await expect(page.getByTestId('chord-score')).toHaveText('和弦：正确 1 · 错误 1');
  await silence(page);

  await page.evaluate(() => window.pluckMic.noise());
  await expect(page.getByTestId('chord-feedback')).toContainText('不判分');
  await expect(page.getByTestId('chord-score')).toHaveText('和弦：正确 1 · 错误 1');
  await silence(page);

  await pluck(page, SHAPES.Am!);
  await expect(page.getByTestId('chord-feedback')).toContainText('✓ Am 正确');
});

test('keeps permission errors visible and releases the microphone when leaving the page', async ({ page }) => {
  await page.evaluate(() => { window.pluckMic.deny = true; });
  await page.getByTestId('open-play').click();
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveAttribute('role', 'alert');
  await expect(page.getByText('麦克风未开启时不会判分')).toBeVisible();

  await page.evaluate(() => { window.pluckMic.deny = false; });
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await page.getByRole('navigation').getByRole('button', { name: '练耳' }).click();
  // The practice input stays on across modules, visibly, until the user turns it off in the audio bar.
  await expect(page.getByTestId('audio-input')).toHaveAttribute('data-state', 'running');
  expect(await page.evaluate(() => window.pluckMic.track?.readyState)).toBe('live');
  await page.getByTestId('audio-input-off').click();
  await expect.poll(() => page.evaluate(() => window.pluckMic.track?.readyState)).toBe('ended');
  await expect(page.getByTestId('audio-input-on')).toBeVisible();

  // The tap fallback on the fretboard page is unchanged.
  await page.getByRole('navigation').getByRole('button', { name: '指板找音' }).click();
  await page.getByRole('button', { name: '返回指板练习' }).click();
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await expect(page.getByTestId('position-1-0')).toBeEnabled();
});
