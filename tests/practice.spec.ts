import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./#/fretboard');
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
});

test('answers, translates without resetting, and continues with keyboard', async ({ page }) => {
  await expect(page.getByTestId('target')).toHaveText('E');
  await page.getByLabel('界面语言').selectOption('en');
  await expect(page.getByTestId('target')).toHaveText('E');
  await page.getByTestId('position-4-2').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '✓ Correct!' })).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText('1 answered · 1 correct');
  await expect(page.locator('.solution')).toHaveCount(8);
  await page.getByTestId('position-2-0').click({ force: true });
  await expect(page.getByTestId('progress')).toHaveText('1 answered · 1 correct');
  await page.getByLabel('Interface language').selectOption('zh');
  await expect(page.getByTestId('progress')).toHaveText('已答 1 题 · 正确 1 题');
  await page.getByRole('button', { name: '下一题' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('target')).not.toHaveText('E');
  await expect(page.getByTestId('position-1-0')).toBeFocused();
  await expect(page.getByTestId('progress')).toHaveText('已答 1 题 · 正确 1 题');
  await expect(page.getByRole('button', { name: '下一题' })).toBeDisabled();
});

test('explains wrong answers and keeps scrolling inside the board', async ({ page }) => {
  await page.getByTestId('position-2-0').click();
  await expect(page.getByRole('heading', { name: '✕ 这次不是 E。' })).toBeVisible();
  await expect(page.getByText('你选择了 2 弦，0 品，音名是 B。')).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText('已答 1 题 · 正确 0 题');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByTestId('position-1-12').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('position-1-12')).toBeVisible();
});

test('manifest, project path, and cached offline shell work', async ({ page, context }) => {
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBe('/GT_trainer/manifest.webmanifest');
  const response = await page.request.get(manifestHref!);
  const manifest = await response.json();
  expect(manifest.scope).toBe('/GT_trainer/');
  expect(manifest.start_url).toBe('/GT_trainer/');
  for (const icon of manifest.icons) {
    expect((await page.request.get(new URL(icon.src, response.url()).href)).ok()).toBe(true);
  }
  await expect(page.getByRole('status')).toHaveText('离线练习已就绪。');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await expect(page.getByTestId('target')).toHaveText('E');
  await page.getByTestId('position-6-0').click();
  await expect(page.getByRole('heading', { name: '✓ 正确！' })).toBeVisible();
  await context.setOffline(false);
});
