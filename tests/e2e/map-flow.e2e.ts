import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import Papa from 'papaparse';

declare const bibleLocations: unknown[] | undefined;
declare const journeyDataMap: Record<string, unknown> | undefined;
declare const bibleFamilyTree: unknown[] | undefined;

declare global {
  interface Window {
    bibleFamilyTree?: Array<{ personID: string }>;
    changeMode?: (mode: string) => void;
  }
}

const referenceCsv = {
  locations: readFileSync(new URL('../../public/data/locations.csv', import.meta.url), 'utf8'),
  journeys: readFileSync(new URL('../../public/data/journeys.csv', import.meta.url), 'utf8'),
  family: readFileSync(new URL('../../public/data/family.csv', import.meta.url), 'utf8'),
  geo: (() => {
    const parsed = Papa.parse<Record<string, string>>(
      readFileSync(new URL('../../public/data/geo.csv', import.meta.url), 'utf8'),
      { header: true, skipEmptyLines: true },
    );
    parsed.data
      .filter(row => row.id === '1')
      .forEach(row => { row.Name = '試算表測試時期'; });
    const firstFeature = parsed.data.find(row => row.id === '1');
    if (!firstFeature) throw new Error('Geo snapshot is missing its first section.');
    firstFeature.nation = '試算表測試邊界';
    return Papa.unparse(parsed.data);
  })(),
  bible: (() => {
    const parsed = Papa.parse<Record<string, string>>(
      readFileSync(new URL('../../public/data/bible.csv', import.meta.url), 'utf8'),
      { header: true, skipEmptyLines: 'greedy' },
    );
    const john = parsed.data.find(book => book.CNname === '約翰福音');
    if (!john) throw new Error('Bible snapshot is missing 約翰福音.');
    john.BookSummary = 'Original test summary.';
    john.Background = 'Test background.';
    john.KeyThemes = 'Test themes.';
    john.Outline = '1:1–2:3 Test outline；2:4–3:5 second section.';
    john.Source = 'CCBibleStudy: https://www.ccbiblestudy.org/index-T.htm';
    john['Chapter 3'] = '創世記1:1-3';
    return Papa.unparse(parsed.data);
  })(),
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
        : gid === '1958212770'
          ? referenceCsv.geo
        : gid === '1533549894'
          ? referenceCsv.bible
          : referenceCsv.locations;

    await route.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body,
    });
  });
}

test('opens the tactical campaign from the mobile story dock and moves Moses on the canvas', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  const atlas = page.waitForResponse('**/assets/maps/exodus_hd_map.jpg');
  await page.getByRole('button', { name: '進入戰役' }).click();
  expect((await atlas).ok()).toBe(true);
  await expect(page.getByRole('dialog', { name: '離開蘭塞' })).toBeVisible();
  await expect(page.locator('#zionPanelMinigames > .zion-panel-header')).toBeHidden();
  await page.getByRole('button', { name: '繼續戰役' }).click();
  const board = page.locator('#zionBattleGrid');
  await expect.poll(() => board.evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext('2d')?.getImageData(16, 16, 1, 1).data[3]
  )).toBe(255);
  const boardHeight = (await board.boundingBox())?.height ?? 0;
  expect(boardHeight).toBeGreaterThan(650);
  await board.press('+');
  await board.press('Home');
  await board.press('ArrowUp');
  await board.press('Enter');
  await expect(page.getByText('摩西已移動。')).toBeVisible();
  await page.getByRole('button', { name: '任務目標', exact: true }).click();
  await expect(page.getByText('勝利條件', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.getByRole('button', { name: '顯示方格：開' }).click();
  await expect(page.getByRole('button', { name: '顯示方格：關' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '移動速度：正常' }).click();
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.getByRole('button', { name: '待命（防守）' }).click();
  for (const name of ['亞倫', '米利暗', '以色列百姓一', '以色列百姓二', '以色列百姓三']) {
    await page.getByRole('button', { name: '人物', exact: true }).click();
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await page.getByRole('button', { name: '待命（防守）' }).click();
  }
  await expect(page.getByText('回合 2/40')).toBeVisible();
  await page.getByRole('button', { name: '返回主地圖', exact: true }).click();
  await expect(page.locator('#zionPanelMinigames')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  await page.getByRole('button', { name: '進入戰役' }).click();
  await expect(page.getByText('回合 2/40')).toBeVisible();
});

test('loads all bundled reference datasets when Google Sheets are unavailable', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page).toHaveTitle('聖經地理全集');
  await waitForReferenceData(page);
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await expect(page.locator('.leaflet-marker-icon, .marker-cluster').first()).toBeVisible();
  await expect.poll(async () =>
    page.locator('.leaflet-marker-icon').first().evaluate(image => (image as HTMLImageElement).naturalWidth)
  ).toBeGreaterThan(0);
  await expect(page.locator('#startupLoader')).toBeHidden();
  await expect(page.locator('.leaflet-offlineWorld-pane path:not([d="M0 0"])').first()).toBeVisible();

  const counts = await page.evaluate(referenceDataCounts);
  expect(counts.locations).toBeGreaterThan(0);
  expect(counts.journeys).toBeGreaterThan(0);
  expect(counts.family).toBeGreaterThan(0);
});

