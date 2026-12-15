import { expect, test, type Page } from '@playwright/test';

const PC: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const OPEN: Record<number, number> = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };

/** First fret in [min, max] on `string` whose pitch class matches the shown target. */
async function fretFor(page: Page, string: number, min = 0, max = 12): Promise<number> {
  const target = (await page.getByTestId('target').textContent())!.trim();
  const pc = PC[target];
  if (pc === undefined) throw new Error(`Unknown target ${target}`);
  for (let fret = min; fret <= max; fret++) if ((OPEN[string]! + fret) % 12 === pc) return fret;
  throw new Error(`${target} not on string ${string} in ${min}-${max}`);
}

const settings = async (page: Page) => {
  const details = page.getByTestId('settings');
  if (!(await details.evaluate(element => (element as HTMLDetailsElement).open))) await details.locator('summary').click();
  return details;
};

test.beforeEach(async ({ page }) => {
  await page.goto('./#/fretboard');
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
});

test('metronome starts, flashes beats, and adjusts tempo by step and tap', async ({ page }) => {
  await expect(page.getByTestId('bpm')).toHaveText('80 BPM');
  await page.getByRole('button', { name: '加快' }).click();
  await expect(page.getByTestId('bpm')).toHaveText('81 BPM');
  await page.getByRole('button', { name: '减慢' }).click();
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-toggle')).toHaveAttribute('aria-pressed', 'true');
  const light = page.getByTestId('beat-light');
  await expect(light).not.toHaveAttribute('data-beat', '0');
  const first = await light.getAttribute('data-beat');
  await expect(light).not.toHaveAttribute('data-beat', first!);
  // Keep the audio/flash check on real time. Don't count Playwright dispatch latency as tap time.
  const start = new Date();
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 5000));
  for (let tap = 0; tap < 4; tap++) {
    if (tap) await page.clock.fastForward(500);
    await page.getByTestId('tap-tempo').dispatchEvent('click');
  }
  await expect(page.getByTestId('bpm')).toHaveText('120 BPM');
  await page.clock.resume();
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('metronome-toggle')).toHaveAttribute('aria-pressed', 'false');
});

test('timed drill shows reaction time for a correct answer and marks a missed window as timed out', async ({ page }) => {
  const panel = await settings(page);
  await panel.getByRole('button', { name: '任意位置' }).click();
  await page.getByTestId('drill-toggle').check();
  await page.getByTestId('drill-every').selectOption('2');
  await page.getByTestId('drill-window').selectOption('2');
  await expect(page.getByTestId('drill-status')).toHaveText('跟拍练习已开启：请开始节拍器。');
  await page.getByTestId('metronome-toggle').click();
  await expect(page.getByTestId('drill-status')).toContainText('弹！', { timeout: 5000 });
  await page.getByTestId(`position-6-${await fretFor(page, 6)}`).click();
  await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();
  await expect(page.getByTestId('reaction')).toHaveText(/用时 \d+ 毫秒/);
  await expect(page.getByTestId('drill-last')).toContainText('超时', { timeout: 8000 });
  await expect(page.getByTestId('progress')).toHaveText(/已答 \d+ 题 · 正确 1 题/);
});

test('sweep asks the same note on every string in order, and fret presets dim out-of-range positions', async ({ page }) => {
  const panel = await settings(page);
  await panel.getByRole('button', { name: '9–12 品' }).click();
  await expect(page.getByTestId('position-6-0')).toHaveClass(/out-of-range/);
  await panel.getByRole('button', { name: '0–12 品' }).click();
  await panel.getByRole('button', { name: '六弦逐根' }).click();
  await expect(page.getByTestId('settings-summary')).toContainText('六弦逐根 · 全部弦 · 0–12 品');
  const target = await page.getByTestId('target').textContent();
  for (const string of [6, 5, 4, 3, 2, 1]) {
    await expect(page.getByTestId('sweep-step')).toContainText(`${string} 弦`);
    await expect(page.getByTestId('target')).toHaveText(target!);
    await page.getByTestId(`position-${string}-${await fretFor(page, string)}`).click();
    await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();
    await page.getByRole('button', { name: '下一题' }).click();
  }
  await expect(page.getByTestId('progress')).toHaveText('已答 6 题 · 正确 6 题');
  await panel.getByRole('button', { name: '9–12 品' }).click();
  await expect(page.getByRole('alert')).toContainText('六弦逐根要在全部 6 根弦上弹同一个音');
  await panel.getByRole('button', { name: '1 弦' }).click();
  await expect(page.getByRole('alert')).toContainText('六弦逐根要在全部 6 根弦上弹同一个音');
  await expect(page.getByTestId('settings-summary')).toContainText('六弦逐根 · 全部弦 · 0–12 品');
  await expect(page.getByTestId('sweep-step')).toContainText('/6');
});

test('naturals-only range never asks sharps and an empty range keeps the old settings', async ({ page }) => {
  const panel = await settings(page);
  await panel.getByLabel('只练自然音（不含升降号）').check();
  await expect(page.getByTestId('settings-summary')).toContainText('自然音');
  for (let question = 0; question < 6; question++) {
    await expect(page.getByTestId('target')).toHaveText(/^[A-G]$/);
    await page.getByTestId('position-6-0').click();
    await page.getByRole('button', { name: '下一题' }).click();
  }
  for (const string of [1, 2, 3, 4, 5, 6]) await panel.getByRole('button', { name: `${string} 弦` }).click();
  await expect(page.getByRole('alert')).toContainText('当前范围没有可出的题');
  await expect(page.getByTestId('settings-summary')).toContainText('6 弦');
});

test('stats persist locally across reloads and can be cleared', async ({ page }) => {
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-empty')).toBeVisible();
  await page.getByRole('button', { name: '返回练习' }).click();
  await page.getByTestId('position-6-0').click();
  await page.getByRole('button', { name: '下一题' }).click();
  const target = await page.getByTestId('target').textContent();
  const wrong = (await fretFor(page, 6) + 1) % 12;
  await page.getByTestId(`position-6-${wrong}`).click();
  await expect(page.getByTestId('progress')).toHaveText('已答 2 题 · 正确 1 题');
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-accuracy')).toHaveText('50%');
  await page.reload();
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-accuracy')).toHaveText('50%');
  await expect(page.getByTestId('stats-missed')).toHaveText(target!);
  await expect(page.getByTestId('stats-runs').locator('li')).toHaveCount(1);
  await page.getByLabel('界面语言').selectOption('en');
  await expect(page.getByRole('heading', { name: 'Practice stats' })).toBeVisible();
  await page.getByTestId('clear-stats').click();
  await page.getByTestId('confirm-clear').click();
  await expect(page.getByTestId('stats-empty')).toBeVisible();
});
