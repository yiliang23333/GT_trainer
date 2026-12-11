import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    fakeMic: {
      deny: boolean;
      hold: boolean;
      grant: () => void;
      constraints: MediaStreamConstraints | null;
      track: MediaStreamTrack | null;
      play: (frequency: number) => void;
      noise: () => void;
      silence: () => void;
    };
  }
}

/** Replaces getUserMedia with a controllable oscillator/noise stream (Chromium fake capture can't change pitch). */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const unavailable = () => { throw new Error('Microphone not started'); };
    window.fakeMic = { deny: false, hold: false, grant: () => undefined, constraints: null, track: null, play: unavailable, noise: unavailable, silence: unavailable };
    navigator.mediaDevices.getUserMedia = async constraints => {
      window.fakeMic.constraints = constraints ?? null;
      if (window.fakeMic.deny) throw new DOMException('Permission denied', 'NotAllowedError');
      if (window.fakeMic.hold) await new Promise<void>(resolve => { window.fakeMic.grant = resolve; });
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const toneGain = context.createGain();
      const noiseGain = context.createGain();
      toneGain.gain.value = 0;
      noiseGain.gain.value = 0;
      const oscillator = context.createOscillator();
      oscillator.connect(toneGain).connect(destination);
      oscillator.start();
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      noise.connect(noiseGain).connect(destination);
      noise.start();
      const set = (tone: number, hiss: number) => {
        toneGain.gain.setValueAtTime(tone, context.currentTime);
        noiseGain.gain.setValueAtTime(hiss, context.currentTime);
      };
      window.fakeMic.play = frequency => { oscillator.frequency.setValueAtTime(frequency, context.currentTime); set(0.3, 0); };
      window.fakeMic.noise = () => set(0, 0.3);
      window.fakeMic.silence = () => set(0, 0);
      window.fakeMic.track = destination.stream.getAudioTracks()[0] ?? null;
      return destination.stream;
    };
  });
  await page.goto('./#/fretboard');
});

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const play = (page: Page, frequency: number) => page.evaluate(value => window.fakeMic.play(value), frequency);
const silence = async (page: Page) => { await page.evaluate(() => window.fakeMic.silence()); await page.waitForTimeout(250); };