test('Geo timeline reads period and faction labels from the Geo worksheet', async ({ page }) => {
  await routeReferenceFeeds(page, () => true);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.evaluate(() => window.changeMode?.('geo'));

  await expect(page.locator('#timeline-year')).toContainText('試算表測試時期');
  await expect(page.locator('.geo-label').first()).toContainText('試算表測試邊界');
});

test('switches between the Luke and Matthew genealogy routes', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.evaluate(() => window.changeMode?.('family'));

  const lukeTab = page.locator('[data-family-genealogy="luke"]');
  const matthewTab = page.locator('[data-family-genealogy="matthew"]');
  await expect(lukeTab).toHaveAttribute('aria-selected', 'true');
  await expect(matthewTab).toBeEnabled();

  await matthewTab.click();
  await expect(matthewTab).toHaveAttribute('aria-selected', 'true');
  await page.waitForFunction(() => (
    window.bibleFamilyTree?.[0]?.personID === 'Abraham001'
      && window.bibleFamilyTree?.[window.bibleFamilyTree.length - 1]?.personID === 'Jesus002'
  ));

  await lukeTab.click();
  await expect(lukeTab).toHaveAttribute('aria-selected', 'true');
  await page.waitForFunction(() => (
    window.bibleFamilyTree?.[0]?.personID === 'Adam001'
      && window.bibleFamilyTree?.[window.bibleFamilyTree.length - 1]?.personID === 'Jesus001'
  ));
});

test('reads cached CUV Bible text after an offline reload', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#offlineAccessStatus')).toContainText('可離線使用');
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
  await expect(page.locator('#offlineAccessStatus')).toContainText('可離線使用');
});

