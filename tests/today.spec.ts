import { expect, test, type Page } from '@playwright/test';

/** Answers by tapping one board position per question; correctness does not matter for progress. */
async function answerByTap(page: Page, count: number) {
  for (let index = 0; index < count; index++) {
    await page.getByTestId('position-6-0').click();
    if (index < count - 1) await page.getByRole('button', { name: '下一题' }).click();
  }
}

test('empty hash opens Today; old deep links and Back still work', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: '今天练什么？' })).toBeVisible();
  await expect(page.getByTestId('today-recent-empty')).toContainText('还没有完成的短练。');
  await page.goto('./#/scales');
  await expect(page.getByTestId('scale-notes')).toBeVisible();
  await page.goto('./#/fretboard');
  await expect(page.getByRole('button', { name: '点击指板（无需麦克风）' })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('scale-notes')).toBeVisible();
  const nav = page.getByRole('navigation', { name: '练习模块' });
  await nav.getByRole('button', { name: '今日', exact: true }).click();
  await expect(page.getByTestId('today-start')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('a 10-answer short practice finishes with a real result, is stored once and survives reload', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('today-start').click();
  await expect(page).toHaveURL(/#\/fretboard$/);
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await expect(page.getByTestId('goal-progress')).toHaveText('0 / 10');
  await answerByTap(page, 4);
  await expect(page.getByTestId('goal-progress')).toHaveText('4 / 10');
  // Leaving for Today and resuming keeps the same run.
  await page.getByRole('navigation', { name: '练习模块' }).getByRole('button', { name: '今日', exact: true }).click();
  await page.getByTestId('today-resume').click();
  await expect(page.getByTestId('goal-progress')).toHaveText('4 / 10');
  await page.getByRole('button', { name: '下一题' }).click();
  await answerByTap(page, 6);
  await expect(page.getByTestId('goal-result')).toBeVisible();
  await expect(page.getByTestId('goal-score')).toContainText('/ 10');
  await expect(page.getByTestId('goal-save')).toHaveText('已保存到本机练习记录。');

  // Switching language and coming back must not store the same run again.
  await page.getByLabel('界面语言').selectOption('en');
  await expect(page.getByTestId('goal-save')).toHaveText('Saved to the practice log on this device.');
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await expect(page.getByTestId('today-recent').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('today-summary')).toContainText('10');
  await page.reload();
  await expect(page.getByTestId('today-start')).toBeVisible();
  await expect(page.getByTestId('today-recent').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1, name: 'What shall we practise?' })).toBeVisible();
});

test('preferences survive reload without restoring the microphone', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { micCalls: number }).micCalls = 0;
    const original = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
    if (original) navigator.mediaDevices.getUserMedia = constraints => { (window as unknown as { micCalls: number }).micCalls++; return original(constraints); };
  });
  await page.goto('./#/fretboard');
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await page.getByLabel('界面语言').selectOption('en');
  await page.reload();
  await expect(page.getByLabel('Interface language')).toHaveValue('en');
  await expect(page.getByRole('button', { name: 'Tap the board (no microphone)' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => (window as unknown as { micCalls: number }).micCalls)).toBe(0);
});

test('keeps version-1 practice history after the database upgrade and offers a real weak-note review', async ({ page }) => {
  await page.goto('./manifest.webmanifest');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    // Dexie stores version 1 as IndexedDB version 10 with the same schema the v1 app used.
    const request = indexedDB.open('gt-trainer', 10);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
      store.createIndex('runId', 'runId');
      store.createIndex('time', 'time');
    };
    request.onsuccess = () => {
      const tx = request.result.transaction('attempts', 'readwrite');
      const now = Date.now();
      for (let index = 0; index < 12; index++) {
        const missed = index < 6;
        tx.objectStore('attempts').add({
          runId: 'old', time: now - 60_000 + index, note: missed ? 'F#' : 'E', expectedMidi: missed ? 54 : 52,
          questionType: 'mixed', input: 'tap', timed: false, outcome: missed ? 'wrong' : 'correct', reactionMs: 1500
        });
      }
      tx.oncomplete = () => { request.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  }));
  await page.goto('./');
  await expect(page.getByTestId('weak-status')).toContainText('F#');
  await expect(page.getByTestId('today-summary')).toContainText('作答 12 次');
  await page.getByTestId('today-weak').click();
  await expect(page.getByTestId('focus-badge')).toContainText('F#');
  await page.getByRole('button', { name: '点击指板（无需麦克风）' }).click();
  await expect(page.getByTestId('target')).toHaveText('F#');
  await page.getByTestId('open-stats').click();
  await expect(page.getByTestId('stats-missed')).toHaveText('F#');
});
