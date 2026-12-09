import { expect, test, type Page } from '@playwright/test';

async function openModule(page: Page, name: RegExp) {
  await page.goto('./#/fretboard');
  await page.getByLabel('界面语言').selectOption('en');
  await page.getByRole('navigation', { name: 'Practice modules' }).getByRole('button', { name }).click();
}

const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('grouped navigation lists every module, follows deep links and back, and fits narrow phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/studio');
  const nav = page.getByRole('navigation', { name: '练习模块' });
  await expect(nav.getByRole('group')).toHaveText([/练习/, /学习/, /录音/]);
  for (const name of ['指板找音', '练耳', '音阶与指型', '和弦', '调内和弦与进行', '风格乐句', '录音室']) {
    await expect(nav.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect(nav.getByRole('button', { name: '录音室' })).toHaveAttribute('aria-current', 'page');
  expect(await noHorizontalOverflow(page)).toBe(true);
  await nav.getByRole('button', { name: '和弦', exact: true }).click();
  await expect(page).toHaveURL(/#\/chords$/);
  await page.goBack();
  await expect(nav.getByRole('button', { name: '录音室' })).toHaveAttribute('aria-current', 'page');
  await page.getByLabel('界面语言').selectOption('en');
  await expect(page.getByRole('navigation', { name: 'Practice modules' }).getByRole('button', { name: 'Studio' })).toHaveAttribute('aria-current', 'page');
});

test('scales: shows notes, switches shapes, and grades the position quiz', async ({ page }) => {
  await openModule(page, /Scales & shapes/);
  await expect(page).toHaveURL(/#\/scales$/);
  await expect(page.getByTestId('scale-notes')).toHaveText('ARCb3D4E5Gb7');
  await page.getByTestId('scale-select').selectOption('major');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A Major');
  await page.getByTestId('shape-mode').selectOption('3nps');
  await expect(page.getByTestId('scale-board-6-5')).toHaveClass(/mark-root/);
  await page.getByLabel('Show').selectOption('degree');
  await expect(page.getByTestId('scale-board-6-7')).toContainText('2');
  await page.getByRole('button', { name: 'Metal' }).click();
  await page.getByRole('button', { name: 'Show E Phrygian' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('E Phrygian');

  await expect(page.getByTestId('scale-quiz-prompt')).toContainText('frets 4–8');
  for (const key of ['6-5', '6-8', '5-5', '5-7', '4-5', '4-7', '3-5', '3-7', '2-5', '2-8', '1-5']) {
    await page.getByTestId(`scale-quiz-${key}`).click();
  }
  await page.getByTestId('scale-quiz-1-6').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByTestId('scale-quiz-result')).toContainText('11/12 found; 1 missed, 1 extra.');
  await expect(page.getByTestId('scale-quiz-1-8')).toContainText('○');
  await expect(page.getByTestId('scale-quiz-1-6')).toContainText('✕');
  await page.getByLabel('Interface language').selectOption('zh');
  await expect(page.getByTestId('scale-quiz-result')).toContainText('选对 11/12 个');
  expect(await noHorizontalOverflow(page)).toBe(true);
});

test('chords: intervals, chord tones, voicings and the tone quiz', async ({ page }) => {
  await openModule(page, /^Chords$/);
  await expect(page).toHaveURL(/#\/chords$/);
  await expect(page.getByTestId('interval-result')).toContainText('Major 3rd above C is E: 4 semitones, degree 3.');
  await page.getByRole('button', { name: 'TT' }).click();
  await expect(page.getByTestId('interval-result')).toContainText('F#: 6 semitones');
  await page.getByRole('button', { name: 'Dominant 7' }).click();
  await expect(page.getByTestId('chord-symbol')).toHaveText('C7');
  await expect(page.getByTestId('chord-tones')).toHaveText('CRE3G5Bbb7');
  await page.getByRole('button', { name: 'Major', exact: true }).click();
  await expect(page.getByTestId('voicing-5')).toContainText('x32010');

  await expect(page.getByTestId('chord-quiz-prompt')).toContainText('Ddim');
  for (const pc of [2, 5, 9]) await page.getByTestId(`pc-${pc}`).click();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByTestId('chord-quiz-result')).toContainText('✕ Not quite.');
  await expect(page.getByTestId('chord-quiz-result')).toContainText('Ddim = D – F – Ab (R – b3 – b5).');
  await expect(page.getByTestId('pc-8')).toHaveClass(/is-answer/);
  await expect(page.getByTestId('pc-9')).toHaveClass(/is-wrong/);
  expect(await noHorizontalOverflow(page)).toBe(true);
});
test('keys: diatonic table and progression playback without a microphone', async ({ page }) => {
  await openModule(page, /Keys & progressions/);
  await page.getByTestId('key-tonic').selectOption('G');
  const table = page.getByTestId('diatonic-table');
  await expect(table.locator('tbody th')).toHaveText(['IImaj7', 'iiii7', 'iiiiii7', 'IVIVmaj7', 'VV7', 'vivi7', 'vii°viiø7']);
  await expect(table).toContainText('F#m7b5');
  await expect(table).toContainText('A Dorian');
  await page.getByTestId('key-mode').selectOption('minor');
  await expect(table.locator('tbody th').first()).toHaveText('ii7');

  await page.getByRole('button', { name: '12-bar blues' }).click();
  await expect(page.getByTestId('progression-bars').locator('li')).toHaveCount(12);
  await expect(page.getByTestId('progression-card')).toContainText('outside the plain key');
  await page.getByTestId('progression-tonic').selectOption('E');
  await expect(page.getByTestId('progression-bars').locator('li').nth(4)).toContainText('A7');
  await page.getByTestId('progression-play').click();
  await expect(page.getByTestId('audio-status')).toContainText('Playing');
  await expect(page.getByTestId('progression-bars').locator('li[aria-current="step"]')).toHaveCount(1);
  await page.getByRole('button', { name: '■ Stop' }).click();
  await expect(page.getByTestId('audio-status')).toContainText('no microphone');
  expect(await page.evaluate(() => (navigator.permissions ? navigator.permissions.query({ name: 'microphone' as PermissionName }).then(s => s.state) : 'prompt'))).not.toBe('granted');
  expect(await noHorizontalOverflow(page)).toBe(true);
});
test('ear training: play a synthesized question, answer, explanation and score', async ({ page }) => {
  await openModule(page, /Ear training/);
  await expect(page.getByTestId('ear-prompt')).toHaveText('Which interval goes up from F?');
  await page.getByTestId('ear-play').click();
  await expect(page.getByTestId('audio-status')).toContainText(/Playing/);
  await page.getByRole('group', { name: 'Answer options' }).getByRole('button', { name: /^m3 / }).click();
  await expect(page.getByTestId('ear-result')).toContainText('the answer is M3');
  await expect(page.getByTestId('ear-result')).toContainText('F → A · 4 semitones');
  await expect(page.getByTestId('ear-score')).toHaveText('0 / 1 correct · streak 0');
  await page.getByRole('button', { name: 'Chord qualities' }).click();
  await expect(page.getByTestId('ear-prompt')).toContainText('Which chord quality');
  await expect(page.getByTestId('ear-score')).toHaveText('0 / 0 correct · streak 0');
  expect(await noHorizontalOverflow(page)).toBe(true);
});
test('phrases: original phrase renders as tab (alphaTab or text fallback) and plays', async ({ page }) => {
  await openModule(page, /Style phrases/);
  await expect(page.getByTestId('phrase-card')).toContainText('A blues box call');
  await expect(page.getByTestId('phrase-scale')).toContainText('A Blues');
  await expect(page.getByTestId('phrase-text-tab')).toContainText('e|-8');
  await expect(page.locator('.alphatab-wrap')).toHaveAttribute('data-state', /ready|failed/, { timeout: 15000 });
  const state = await page.locator('.alphatab-wrap').getAttribute('data-state');
  if (state === 'ready') await expect(page.getByTestId('alphatab-host').locator('svg').first()).toBeVisible();
  else await expect(page.getByTestId('phrase-fallback')).toBeVisible();
  await page.getByTestId('phrase-play').click();
  await expect(page.getByTestId('audio-status')).toContainText('Playing');
  await expect(page.locator('.phrase-notes li[aria-current="step"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Metal' }).click();
  await expect(page.getByTestId('phrase-card')).toContainText('E Phrygian gallop');
  expect(await noHorizontalOverflow(page)).toBe(true);
});