test('switches Bible views and follows information references', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => true);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.evaluate(() => window.changeMode?.('bible'));

  const linkModeGroup = page.locator('#bibleLinkModeGroup');
  await expect(linkModeGroup).toBeVisible();
  await expect(page.locator('#btnBiblePeople')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#btnBibleLocations')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#btnBiblePeople span').first()).toHaveText('🧔🏻');
  const searchWidths = await page.evaluate(() => ({
    container: document.querySelector('#searchContainer')?.getBoundingClientRect().width ?? 0,
    search: document.querySelector('#searchInputShell')?.getBoundingClientRect().width ?? 0,
    toggles: document.querySelector('#bibleLinkModeGroup')?.getBoundingClientRect().width ?? 0,
  }));
  expect(searchWidths.search).toBeGreaterThan(100);
  expect(searchWidths.search).toBeLessThan(searchWidths.container - searchWidths.toggles);

  const informationPanel = page.locator('#bibleInformationArea');
  await expect(page.locator('#btnBibleInformationMode')).toHaveText('資料');
  await page.locator('#btnBibleInformationMode').click();
  await expect(linkModeGroup).toBeHidden();
  await expect(page.locator('#btnBibleBookInformationTab')).toHaveAttribute('aria-selected', 'true');
  await expect(informationPanel.locator('.bible-information-section')).toHaveCount(3);
  await expect(informationPanel).toContainText('本卷以創造與人類起源開篇');
  await expect(informationPanel.locator('.bible-information-section').nth(1)).toContainText('成書時期');
  await expect(informationPanel.locator('.bible-information-section').nth(2)).toContainText('資料來源');
  await expect(informationPanel.locator('.bible-information-section').nth(2).locator('.bible-information-source-link a')).toHaveAttribute(
    'href',
    'https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT00.htm',
  );
  await expect(informationPanel.locator('.bible-information-card')).toHaveCount(0);
  await page.locator('#btnBibleChapterInformationTab').click();
  await expect(page.locator('#btnBibleChapterInformationTab')).toHaveAttribute('aria-selected', 'true');
  await expect(informationPanel).toContainText('創世記 第 1 章');
  await expect(informationPanel.locator('.bible-information-card')).toHaveCount(1);
  await expect(informationPanel.locator('.bible-information-card .bible-information-source-link a')).toHaveAttribute(
    'href',
    'https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT01.htm',
  );
  await expect(informationPanel).not.toContainText('本卷以創造與人類起源開篇');
  await page.locator('#btnBibleBookInformationTab').click();
  await page.locator('#btnBibleChapterInformationTab').click();
  await expect(informationPanel.locator('.bible-information-card')).toHaveCount(1);
  await page.locator('#btnBibleScriptureMode').click();
  await expect(linkModeGroup).toBeVisible();

  await page.locator('#btnSelectNewTestament').click();
  await page.locator('#menuBookSelection').getByRole('button', { name: '約', exact: true }).click();
  await page.locator('#menuChapterSelection button').nth(2).click();

  await page.locator('#btnBibleInformationMode').click();
  await expect(informationPanel).toBeVisible();
  await expect(informationPanel).toContainText('約翰福音 第 3 章');
  await page.locator('#btnBibleBookInformationTab').click();
  const firstBookSection = informationPanel.locator('.bible-information-section').first();
  await expect(firstBookSection.locator('.bible-information-field-title')).toHaveText([
    '全書概要',
    '背景與脈絡',
    '主要主題',
    '全書大綱',
  ]);
  await expect(firstBookSection.locator('.bible-information-text').first()).toHaveText(
    'Original test summary.',
  );
  await expect(firstBookSection.locator('.bible-information-text').nth(3)).toHaveText(
    '1:1–2:3 Test outline；\n2:4–3:5 second section.',
  );
  await expect(informationPanel.locator('.bible-information-section').nth(2).locator('.bible-information-field a')).toHaveAttribute(
    'href',
    'https://www.ccbiblestudy.org/index-T.htm',
  );
  const outlineReferences = firstBookSection.locator('.bible-information-text').nth(3)
    .locator('.bible-information-reference');
  await expect(outlineReferences).toHaveText(['1:1', '2:4']);
  await outlineReferences.nth(1).click();
  await expect(page.locator('#btnBibleScriptureMode')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#btnSelectChapter')).toContainText('第 2 章');
  await page.locator('#btnSelectChapter').click();
  await page.locator('#menuChapterSelection button').nth(2).click();
  await page.locator('#btnBibleInformationMode').click();
  await page.locator('#btnBibleChapterInformationTab').click();
  await expect(informationPanel).toContainText('約翰福音 第 3 章');
  await expect(informationPanel.locator('.bible-information-card a[href="#"]')).toContainText('創世記1:1-3');
  await expect(informationPanel.locator('.bible-information-card .bible-information-source-link a')).toHaveAttribute(
    'href',
    'https://www.ccbiblestudy.org/New%20Testament/43John/43CT03.htm',
  );
  await expect(informationPanel).not.toContainText('Original test summary.');
  await expect(page.locator('#bibleVersionHeader')).toBeHidden();
  await expect(page.locator('#btnSelectBook')).toContainText('約翰福音');
  await expect(page.locator('#btnSelectChapter')).toContainText('第 3 章');

  await informationPanel.locator('.bible-information-card a[href="#"]').click();
  await expect(page.locator('#btnSelectBook')).toContainText('創世記');
  await expect(page.locator('#btnSelectChapter')).toContainText('第 1 章');
  await expect(page.locator('#btnBibleScriptureMode')).toHaveAttribute('aria-pressed', 'true');

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(linkModeGroup).toHaveCSS('position', 'fixed');
  await expect(page.locator('#btnBiblePeople span').nth(1)).toBeVisible();
  await expect(page.locator('#btnBiblePeople')).toHaveCSS('width', '68px');
  await expect(page.locator('#btnBibleLocations')).toHaveCSS('width', '68px');
  const desktopPosition = await linkModeGroup.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return { top: bounds.top, right: bounds.right };
  });
  expect(desktopPosition.top).toBe(0);
  expect(desktopPosition.right).toBe(1008);
});

test('shows the full mobile menu without a vertical scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 444 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.locator('#menuBtn').click();

  const menu = page.locator('#menuDropdown');
  await expect(menu).toBeVisible();
  await expect(page.locator('#offlineAccessCheckbox')).toBeVisible();
  const menuBounds = await page.evaluate(() => {
    const menuElement = document.querySelector('#menuDropdown');
    const contentElement = document.querySelector('#menuContent');
    return {
      bottom: menuElement?.getBoundingClientRect().bottom ?? Infinity,
      contentHeight: contentElement?.scrollHeight ?? 0,
      contentClientHeight: contentElement?.clientHeight ?? 0,
      viewportHeight: window.innerHeight,
    };
  });
  expect(menuBounds.bottom).toBeLessThanOrEqual(menuBounds.viewportHeight);
  expect(menuBounds.contentHeight).toBeLessThanOrEqual(menuBounds.contentClientHeight);
});

