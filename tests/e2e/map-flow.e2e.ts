import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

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

async function waitForReferenceData(page) {
  await page.waitForFunction(() => {
    const counts = {
      locations: typeof bibleLocations === 'undefined' ? 0 : bibleLocations.length,
      journeys: typeof journeyDataMap === 'undefined' ? 0 : Object.keys(journeyDataMap).length,
      family: typeof bibleFamilyTree === 'undefined' ? 0 : bibleFamilyTree.length,
    };
    return Object.values(counts).every(count => count > 0);
  });
}

async function routeReferenceFeeds(page, isOnline) {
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
  await expect(page.locator('#menuBtn')).toBeVisible();
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#bibleReaderContainer')).toHaveClass(/active/);
  await expect.poll(async () => page.locator('#bibleReadingArea').innerText()).toContain('起初');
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
