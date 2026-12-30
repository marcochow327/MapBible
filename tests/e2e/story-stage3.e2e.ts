import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('reports', 'stage3-screenshots');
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

async function openExodus(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await setupRoutes(page);
  await page.addInitScript(() => {
    window.localStorage.setItem('mapbible-exodus-tutorial-v1', 'done');
  });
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
  await page.locator('#zionCampaignLaunch').click();
  const intro = page.getByRole('dialog', { name: '離開蘭塞' });
  await expect(intro).toBeVisible({ timeout: 20_000 });
  await intro.getByRole('button', { name: '繼續戰役' }).click();
  const rotateContinue = page.getByRole('button', { name: '確定（繼續直式遊玩）' });
  if (await rotateContinue.isVisible({ timeout: 1500 }).catch(() => false)) {
    await rotateContinue.click();
  }
  await expect(page.locator('#zionBattleGrid')).toBeVisible({ timeout: 20_000 });
  for (let i = 0; i < 4; i++) {
    const btn = page.locator('.exodus-caocao-dialog button.exodus-primary');
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(150);
    } else break;
  }
}

test('Stage 3 Desktop: Style A locked, B-E removed, Jerusalem inset & Knowledge Card work', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openExodus(page, { width: 1280, height: 720 });

  const tactics = page.locator('.exodus-tactics');
  await expect(tactics).toHaveAttribute('data-pixel-style', 'A');
  await page.screenshot({ path: shot('stage3-style-A-desktop.png') });

  await page.getByRole('button', { name: /選單/ }).click();
  await page.getByRole('button', { name: /設定/ }).click();
  await expect(page.locator('[data-style-option]')).toHaveCount(0);

  const jerBtn = page.getByRole('button', { name: /耶路撒冷詳圖/ });
  await expect(jerBtn).toBeVisible({ timeout: 10_000 });
  await jerBtn.click();
  await expect(page.getByRole('dialog', { name: '耶路撒冷詳圖' })).toBeVisible();
  await page.locator('.exodus-jerusalem-item').first().click();
  await expect(page.locator('.exodus-knowledge-modal')).toBeVisible();
  await page.screenshot({ path: shot('stage3-knowledge-card-desktop.png') });
});

test('Stage 3 Mobile: 390x844 Style A locked', async ({ page }) => {
  test.setTimeout(90_000);
  await openExodus(page, { width: 390, height: 844 });
  const tactics = page.locator('.exodus-tactics');
  await expect(tactics).toHaveAttribute('data-pixel-style', 'A');
  await page.screenshot({ path: shot('stage3-style-A-mobile.png') });
});