test('tunes, then judges played notes, auto-advances, and keeps progress across languages', async ({ page }) => {
  await expect(page.getByRole('heading', { name: '先把吉他调准' })).toBeVisible();
  await expect(page.getByRole('button', { name: '听弹奏（麦克风）' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  expect(await page.evaluate(() => window.fakeMic.constraints?.audio)).toMatchObject({ echoCancellation: false, noiseSuppression: false, autoGainControl: false });

  await play(page, hz(45));
  await expect(page.getByTestId('tuner-note')).toHaveText('A2');
  await expect(page.getByTestId('tuner-string')).toHaveText('最近的目标：5 弦 A2');
  await expect(page.getByTestId('tuner-cents')).toHaveText('0 音分 · ✓ 已调准');
  await expect(page.locator('.tuned-strings li.tuned')).toHaveText('✓ 5 弦 A');
  expect(await page.getByTestId('level').evaluate(meter => (meter as HTMLMeterElement).value)).toBeGreaterThan(0.5);
  await play(page, hz(45) * 2 ** (20 / 1200));
  await expect(page.getByTestId('tuner-cents')).toHaveText('+20 音分 · 偏高，请调低（放松琴弦）');

  await silence(page);
  await page.getByRole('button', { name: '调好了，开始练习' }).click();
  await expect(page.getByTestId('target')).toHaveText('E');
  await expect(page.getByTestId('live')).toHaveText('等待弹奏……');
  // The tracker arms after 60 ms of silence; the live text can appear on the very first silent frame.
  await page.waitForTimeout(150);
  await play(page, hz(64));
  await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();
  await expect(page.getByTestId('heard')).toContainText('听到 E4');
  await expect(page.getByTestId('progress')).toHaveText('已答 1 题 · 正确 1 题');
  await expect(page.getByTestId('position-1-0')).toHaveClass(/solution/);

  await expect(page.getByTestId('target')).not.toHaveText('E', { timeout: 5000 });
  const target = await page.getByTestId('target').textContent();
  await expect(page.getByTestId('live')).toHaveText('还在听到上一个音，请重新拨弦。');
  await page.getByLabel('界面语言').selectOption('en');
  await expect(page.getByTestId('target')).toHaveText(target!);
  await expect(page.getByTestId('progress')).toHaveText('1 answered · 1 correct');

  await silence(page);
  const wrongMidi = 48 + (NAMES.indexOf(target!) + 1) % 12;
  await play(page, hz(wrongMidi));
  await expect(page.getByRole('heading', { name: `✕ Not ${target} this time.` })).toBeVisible();
  await expect(page.getByTestId('heard')).toContainText(`Heard ${NAMES[wrongMidi % 12]}3`);
  await expect(page.getByTestId('progress')).toHaveText('2 answered · 1 correct');
  await expect(page.getByText('Recent judgments (kept in this page\'s memory only)')).toBeVisible();
});

test('reports unclear input without scoring, releases the mic in the background, and reports disconnection', async ({ page }) => {
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await page.getByRole('button', { name: '调好了，开始练习' }).click();
  await page.evaluate(() => window.fakeMic.noise());
  await expect(page.getByTestId('live')).toHaveText('声音不够清楚：请弹单音并止住其他弦。');
  await page.waitForTimeout(500);
  await expect(page.getByTestId('progress')).toHaveText('已答 0 题 · 正确 0 题');

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('mic-status')).toContainText('已停止并释放麦克风');
  expect(await page.evaluate(() => window.fakeMic.track?.readyState)).toBe('ended');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });

  await page.getByRole('button', { name: '重新开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await page.evaluate(() => window.fakeMic.track?.dispatchEvent(new Event('ended')));
  await expect(page.getByRole('alert')).toContainText('麦克风已断开');
  await expect(page.getByTestId('progress')).toHaveText('已答 0 题 · 正确 0 题');
});

test('shows permission denial distinctly and offers tap mode', async ({ page }) => {
  await page.evaluate(() => { window.fakeMic.deny = true; });
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByRole('alert')).toContainText('麦克风权限被拒绝');
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await page.getByTestId('position-6-0').click();
  await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();
});

test('discards a permission request that resolves after switching to tap mode', async ({ page }) => {
  await page.evaluate(() => { window.fakeMic.hold = true; });
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await page.evaluate(() => window.fakeMic.grant());
  await expect.poll(() => page.evaluate(() => window.fakeMic.track?.readyState)).toBe('ended');
  await page.getByRole('button', { name: '听弹奏（麦克风）' }).click();
  await expect(page.getByRole('button', { name: '开启麦克风' })).toBeEnabled();
  await expect(page.getByTestId('mic-status')).not.toHaveText('麦克风已开启。');
});

test('still judges a played note while the metronome clicks', async ({ page }) => {
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await page.getByRole('button', { name: '调好了，开始练习' }).click();
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('beat-light')).not.toHaveAttribute('data-beat', '0');
  await play(page, hz(64));
  await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();
  await expect(page.getByTestId('heard')).toContainText('听到 E4');
  await expect(page.getByTestId('reaction')).toHaveText(/用时 \d+ 毫秒/);
});

test('the practice input stays on across modules with a visible off switch; Studio and the bar release it; the metronome stops', async ({ page }) => {
  await page.getByRole('button', { name: '开启麦克风' }).click();
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  await page.getByRole('button', { name: '调好了，开始练习' }).click();
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-toggle')).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('navigation').getByRole('button', { name: '调内和弦与进行' }).click();
  await expect(page).toHaveURL(/#\/keys$/);
  await expect(page.getByTestId('audio-input')).toHaveAttribute('data-state', 'running');
  expect(await page.evaluate(() => window.fakeMic.track?.readyState)).toBe('live');

  await page.getByRole('navigation').getByRole('button', { name: '指板找音' }).click();
  await expect(page.getByTestId('metronome-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('mic-status')).toHaveText('麦克风已开启。');
  // Detection keeps working with the input that was opened on another page.
  await page.waitForTimeout(150);
  await play(page, hz(64));
  await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();

  // Studio opens its own input, so the shared one is released there.
  await page.getByRole('navigation').getByRole('button', { name: '录音室' }).click();
  await expect.poll(() => page.evaluate(() => window.fakeMic.track?.readyState)).toBe('ended');
  await page.getByRole('navigation').getByRole('button', { name: '指板找音' }).click();
  await expect(page.getByTestId('audio-input-on')).toBeVisible();
  await page.getByTestId('audio-input-on').click();
  await expect(page.getByTestId('audio-input')).toHaveAttribute('data-state', 'running');
  await page.getByTestId('audio-input-off').click();
  await expect.poll(() => page.evaluate(() => window.fakeMic.track?.readyState)).toBe('ended');
});