test('renders the regional basemap after the application is ready on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.waitForFunction(() => performance.getEntriesByName('mapbible:app-ready').length > 0);

  const startupMetrics = await page.evaluate(() => ({
    navigationLoadMs: Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd || 0),
    appReadyMs: Math.round(performance.getEntriesByName('mapbible:app-ready')[0]?.startTime || 0),
    regionalReadyMs: performance.getEntriesByName('mapbible:regional-basemap-ready')[0]?.startTime || null,
    regionalPaths: document.querySelectorAll('.leaflet-offlineRegional-pane canvas, .leaflet-offlineRegional-pane path:not([d="M0 0"])').length,
  }));
  expect(startupMetrics.regionalReadyMs).toBeNull();
  expect(startupMetrics.regionalPaths).toBe(0);

  await page.waitForFunction(() => performance.getEntriesByName('mapbible:regional-basemap-ready').length > 0);
  const regionalReadyMs = await page.evaluate(() =>
    Math.round(performance.getEntriesByName('mapbible:regional-basemap-ready')[0].startTime)
  );
  expect(regionalReadyMs).toBeGreaterThan(startupMetrics.appReadyMs);
  await expect(page.locator('.leaflet-offlineRegional-pane canvas, .leaflet-offlineRegional-pane path:not([d="M0 0"])').first()).toBeVisible();
  console.log(`Mobile cold start: load ${startupMetrics.navigationLoadMs} ms, app ready ${startupMetrics.appReadyMs} ms, regional map ${regionalReadyMs} ms`);
});

test('keeps Zion controls within the mobile viewport without overlapping chat', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/*.js', route => route.abort());
  await page.goto('/');
  await page.locator('#readingProgressContainer').evaluate(element => element.classList.add('active'));

  const layout = await page.evaluate(() => {
    const bounds = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing layout element: ${selector}`);
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    };
    const dock = bounds('.zion-side-dock');
    const chat = bounds('.bible-chat-widget');
    const hud = bounds('.zion-hud-top');
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      dock,
      chat,
      hud,
      buttonHeights: Array.from(document.querySelectorAll('.zion-dock-btn'))
        .map(button => button.getBoundingClientRect().height),
    };
  });

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.dock.left).toBeGreaterThanOrEqual(0);
  expect(layout.dock.right).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.chat.bottom).toBeLessThanOrEqual(layout.dock.top);
  expect(layout.hud.bottom).toBeLessThan(layout.dock.top);
  expect(layout.buttonHeights).toHaveLength(6);
  expect(layout.buttonHeights.every(height => height >= 44)).toBe(true);
});

test('offline access defaults on, can be disabled, and reports acknowledgements', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.locator('#menuBtn').click();

  const offlineCheckbox = page.locator('#offlineAccessCheckbox');
  await expect(offlineCheckbox).toBeChecked();
  await expect(page.locator('#offlineAccessStatus')).toContainText('可離線使用');
  await page.locator('#acknowledgementsBtn').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const acknowledgements = page.getByRole('dialog');
  await expect(acknowledgements).toContainText('Natural Earth');
  await expect(acknowledgements).toContainText('AWMC');
  await expect(acknowledgements).toContainText('OpenHistoricalMap');
  await expect(acknowledgements).toContainText('Barrington Atlas');
  await expect(acknowledgements).toContainText('2852968');
  await page.getByRole('button', { name: '關閉' }).click();

  await page.locator('#menuBtn').click();
  await offlineCheckbox.uncheck();
  await expect(page.locator('#offlineAccessStatus')).toContainText('已關閉並清除');
  const offlineAssetKeysAfterDisable = await page.evaluate(async () => {
    const cache = await caches.open('mapbible-offline-v1');
    return (await cache.keys()).map(request => new URL(request.url).pathname)
      .filter(path => path.endsWith('.json') || path.endsWith('.geojson'));
  });
  expect(offlineAssetKeysAfterDisable).toEqual([]);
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
  await page.getByRole('button', { name: '複製此譯本', exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('copied-verse')))
    .toBe(`創世記 1:1\n${cuvVerse}`);

  await page.waitForTimeout(500);
  await triggerLongPress();
  await page.getByRole('button', { name: '複製所有已開啟譯本', exact: true }).click();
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
