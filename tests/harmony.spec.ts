import { expect, test } from '@playwright/test';

declare global {
  interface Window { clickAudio: { contexts: AudioContext[]; sources: number } }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.clickAudio = { contexts: [], sources: 0 };
    class Tracked extends Original {
      constructor(options?: AudioContextOptions) { super(options); window.clickAudio.contexts.push(this); }
    }
    window.AudioContext = Tracked;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, ...args: Parameters<OscillatorNode['start']>) {
      window.clickAudio.sources++;
      return start.apply(this, args);
    };
  });
});

test('a change drill follows the click: count-in, then the chord advances and loops; leaving stops it', async ({ page }) => {
  await page.goto('./#/harmony?id=change-c-g');
  await expect(page.getByTestId('harmony-title')).toHaveText(/C ↔ G/);
  await expect(page.getByTestId('harmony-status')).toContainText(/Stopped|已停止/);
  expect(await page.evaluate(() => window.clickAudio.contexts.length)).toBe(0);
  await expect(page.getByTestId('harmony-shape-now')).toContainText('x32010');

  await page.getByTestId('harmony-bpm').fill('160');
  await page.getByTestId('harmony-toggle').click();
  await expect(page.getByTestId('harmony-stage')).toHaveAttribute('data-state', 'playing');
  await expect.poll(() => page.getByTestId('harmony-current').getAttribute('data-symbol'), { timeout: 8000 }).toBe('C');
  await expect.poll(() => page.getByTestId('harmony-current').getAttribute('data-symbol'), { timeout: 8000 }).toBe('G');
  await expect.poll(() => page.getByTestId('harmony-current').getAttribute('data-symbol'), { timeout: 8000 }).toBe('C');
  await expect(page.getByTestId('harmony-chart').locator('li[aria-current="step"]')).toHaveCount(1);

  await page.locator('.module-nav button').filter({ has: page.locator('.nav-short', { hasText: /^(Scales|音阶)$/ }) }).first().click();
  await expect.poll(() => page.evaluate(() => window.clickAudio.contexts.every(context => context.state === 'closed'))).toBe(true);
  const after = await page.evaluate(() => window.clickAudio.sources);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.clickAudio.sources)).toBe(after);
});

test('self-reported clean tempo and the current drill survive a reload; tones drill shows real targets', async ({ page }) => {
  await page.goto('./#/harmony');
  await page.getByTestId('harmony-levels').locator('[data-level="3"]').click();
  await page.getByTestId('harmony-list').locator('[data-drill="tones-guide-ii-v-i"]').click();
  await expect(page.getByTestId('harmony-targets')).toContainText('F (b3), C (b7)');
  await expect(page.getByTestId('harmony-best')).toContainText(/No clean run|还没有/);
  await page.getByTestId('harmony-bpm').fill('72');
  await page.getByTestId('harmony-clean').click();
  await expect(page.getByTestId('harmony-saved')).toContainText(/Saved on this device|已保存/);

  await page.goto('./#/harmony');
  await page.reload();
  await expect(page.getByTestId('harmony-title')).toHaveText(/Dm7 – G7 – Cmaj7/);
  await expect(page.getByTestId('harmony-best')).toContainText('72');
  await expect(page.getByTestId('harmony-list').locator('[data-drill="tones-guide-ii-v-i"]')).toContainText('72');
});

test('a drill opens Jam with the same chords, key, style and tempo', async ({ page }) => {
  await page.goto('./#/harmony?id=change-am-dm-e');
  await page.getByTestId('harmony-bpm').fill('64');
  await page.getByTestId('harmony-jam').click();
  await expect(page).toHaveURL(/#\/jam\?tonic=A&mode=minor&bars=i%2Civ%2CV%2Ci&style=rock&bpm=64/);
  await expect(page.getByTestId('jam-current')).toHaveAttribute('data-symbol', 'Am');
  await expect(page.getByTestId('jam-bars')).toContainText('Dm');
  await expect(page.getByTestId('jam-bars')).toContainText('E');
  await expect(page.locator('#jam-bpm, [data-testid="jam-bpm"]').first()).toHaveValue('64');
});

test('shape cards keep the open strings of a shape whose fretted notes start above fret 1', async ({ page }) => {
  await page.goto('./#/harmony?id=change-twelve-bar-a');
  const board = page.getByTestId('harmony-board-now');
  await expect(page.getByTestId('harmony-shape-now')).toContainText('x02020');
  await expect(board.locator('.diagram-frets span').nth(1)).toHaveText(/Open|空弦/);
  await expect(board.locator('.mark-root, .mark-tone')).toHaveCount(5);
  await expect(page.getByTestId('harmony-shape-now')).toContainText(/6/);
});

test('an invalid chart link falls back to the first preset instead of failing', async ({ page }) => {
  await page.goto('./#/jam?tonic=C&mode=major&bars=I,nope&style=pop&bpm=80');
  await expect(page.getByTestId('jam-current')).toHaveAttribute('data-symbol', 'Am');
});

test('pop phrases are part of Part 1 and open a pop backing', async ({ page }) => {
  await page.goto('./#/phrases?id=pop-c-chord-tone-melody');
  await expect(page.getByTestId('phrase-card')).toHaveAttribute('data-phrase', 'pop-c-chord-tone-melody');
  await expect(page.getByTestId('phrase-chords')).toHaveText('C · G · Am · F');
  await page.getByTestId('phrase-jam').click();
  await expect(page.getByTestId('jam-current')).toHaveAttribute('data-symbol', 'C');
  await expect(page.getByTestId('jam-phrase-banner')).toBeVisible();
});
