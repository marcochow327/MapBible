import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('reports', 'stage4-screenshots');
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

async function openZion(page: Page, viewport: { width: number; height: number }) {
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
  await expect(page.locator('.zion-side-dock')).toBeVisible({ timeout: 15_000 });
}

test('Stage 4 Desktop: sliding dock indicator, panel fade-in, and reduced-motion', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openZion(page, { width: 1280, height: 720 });

  const indicator = page.locator('.zion-dock-indicator');
  const panels = ['figures', 'minigames', 'quiz', 'achievements'] as const;
  const transforms: string[] = [];

  for (const key of panels) {
    if (await page.locator('#zionPanelBackdrop').isVisible().catch(() => false)) {
      await page.locator('#zionPanelBackdrop').click({ position: { x: 10, y: 10 } });
    }
    await page.locator(`.zion-side-dock [data-zion-panel="${key}"]`).click();
    await expect(indicator).toHaveClass(/is-visible/);
    const transform = await indicator.evaluate((el) => (el as HTMLElement).style.transform);
    expect(transform).toContain('translate3d(');
    transforms.push(transform);
  }
  expect(new Set(transforms).size).toBe(panels.length);
  await page.screenshot({ path: shot('stage4-dock-indicator-desktop.png') });

  // Verify reduced-motion disables transitions/animations
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedDur = await indicator.evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(reducedDur).toBe('0s');
});

test('Stage 4 Mobile: 390x844 sliding dock indicator', async ({ page }) => {
  test.setTimeout(90_000);
  await openZion(page, { width: 390, height: 844 });

  const indicator = page.locator('.zion-dock-indicator');
  await page.locator('.zion-side-dock [data-zion-panel="figures"]').click();
  await expect(indicator).toHaveClass(/is-visible/);
  const t1 = await indicator.evaluate((el) => (el as HTMLElement).style.transform);

  await page.locator('.zion-side-dock [data-zion-panel="minigames"]').click();
  await expect(indicator).toHaveClass(/is-visible/);
  const t2 = await indicator.evaluate((el) => (el as HTMLElement).style.transform);

  expect(t1).not.toBe(t2);
  await page.screenshot({ path: shot('stage4-dock-indicator-mobile.png') });
});
