import { expect, test, type Page } from '@playwright/test';

async function openModule(page: Page, name: RegExp) {
  await page.goto('./');
  await page.getByLabel('界面语言').selectOption('en');
  await page.getByRole('navigation', { name: 'Practice modules' }).getByRole('button', { name }).click();
}

const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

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
