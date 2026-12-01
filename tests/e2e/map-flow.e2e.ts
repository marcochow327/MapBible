import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

declare const bibleLocations: unknown[] | undefined;
declare const journeyDataMap: Record<string, unknown> | undefined;
declare const bibleFamilyTree: unknown[] | undefined;

const referenceCsv = {
  locations: readFileSync(new URL('../../public/data/locations.csv', import.meta.url), 'utf8'),
  journeys: readFileSync(new URL('../../public/data/journeys.csv', import.meta.url), 'utf8'),
  family: readFileSync(new URL('../../public/data/family.csv', import.meta.url), 'utf8'),
};

function referenceDataCounts() {
  return {
    locations: typeof bibleLocations === 'undefined' ? 0 : bibleLocations.length,
    journeys: typeof journeyDataMap === 'undefined' ? 0 : Object.keys(journeyDataMap).length,
    family: typeof bibleFamilyTree === 'undefined' ? 0 : bibleFamilyTree.length,
  };
}

async function waitForReferenceData(page: Page) {
  await page.waitForFunction(() => {
    const counts = {
      locations: typeof bibleLocations === 'undefined' ? 0 : bibleLocations.length,
      journeys: typeof journeyDataMap === 'undefined' ? 0 : Object.keys(journeyDataMap).length,
      family: typeof bibleFamilyTree === 'undefined' ? 0 : bibleFamilyTree.length,
    };
    return Object.values(counts).every(count => count > 0);
  });
}

async function routeReferenceFeeds(page: Page, isOnline: () => boolean) {
  await page.route('https://docs.google.com/spreadsheets/**', async route => {
    if (!isOnline()) {
      await route.abort();
      return;
    }

    const url = new URL(route.request().url());
    const gid = url.searchParams.get('gid');
    const body = gid === '1925847178'
      ? referenceCsv.journeys
      : gid === '1671657344'
        ? referenceCsv.family
        : referenceCsv.locations;

    await route.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body,
    });
  });
}

test('loads all bundled reference datasets when Google Sheets are unavailable', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page).toHaveTitle('聖經地理全集');
  await waitForReferenceData(page);
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await expect(page.locator('.leaflet-marker-icon, .marker-cluster').first()).toBeVisible();
  await expect(page.locator('#startupLoader')).toBeHidden();
  await expect(page.locator('.leaflet-offlineWorld-pane path:not([d="M0 0"])').first()).toBeVisible();

  const counts = await page.evaluate(referenceDataCounts);
  expect(counts.locations).toBeGreaterThan(0);
  expect(counts.journeys).toBeGreaterThan(0);
  expect(counts.family).toBeGreaterThan(0);
});

test('reads cached CUV Bible text after an offline reload', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.evaluate(async () => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await page.context().setOffline(true);
  await page.reload();
  await waitForReferenceData(page);
  await expect(page.locator('.leaflet-offlineWorld-pane path:not([d="M0 0"])').first()).toBeVisible();
  await expect(page.locator('#menuBtn')).toBeVisible();
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#bibleReaderContainer')).toHaveClass(/active/);
  await expect.poll(async () => page.locator('#bibleReadingArea').innerText()).toContain('起初');
});

test('copies one or all open translations from a long-pressed verse', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => localStorage.setItem('copied-verse', text),
      },
    });
  });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#col-cuv .verse-line-1')).toBeVisible();
  await page.locator('#bibleVersionHeader input[value="ncv"]').check();
  await expect(page.locator('#col-ncv .verse-line-1')).toBeVisible();

  const cuvVerse = await page.locator('#col-cuv .verse-line-1 .verse-text').textContent();
  const ncvVerse = await page.locator('#col-ncv .verse-line-1 .verse-text').textContent();
  const verseRow = page.locator('#col-cuv .verse-line-1');
  const triggerLongPress = async () => {
    await verseRow.evaluate((element) => {
      element.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true,
        pointerType: 'touch',
        pointerId: 1,
        button: 0,
        clientX: 80,
        clientY: 200,
      }));
    });
    await expect(page.locator('#verseCopyMenu')).toBeVisible();
    await verseRow.evaluate((element) => {
      element.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        pointerType: 'touch',
        pointerId: 1,
        button: 0,
        clientX: 80,
        clientY: 200,
      }));
    });
  };

  await triggerLongPress();
  await page.getByRole('button', { name: '複製', exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('copied-verse')))
    .toBe(`創世記 1:1\n${cuvVerse}`);

  await page.waitForTimeout(500);
  await triggerLongPress();
  await page.getByRole('button', { name: '複製所有譯本', exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('copied-verse')))
    .toBe(`創世記 1:1（和合本）\n${cuvVerse}\n\n創世記 1:1（新譯本）\n${ncvVerse}`);
});

test('uses the last successful spreadsheet responses after going offline', async ({ page }) => {
  let online = true;
  await routeReferenceFeeds(page, () => online);
  await page.goto('/');
  await waitForReferenceData(page);

  const cachedFeeds = await page.evaluate(async () => {
    const cache = await caches.open('mapbible-data-v1');
    return (await cache.keys()).filter(request => request.url.includes('docs.google.com/spreadsheets')).length;
  });
  expect(cachedFeeds).toBe(3);

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return true;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  online = false;
  await page.context().setOffline(true);
  await page.reload();
  await waitForReferenceData(page);
});
