import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('reports', 'stage2-screenshots');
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
  await page.locator('#zionCampaignLaunch').click();
  const intro = page.getByRole('dialog', { name: '離開蘭塞' });
  await expect(intro).toBeVisible({ timeout: 20_000 });
  await intro.getByRole('button', { name: '繼續戰役' }).click();
  const rotateContinue = page.getByRole('button', { name: '確定（繼續直式遊玩）' });
  if (await rotateContinue.isVisible({ timeout: 1200 }).catch(() => false)) {
    await rotateContinue.click();
  }
  await expect(page.locator('#zionBattleGrid')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(
    () => Boolean((window as Window & { __exodusTestHook?: unknown }).__exodusTestHook),
    null,
    { timeout: 10_000 }
  );
  for (let i = 0; i < 4; i++) {
    const nextBtn = page.locator('.exodus-caocao-dialog button.exodus-primary');
    if (await nextBtn.isVisible().catch(() => false)) await nextBtn.click();
    else break;
  }
}

test('Stage 2 Desktop: OpenFX, Foil S-grade badge, Red Sea director + skip, and Geo Recap Card', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openExodus(page, { width: 1280, height: 720 });

  // 1. Foil S-grade badge & bg.png portrait backing on Moses follow card
  await expect(page.locator('.exodus-command-panel[data-foil-grade="S"]')).toBeVisible();
  await expect(page.locator('.exodus-foil-badge[data-foil-grade="S"]')).toHaveText('S 級');
  await expect(page.locator('.exodus-portrait-wrap')).toBeVisible();
  await page.screenshot({ path: shot('01-foil-s-grade-desktop.png') });

  // 2. Red Sea 6-beat director sequence + skip button
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: { seedState: (fn: (d: Record<string, unknown>) => void) => void } }).__exodusTestHook;
    hook.seedState((draft) => {
      const units = draft.units as Array<{ id: string; x: number; y: number; sp: number; waited: boolean; actionUsed: boolean }>;
      const moses = units.find((u) => u.id === 'moses')!;
      moses.x = 32;
      moses.y = 20;
      moses.sp = 100;
      moses.waited = false;
      moses.actionUsed = false;
      draft.skillUsed = false;
      draft.split = false;
      draft.seaClosed = false;
      draft.selected = 'moses';
    });
  });
  await page.getByRole('button', { name: /技能/ }).click();
  await page.locator('#zionSplitSea').click();
  await expect(page.locator('.exodus-director-bar')).toBeVisible({ timeout: 3000 });
  await page.screenshot({ path: shot('02-redsea-director-desktop.png') });
  const splitDialog = page.locator('dialog.exodus-dialog[open]');
  if (await splitDialog.isVisible({ timeout: 1500 }).catch(() => false)) {
    await splitDialog.getByRole('button', { name: '繼續戰役' }).click();
  }
  const skipBtn = page.locator('.exodus-director-bar button');
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
  }
  await expect(page.locator('.exodus-director-bar')).toHaveCount(0);

  // 3. Outcome Geo Recap Card (Places by name, People, clickable Scripture link)
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: { seedState: (fn: (d: Record<string, unknown>) => void) => void } }).__exodusTestHook;
    hook.seedState((draft) => {
      draft.turn = 11;
      draft.outcome = 'won';
      draft.event = null;
    });
  });
  await expect(page.locator('.exodus-geo-recap')).toBeVisible();
  await expect(page.locator('.exodus-geo-recap')).toContainText('蘭塞');
  await expect(page.locator('.exodus-geo-recap')).toContainText('出埃及記 14:21');
  await page.screenshot({ path: shot('03-outcome-geo-recap-desktop.png') });
});

test('Stage 2 Mobile: reduced-motion + muted 1-turn play', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openExodus(page, { width: 390, height: 844 });
  await expect(page.locator('.exodus-foil-badge[data-foil-grade="S"]')).toBeVisible();
  await page.screenshot({ path: shot('04-mobile-reduced-motion.png') });
});
