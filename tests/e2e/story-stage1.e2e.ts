import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('reports', 'stage1-screenshots');
mkdirSync(SCREENSHOT_DIR, { recursive: true });
const shot = (name: string) => path.join(SCREENSHOT_DIR, name);

async function setupRoutes(page: Page) {
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.route('https://docs.google.com/spreadsheets/**', async (route) => {
    const gid = new URL(route.request().url()).searchParams.get('gid');
    const feed = gid === '1737040092' ? 'script' : gid === '1894431841' ? 'map' : null;
    if (!feed) {
      await route.abort();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: readFileSync(`public/data/${feed}.csv`, 'utf8'),
    });
  });
}

async function openStoryMode(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await setupRoutes(page);
  await page.addLocatorHandler(page.locator('#progressSignInDialog[open]'), async () => {
    await page.locator('#progressEntryGuest').click();
  });
  await page.addLocatorHandler(page.locator('#progressChecklistDialog[open]'), async () => {
    await page.locator('#progressChecklistCancel').click();
  });
  await page.addLocatorHandler(page.locator('#mapTour[open]'), async () => {
    await page.locator('#mapTourSkip').click();
  });
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 20_000 });
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  await expect(page.locator('#zionStoryMode')).toBeVisible();
}

async function enterExodus(page: Page, buttonSelector = '#zionCampaignLaunch', expectIntro = true) {
  await page.locator(buttonSelector).click();
  if (expectIntro) {
    const intro = page.getByRole('dialog', { name: '離開蘭塞' });
    await expect(intro).toBeVisible({ timeout: 20_000 });
    await intro.getByRole('button', { name: '繼續戰役' }).click();
  }
  const rotateContinue = page.getByRole('button', { name: '確定（繼續直式遊玩）' });
  if (await rotateContinue.isVisible({ timeout: 1500 }).catch(() => false)) {
    await rotateContinue.click();
  }
  await expect(page.locator('#zionBattleGrid')).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 4; i++) {
    const nextBtn = page.locator('.exodus-caocao-dialog button.exodus-primary');
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
    } else {
      break;
    }
  }
}

test('Stage 1 Desktop: Story Mode contrast, verse link, follow card, FAB guardrail, exit/resume, and tutorial skip', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openStoryMode(page, { width: 1280, height: 720 });

  // 1. Heading contrast & clickable Scripture link
  const headingColor = await page
    .locator('.zion-story-heading')
    .evaluate((el) => getComputedStyle(el).color);
  expect(headingColor).toBe('rgb(58, 42, 30)');
  await expect(page.locator('[data-story-verse-ref="出埃及記 12:1"]')).toBeVisible();
  await page.screenshot({ path: shot('01-story-mode-contrast-desktop.png') });

  // Select Story difficulty for soft-fail verification later
  await page.locator('#zionStoryDifficultySelect').selectOption('story');

  await enterExodus(page);

  // 2. Follow unit card (only follow card, not fixed bottom-left) & tutorial pill
  await expect(page.locator('.exodus-unit-follow-card')).toBeVisible();
  await expect(page.locator('.exodus-command-panel')).toHaveCount(0);
  await expect(page.locator('.exodus-tutorial-pill')).toBeVisible();
  await page.screenshot({ path: shot('02-follow-card-and-fab-desktop.png') });

  // Skip tutorial & verify persistence
  await page.locator('.exodus-tutorial-pill button').click();
  await expect(page.locator('.exodus-tutorial-pill')).toHaveCount(0);

  // 3. Big circular End Turn FAB + unacted-units guardrail confirmation
  await page.locator('.exodus-end-turn-fab').click();
  await expect(page.getByRole('dialog', { name: '確認結束回合' })).toBeVisible();
  await page.screenshot({ path: shot('03-end-turn-guardrail-desktop.png') });
  await page.getByRole('button', { name: '返回繼續操作' }).click();

  // 4. Visible Exit button + Save & Exit -> Resume button appears
  await page.locator('.exodus-exit-btn').click();
  await expect(page.getByRole('dialog', { name: '確認退出戰役' })).toBeVisible();
  await page.screenshot({ path: shot('04-exit-confirm-desktop.png') });
  await page.getByRole('button', { name: '儲存並退出' }).click();

  await expect(page.locator('#zionStoryMode')).toBeVisible();
  await expect(page.locator('#zionCampaignResume')).toBeVisible();
  await expect(page.locator('#zionCampaignResume')).toContainText('繼續戰役');
  await page.screenshot({ path: shot('05-resume-button-desktop.png') });

  // Resume and verify tutorial stays dismissed
  await enterExodus(page, '#zionCampaignResume', false);
  await expect(page.locator('.exodus-tutorial-pill')).toHaveCount(0);
});

test('Stage 1 Mobile: 390x844 full 1-turn flow with circular FAB and exit button', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openStoryMode(page, { width: 390, height: 844 });
  await enterExodus(page);
  await page.screenshot({ path: shot('06-mobile-battlefield.png') });

  await expect(page.locator('.exodus-exit-btn')).toBeVisible();
  await expect(page.locator('.exodus-end-turn-fab')).toBeVisible();

  await page.locator('.exodus-end-turn-fab').click();
  await expect(page.getByRole('dialog', { name: '確認結束回合' })).toBeVisible();
  await page.getByRole('button', { name: '確定結束回合' }).click();
  await expect(page.locator('#zionBattleTurn')).toHaveText('回合 2/40', { timeout: 15_000 });
  await page.screenshot({ path: shot('07-mobile-turn2.png') });
});
