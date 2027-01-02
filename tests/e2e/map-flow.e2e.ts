import { readFileSync } from 'node:fs';
import { expect, test as base, type Page } from '@playwright/test';
import Papa from 'papaparse';

const test = base.extend<{ firstVisit: boolean; firstVisitProgress: boolean }>({
  firstVisit: [false, { option: true }],
  firstVisitProgress: [false, { option: true }],
});

test.beforeEach(async ({ page, firstVisit, firstVisitProgress }) => {
  if (!firstVisitProgress) {
    await page.addInitScript(() => localStorage.setItem('mapbible-progress-onboarding-seen', '1'));
  }
  if (!firstVisit) {
    await page.addInitScript(() => {
      for (const mode of [
        'default',
        'progress',
        'journey',
        'geo',
        'family',
        'family-timeline',
        'bio',
        'bible',
      ]) {
        localStorage.setItem(`mapbible-page-tour-seen:${mode}`, '1');
      }
    });
  }
});

declare const bibleLocations: unknown[] | undefined;
declare const journeyDataMap: Record<string, unknown> | undefined;
declare const bibleFamilyTree: unknown[] | undefined;
declare const bibleCache: Record<string, Array<{ id: string; chapters: string[][] }>>;
declare const map: import('leaflet').Map;
declare function appendFormattedAiChatMessage(text: string): void;

declare global {
  interface Window {
    bibleFamilyTree?: Array<{ personID: string }>;
    changeMode?: (mode: string) => void;
    mapBibleProgress?: { getBiblicalFigures: () => Array<{ id: string }> };
  }
}

const referenceCsv = {
  locations: readFileSync(new URL('../../public/data/locations.csv', import.meta.url), 'utf8'),
  journeys: readFileSync(new URL('../../public/data/journeys.csv', import.meta.url), 'utf8'),
  family: readFileSync(new URL('../../public/data/family.csv', import.meta.url), 'utf8'),
  geo: (() => {
    const parsed = Papa.parse<Record<string, string>>(
      readFileSync(new URL('../../public/data/geo.csv', import.meta.url), 'utf8'),
      { header: true, skipEmptyLines: true }
    );
    parsed.data
      .filter((row) => row.id === '1')
      .forEach((row) => {
        row.Name = '試算表測試時期';
      });
    const firstFeature = parsed.data.find((row) => row.id === '1');
    if (!firstFeature) throw new Error('Geo snapshot is missing its first section.');
    firstFeature.nation = '試算表測試邊界';
    return Papa.unparse(parsed.data);
  })(),
  bible: (() => {
    const parsed = Papa.parse<Record<string, string>>(
      readFileSync(new URL('../../public/data/bible.csv', import.meta.url), 'utf8'),
      { header: true, skipEmptyLines: 'greedy' }
    );
    const john = parsed.data.find((book) => book.CNname === '約翰福音');
    if (!john) throw new Error('Bible snapshot is missing 約翰福音.');
    john.BookSummary = 'Original test summary.';
    john.Background = 'Test background.';
    john.KeyThemes = 'Test themes.';
    john.Outline = '1:1–2:3 Test outline；2:4–4:26 second section.';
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
    return Object.values(counts).every((count) => count > 0);
  });
}

test('Bible search refreshes and lists books and verses in Bible order', async ({ page }) => {
  await routeReferenceFeeds(page, () => true);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('創世記', 1, 1);
  });
  await expect(page.locator('#col-cuv .verse-line-1')).toBeVisible();
  const oldTestament = page.locator('#btnSelectOldTestament');
  const newTestament = page.locator('#btnSelectNewTestament');
  await expect(oldTestament).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('約翰福音', 3, 16);
  });
  await expect(newTestament).toHaveAttribute('aria-pressed', 'true');
  await expect(oldTestament).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('出埃及記', 3, 14);
  });
  await expect(oldTestament).toHaveAttribute('aria-pressed', 'true');
  await expect(newTestament).toHaveAttribute('aria-pressed', 'false');

  const search = page.locator('#searchInput');
  const dropdown = page.locator('#searchResult');
  await search.click();
  await expect(dropdown).toContainText('推薦經文');
  await search.fill('耶和華');

  const searchResultsList = dropdown.locator('.bible-search-results');
  const dropdownHeight = await dropdown.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  expect(dropdownHeight).toBeGreaterThan(300);
  const searchResultsDimensions = await searchResultsList.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(searchResultsDimensions.scrollHeight).toBeGreaterThan(
    searchResultsDimensions.clientHeight
  );

  const cuv = JSON.parse(
    readFileSync(new URL('../../json/cuv.json', import.meta.url), 'utf8')
  ) as Array<{ id: string; chapters: string[][] }>;
  const ranked = cuv
    .map((book) => ({
      id: book.id.toLowerCase(),
      count: book.chapters.flat().filter((text) => text.includes('耶和華')).length,
    }))
    .filter((book) => book.count > 0);
  const bookSelect = dropdown.getByRole('combobox', { name: '按書卷篩選' });
  const options = bookSelect.getByRole('option');
  await expect(options.nth(3)).toHaveAttribute('value', ranked[0].id);
  await expect(options.nth(3)).toContainText(`（${ranked[0].count} 節）`);
  const results = dropdown.locator('.bible-verse');
  for (const [scope, label, testamentBooks] of [
    ['OT', '舊約', cuv.slice(0, 39)],
    ['NT', '新約', cuv.slice(39)],
  ] as const) {
    const ids = new Set(testamentBooks.map((book) => book.id.toLowerCase()));
    const matchingBooks = ranked.filter((book) => ids.has(book.id));
    const count = matchingBooks.reduce((total, book) => total + book.count, 0);
    await expect(bookSelect.locator(`option[value="${scope}"]`)).toHaveText(
      `${label}（${count} 節）`
    );
    await bookSelect.selectOption(scope);
    const names = await Promise.all(
      matchingBooks.map(async (book) =>
        (await bookSelect.locator(`option[value="${book.id}"]`).textContent())
          ?.split('（')[0]
          ?.trim()
      )
    );
    const displayedBooks = await results.evaluateAll((rows) =>
      rows.map((row) => row.getAttribute('data-book'))
    );
    expect(displayedBooks).toHaveLength(Math.min(10, count));
    expect(displayedBooks.every((name) => name !== null && names.includes(name))).toBe(true);
  }
  const second = ranked[1];
  await bookSelect.selectOption(second.id);
  const bookName = (await options.nth(4).textContent())?.split('（')[0]?.trim();
  expect(bookName).toBeTruthy();
  await expect(results).toHaveCount(10);
  expect(
    await results.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-book')))
  ).toEqual(Array(10).fill(bookName));

  await search.click();
  await expect(dropdown).toBeHidden();
  await search.click();
  await expect(bookSelect).toHaveValue(second.id);
  await search.press('Enter');
  await expect(dropdown).toBeHidden();
  await expect(page.getByRole('button', { name: `${bookName} ▼`, exact: true })).toBeVisible();

  await search.fill('摩西   法老');
  const exodus = cuv.find((book) => book.id.toLowerCase() === 'ex')!;
  const matchingExodusVerses = exodus.chapters
    .flat()
    .filter((text) => text.includes('摩西') && text.includes('法老')).length;
  expect(matchingExodusVerses).toBeGreaterThan(0);
  await expect(options.nth(3)).toHaveText(`出埃及記（${matchingExodusVerses} 節）`);
  const verses = await results.evaluateAll((rows) =>
    rows.map((row) => ({
      chapter: Number(row.getAttribute('data-chapter')),
      verse: Number(row.getAttribute('data-verse')),
    }))
  );
  expect(verses).toHaveLength(10);
  for (const { chapter, verse } of verses) {
    expect(exodus.chapters[chapter - 1][verse - 1]).toContain('摩西');
    expect(exodus.chapters[chapter - 1][verse - 1]).toContain('法老');
  }

  await search.fill('約翰福音 3:16');
  await expect(results).toHaveCount(1);
  await expect(results.first().locator('.font-bold')).toHaveText('約翰福音 3:16');
  await search.fill('不存在的經文關鍵字');
  await expect(dropdown).toContainText('找不到相關經文');
  await expect(results).toHaveCount(0);

  await search.fill('摩西   法老');
  await bookSelect.selectOption('ex');
  const showAll = dropdown.getByRole('button', { name: `顯示全部（${matchingExodusVerses} 節）` });
  await expect(results.last().locator('xpath=following-sibling::*[1]')).toHaveCount(0);
  await expect(showAll).toBeVisible();
  await expect(showAll).toHaveCSS('flex-shrink', '0');
  await showAll.click();
  await expect(dropdown).toBeHidden();
  const fullResults = page.getByRole('region', { name: '經文搜尋結果' });
  await expect(fullResults).toBeVisible();
  await expect(page.locator('#bibleReadingArea')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(fullResults).toBeVisible();
  const fullHits = fullResults.locator('.bible-verse');
  await expect(fullHits).toHaveCount(matchingExodusVerses);
  await expect(fullResults.locator('.bible-verse[data-book="出埃及記"]')).toHaveCount(
    matchingExodusVerses
  );
  const last = fullHits.last();
  const chapter = await last.getAttribute('data-chapter');
  const verse = await last.getAttribute('data-verse');
  await last.click();
  await expect(fullResults).toBeHidden();
  await expect(page.getByRole('button', { name: `第 ${chapter} 章 ▼`, exact: true })).toBeVisible();
  await expect(page.locator(`#col-cuv .verse-line-${verse}`)).toBeVisible();

  await page.evaluate(() => {
    bibleCache.cuv = [{ id: 'gn', chapters: [['', '', 'orderfixture'], ['orderfixture']] }];
    bibleCache.web = [
      { id: 'ex', chapters: [['orderfixture']] },
      { id: 'gn', chapters: [['orderfixture', '', 'orderfixture']] },
    ];
  });
  await search.fill('orderfixture');
  await expect(results.locator('.font-bold')).toHaveText([
    '創世記 1:1',
    '創世記 1:3',
    '創世記 2:1',
    '出埃及記 1:1',
  ]);
  await expect(options.nth(3)).toHaveText('創世記（3 節）');

  await page.evaluate(() => {
    bibleCache.cuv = [{ id: 'gn', chapters: [['天', '其他']] }];
    bibleCache.kjv = [{ id: 'gn', chapters: [['In the beginning', 'beginning']] }];
    bibleCache.web = [{ id: 'gn', chapters: [['wisdom', 'other']] }];
    bibleCache.bbe = [{ id: 'gn', chapters: [['stone', 'other']] }];
  });
  await search.fill('天 beginning');
  await expect(results).toHaveCount(1);
  await expect(results.first()).toHaveAttribute('data-version', 'cuv + kjv');
  await expect(results.first()).toContainText('CUV: 天');
  await expect(results.first()).toContainText('KJV: In the beginning');
  await expect(results.first()).toContainText('CUV + KJV');
<<<<<<< Updated upstream
  await search.fill('stone wisdom');
  await expect(results).toHaveCount(1);
  await expect(results.first()).toHaveAttribute('data-version', 'bbe + web');
  await expect(results.first()).toContainText('BBE: stone');
  await expect(results.first()).toContainText('WEB: wisdom');
  await expect(results.first()).toContainText('BBE + WEB');
=======
  await search.fill('wisdom stone');
  await expect(results).toHaveCount(1);
  await expect(results.first()).toHaveAttribute('data-version', 'web + bbe');
  await expect(results.first()).toContainText('WEB: wisdom');
  await expect(results.first()).toContainText('BBE: stone');
  await expect(results.first()).toContainText('WEB + BBE');
>>>>>>> Stashed changes
});

test('desktop map search shares the taller dropdown height', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.evaluate(() => window.changeMode?.('default'));

  const search = page.locator('#searchInput');
  const dropdown = page.locator('#searchResult');
  await search.fill('Jerusalem');
  await expect(dropdown).toContainText('耶路撒冷');
  const maxHeight = await dropdown.evaluate((element) => getComputedStyle(element).maxHeight);
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  expect(Number.parseFloat(maxHeight)).toBeCloseTo(Math.min(viewportHeight * 0.7, 640), 0);
});

test('journey playback keeps its controls visible and advances the waypoint counter', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.locator('#menuBtn').click();
  await page.locator('#journeymode').click();
  await page.locator('#journeySubList [data-journey-id="adam"]').click();

  const nav = page.getByRole('navigation', { name: '旅程步進控制' });
  const counter = page.locator('#journeyProgress');
  await expect(nav).toBeVisible();
  await expect(counter).toHaveText('1 / 6');
  await page.getByRole('button', { name: '下一個旅程地點' }).click();
  await expect(counter).toHaveText('2 / 6');

  await page.getByRole('button', { name: '播放步行人物' }).click();
  const pause = page.getByRole('button', { name: '暫停步行人物' });
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(nav).toBeVisible();
  await expect(counter).toHaveText('3 / 6', { timeout: 12_000 });
  await expect(page.locator('#sidebar')).toHaveClass(/open/);

  await pause.click();
  const play = page.getByRole('button', { name: '播放步行人物' });
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await expect(counter).toHaveText('3 / 6');
  const pausedAt = await counter.textContent();
  await page.waitForTimeout(500);
  await expect(counter).toHaveText(pausedAt!);

  await play.click();
  await expect(page.getByRole('button', { name: '暫停步行人物' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(counter).toHaveText('4 / 6', { timeout: 12_000 });
  await expect(nav).toBeVisible();
});

test('invalid live location coordinates keep the complete bundled map data', async ({ page }) => {
  await routeReferenceFeeds(page, () => true);
  const bundledLocationCount = Papa.parse<Record<string, string>>(referenceCsv.locations, {
    header: true,
    skipEmptyLines: 'greedy',
  }).data.length;
  await page.route(
    (url) => url.searchParams.get('gid') === '1825372662',
    (route) =>
      route.fulfill({
        contentType: 'text/csv',
        headers: { 'access-control-allow-origin': '*' },
        body: 'id,name,lat,lng\n459,波斯拉（摩押）,,',
      })
  );
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(() => (window as Window & { bibleLocations: unknown[] }).bibleLocations.length)
    )
    .toBe(bundledLocationCount);
  await expect(page.locator('.leaflet-marker-icon, .marker-cluster').first()).toBeVisible();
});

test('desktop journey menu keeps its size and scrolls the journey list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.locator('#menuBtn').click();

  const dropdown = page.locator('#menuDropdown');
  const mainMenuHeight = await dropdown.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  await page.locator('#journeymode').click();
  const list = page.locator('#journeySubList');
  await expect(list.locator('[data-journey-id]').first()).toBeVisible();
  const dimensions = await page.evaluate(() => {
    const dropdownElement = document.querySelector('#menuDropdown')!;
    const listElement = document.querySelector('#journeySubList')!;
    return {
      dropdownHeight: dropdownElement.getBoundingClientRect().height,
      clientHeight: listElement.clientHeight,
      scrollHeight: listElement.scrollHeight,
      overflowY: getComputedStyle(listElement).overflowY,
    };
  });
  expect(dimensions.dropdownHeight).toBe(mainMenuHeight);
  expect(dimensions.overflowY).toBe('auto');
  expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);
});

test('location verse confirmation links Accad only in its listed verse', async ({ page }) => {
  const parsed = Papa.parse<Record<string, string>>(referenceCsv.locations, {
    header: true,
    skipEmptyLines: true,
  });
  const accad = parsed.data.find((row) => row.en === 'Accad');
  if (!accad) throw new Error('Locations snapshot is missing Accad');
  accad.verse_confirm = '創世記 10：10';
  const csv = Papa.unparse(parsed.data);
  await routeReferenceFeeds(page, () => true);
  await page.route(
    (url) => url.pathname === '/data/locations.csv' || url.searchParams.get('gid') === '1825372662',
    (route) =>
      route.fulfill({
        contentType: 'text/csv',
        headers: { 'access-control-allow-origin': '*' },
        body: csv,
      })
  );
  await page.goto('/');
  await waitForReferenceData(page);

  const jump = (book: string, chapter: number, verse: number) =>
    page.evaluate(
      ({ book, chapter, verse }) => {
        const app = window as Window & {
          jumpToBible: (book: string, chapter: number, verse: number) => void;
        };
        app.jumpToBible(book, chapter, verse);
      },
      { book, chapter, verse }
    );

  await jump('創世記', 10, 10);
  await expect(
    page
      .locator('.verse-line-10 .location-link[data-value="亞甲 (示拿)"]')
      .filter({ hasText: '亞甲' })
  ).toHaveText('亞甲');
  await jump('撒母耳記上', 15, 8);
  await expect(page.locator('.verse-row [data-value="亞甲 (示拿)"]')).toHaveCount(0);
});

test('chat closes before following a scripture hyperlink', async ({ page }) => {
  await routeReferenceFeeds(page, () => true);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.locator('#bibleChatToggle').click();
  const panel = page.locator('#bibleChatPanel');
  await page.evaluate(() => {
    const chat = document.querySelector('#bibleChatPanel')!;
    const app = window as Window & {
      getBookId: (book: string) => string;
      loadBibleVersionData: () => Promise<unknown>;
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.loadBibleVersionData = async () => {
      chat.setAttribute('data-hidden-when-loading', String(chat.hasAttribute('hidden')));
      return [{ id: app.getBookId('創世記'), chapters: [['test verse']] }];
    };
    app.jumpToBible = (book, chapter, verse) => {
      chat.setAttribute('data-jump', `${book}:${chapter}:${verse}`);
    };
    appendFormattedAiChatMessage('創世記 1:1');
  });
  await panel.getByRole('link', { name: '創世記 1:1' }).click();
  await expect(panel).toHaveAttribute('data-hidden-when-loading', 'true');
  await expect(panel).toHaveAttribute('data-jump', '創世記:1:1');
  await expect(panel).toBeHidden();
});

test('keeps the first Bible verses at the top of each translation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('創世記', 1, 1);
  });
  await expect(page.locator('#col-cuv .verse-line-1')).toBeVisible();
  await expect(page.locator('#col-kjv .verse-line-1')).toBeVisible();
  await page.waitForTimeout(600);

  const firstVersePositions = await page
    .locator('.bible-column [id^="col-"]')
    .evaluateAll((containers) =>
      containers.map((container) => {
        const verse = container.querySelector('.verse-line-1');
        if (!verse) throw new Error('Expected the first verse to be rendered.');
        const containerBounds = container.getBoundingClientRect();
        const verseBounds = verse.getBoundingClientRect();
        const contentTop =
          containerBounds.top +
          container.clientTop +
          parseFloat(getComputedStyle(container).paddingTop);
        return { scrollTop: container.scrollTop, topOffset: verseBounds.top - contentTop };
      })
    );
  expect(firstVersePositions).toHaveLength(2);
  for (const position of firstVersePositions) {
    expect(position.scrollTop).toBeLessThan(1);
    expect(Math.abs(position.topOffset)).toBeLessThan(4);
  }
});

test('shows the chapter completion prompt when the mobile reader reaches the end', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('創世記', 1, 1);
  });
  const reader = page.locator('#col-cuv');
  await expect(reader.locator('.verse-line-31')).toBeVisible();
  await page.waitForTimeout(600);
  const prompt = page.locator('#bibleChapterPull-cuv');
  await expect(prompt).toBeHidden();

  await reader.evaluate((container) => {
    container.scrollTop = container.scrollHeight;
    container.dispatchEvent(new Event('scroll'));
  });
  await expect(prompt).toHaveClass(/is-at-end/);
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText('繼續向下捲動完成本章');

  await reader.evaluate((container) => {
    const makeTouch = (clientY: number) =>
      new Touch({
        identifier: 1,
        target: container,
        clientX: 120,
        clientY,
      });
    const start = makeTouch(220);
    const end = makeTouch(180);
    container.dispatchEvent(
      new TouchEvent('touchstart', {
        bubbles: true,
        touches: [start],
        changedTouches: [start],
      })
    );
    container.dispatchEvent(
      new TouchEvent('touchmove', {
        bubbles: true,
        cancelable: true,
        touches: [end],
        changedTouches: [end],
      })
    );
    container.dispatchEvent(
      new TouchEvent('touchend', {
        bubbles: true,
        touches: [],
        changedTouches: [end],
      })
    );
  });
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText('繼續向下捲動完成本章');

  await reader.evaluate((container) => {
    container.scrollTop -= 24;
    container.dispatchEvent(new Event('scroll'));
  });
  await expect(prompt).toBeVisible();
  await reader.evaluate((container) => {
    container.scrollTop = container.scrollHeight - container.clientHeight - 64;
    container.dispatchEvent(new Event('scroll'));
  });
  await expect(prompt).toBeHidden();
});

test('scrolling one Bible version centers the same verse in the other version immediately', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('創世記', 1, 1);
  });
  await expect(page.locator('#col-cuv .verse-line-20')).toBeVisible();
  await expect(page.locator('#col-kjv .verse-line-20')).toBeVisible();
  await page.waitForTimeout(600);

  const targetVerse = await page.locator('#col-cuv').evaluate((container) => {
    const verse = container.querySelector('.verse-line-20');
    if (!verse) throw new Error('Expected the source verse to be rendered.');
    container.style.scrollBehavior = 'auto';
    const bounds = verse.getBoundingClientRect();
    const containerBounds = container.getBoundingClientRect();
    const center = containerBounds.top + container.clientTop + container.clientHeight / 2;
    container.scrollTop += bounds.top + bounds.height / 2 - center + 400;
    container.dispatchEvent(new Event('scroll'));
    const visibleCenter = containerBounds.top + container.clientTop + container.clientHeight / 2;
    const rows = [...container.querySelectorAll('.verse-row')];
    return Number(
      rows.reduce(
        (closest, row) => {
          const rect = row.getBoundingClientRect();
          const distance = Math.abs(rect.top + rect.height / 2 - visibleCenter);
          return distance < closest.distance
            ? { verse: Number(row.className.match(/verse-line-(\d+)/)?.[1]), distance }
            : closest;
        },
        { verse: 1, distance: Number.POSITIVE_INFINITY }
      ).verse
    );
  });
  expect(targetVerse).toBeGreaterThan(1);

  await expect
    .poll(
      () =>
        page.locator(`#col-kjv .verse-line-${targetVerse}`).evaluate((row) => {
          const container = row.closest('[id^="col-"]');
          if (!container) return Number.POSITIVE_INFINITY;
          const rowBounds = row.getBoundingClientRect();
          const containerBounds = container.getBoundingClientRect();
          const center = containerBounds.top + container.clientTop + container.clientHeight / 2;
          return Math.abs(rowBounds.top + rowBounds.height / 2 - center);
        }),
      { timeout: 1_000 }
    )
    .toBeLessThan(4);
});

test('chat can be closed while loading CSV or waiting for an answer', async ({ page }) => {
  let releaseSummary!: () => void;
  let releaseFaq!: () => void;
  const summaryGate = new Promise<void>((resolve) => {
    releaseSummary = resolve;
  });
  const faqGate = new Promise<void>((resolve) => {
    releaseFaq = resolve;
  });
  const csvHeaders = { 'access-control-allow-origin': '*' };
  await routeReferenceFeeds(page, () => true);
  await page.route(
    (url) => url.searchParams.get('gid') === '1533549894',
    async (route) => {
      await summaryGate;
      await route.fulfill({
        contentType: 'text/csv',
        headers: csvHeaders,
        body: referenceCsv.bible,
      });
    }
  );
  await page.route(
    (url) => url.searchParams.get('gid') === '357936782',
    async (route) => {
      await faqGate;
      await route.fulfill({
        contentType: 'text/csv',
        headers: csvHeaders,
        body: 'created_at,question,keywords,answer,model\n,What is grace?,grace,Grace is a gift from God.,test',
      });
    }
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();

  const toggle = page.locator('#bibleChatToggle');
  const panel = page.locator('#bibleChatPanel');
  const status = panel.getByRole('status', { name: '助手正在撰寫回覆' });
  await toggle.click();
  await page.locator('#bibleChatInput').fill('What is grace?');
  await panel.getByRole('button', { name: '送出' }).click();
  await expect(status).toBeVisible();
  await panel.getByRole('button', { name: '關閉聊天視窗' }).click();
  await expect(panel).toBeHidden();
  const mapArea = page.locator('#map');
  await mapArea.click({ position: { x: 110, y: 180 } });
  const zoomBefore = await page.evaluate(() => map.getZoom());
  await page.mouse.wheel(0, -120);
  await expect.poll(() => page.evaluate(() => map.getZoom())).toBeGreaterThan(zoomBefore);

  const faqRequest = page.waitForRequest(
    (req) => new URL(req.url()).searchParams.get('gid') === '357936782'
  );
  releaseSummary();
  await faqRequest;
  await toggle.click();
  await expect(status).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  releaseFaq();
  await toggle.click();
  await expect(panel.getByText(/Grace is a gift from God/)).toBeVisible();
  await expect(status).toHaveCount(0);
});

async function routeReferenceFeeds(page: Page, isOnline: () => boolean) {
  await page.route('https://docs.google.com/spreadsheets/**', async (route) => {
    if (!isOnline()) {
      await route.abort();
      return;
    }

    const url = new URL(route.request().url());
    const gid = url.searchParams.get('gid');
    const body =
      gid === '1925847178'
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

test('preloads priority figures after startup when idle callbacks are supported', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await routeReferenceFeeds(page, () => false);
  const loadedFigureModels = new Set<string>();
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (
      url.pathname.includes('/asset/zion3d/characters/') &&
      url.pathname.endsWith('.glb') &&
      response.ok()
    ) {
      loadedFigureModels.add(url.pathname);
    }
  });

  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 60_000 });
  const idlePreloadSupported = await page.evaluate(
    () => typeof window.requestIdleCallback === 'function'
  );
  if (!idlePreloadSupported) {
    const figureRequests = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter(
          (entry) => entry.name.includes('/asset/zion3d/characters/') && entry.name.endsWith('.glb')
        )
    );
    expect(figureRequests).toHaveLength(0);
    return;
  }
  const appReadyTime = await page.evaluate(
    () => performance.getEntriesByName('mapbible:app-ready')[0]?.startTime ?? -1
  );
  expect(appReadyTime).toBeGreaterThanOrEqual(0);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .some(
              (entry) =>
                entry.name.includes('/asset/zion3d/characters/') && entry.name.endsWith('.glb')
            )
        ),
      { timeout: 15_000 }
    )
    .toBe(true);
  const figureRequestStartTimes = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter(
        (entry) => entry.name.includes('/asset/zion3d/characters/') && entry.name.endsWith('.glb')
      )
      .map((entry) => entry.startTime)
  );
  expect(figureRequestStartTimes.every((startTime) => startTime >= appReadyTime)).toBe(true);

  const figurePaths = await page.evaluate(
    () =>
      window.mapBibleProgress
        ?.getBiblicalFigures()
        .map(({ id }) => `/asset/zion3d/characters/${id}.glb`) ?? []
  );
  expect(figurePaths).toHaveLength(40);
  await expect
    .poll(() => figurePaths.filter((path) => loadedFigureModels.has(path)).length, {
      timeout: 30_000,
    })
    .toBe(40);
  const priorityIds = ['abraham', 'adam', 'eve', 'noah', 'sarah'];
  expect(
    priorityIds.every((id) =>
      [...loadedFigureModels].some((path) => path.endsWith(`/characters/${id}.glb`))
    )
  ).toBe(true);
});

test.describe('first visit reading progress', () => {
  test.use({ firstVisit: true, firstVisitProgress: true });

  test('opens new figure cards before Google sync and the page tour', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 450, height: 739 });
    await routeReferenceFeeds(page, () => false);
    const loadedFigureModels = new Set<string>();
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (
        url.pathname.includes('/asset/zion3d/characters/') &&
        url.pathname.endsWith('.glb') &&
        response.ok()
      ) {
        loadedFigureModels.add(url.pathname);
      }
    });
    await page.goto('/');
    await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 60_000 });
    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    const sync = page.getByRole('dialog', { name: '登入以同步讀經進度' });
    const tour = page.locator('#mapTour');
    await expect(checklist).toBeVisible();
    await expect(checklist.getByRole('status')).toContainText(
      '長按或按 Shift+Enter 可編輯個別章節。'
    );
    await expect(sync).toBeHidden();
    await expect(tour).toBeHidden();

    await checklist.getByRole('button', { name: /^創世記，/ }).press('Shift+Enter');
    const editor = page.getByRole('dialog', { name: '創世記 章節進度' });
    for (let chapter = 1; chapter <= 5; chapter += 1) {
      await editor.getByRole('checkbox', { name: String(chapter), exact: true }).check();
    }
    await editor.getByRole('button', { name: '儲存進度' }).click();
    await checklist.getByRole('button', { name: '儲存進度' }).click();

    const reveal = page.getByRole('dialog', { name: /新角色解鎖/ });
    let firstRevealedCardTop: number | null = null;
    for (let cardIndex = 0; cardIndex < 2; cardIndex += 1) {
      await expect(reveal).toBeVisible();
      if (cardIndex === 0) {
        await page.setViewportSize({ width: 393, height: 852 });
        const horizontalCenterOffset = await reveal
          .locator('.figure-unlock-card')
          .evaluate((element) => {
            const rect = element.getBoundingClientRect();
            return rect.left + rect.width / 2 - window.innerWidth / 2;
          });
        expect(Math.abs(horizontalCenterOffset)).toBeLessThan(1);
        await page.setViewportSize({ width: 450, height: 739 });
      }
      const skipButton = reveal.getByRole('button', { name: '跳過所有角色解鎖卡片' });
      await expect(skipButton).toHaveCSS('color', 'rgba(235, 235, 235, 0.72)');
      await expect(skipButton).toHaveCSS('position', 'fixed');
      const skipButtonPosition = await skipButton.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return { top: bounds.top, rightGap: window.innerWidth - bounds.right };
      });
      expect(skipButtonPosition.top).toBeLessThan(24);
      expect(skipButtonPosition.rightGap).toBeLessThan(24);
      const card = reveal.locator('.figure-unlock-card');
      const shareActions = reveal.locator('.figure-unlock-share-actions');
      await expect(card).toContainText('點擊卡片翻開，迎接新角色！');
      await expect(card).toHaveAttribute('aria-pressed', 'false');
      await expect(shareActions).toBeHidden();
      await expect
        .poll(() =>
          card.evaluate((element) =>
            [...element.getAnimations()].every((animation) => animation.playState === 'finished')
          )
        )
        .toBe(true);
      const cardPositionBeforeReveal = await card.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const stage = element.closest('.figure-unlock-stage')!.getBoundingClientRect();
        const overlay = element.closest('.figure-unlock-overlay')!;
        const overlayRect = overlay.getBoundingClientRect();
        const overlayStyle = getComputedStyle(overlay);
        return {
          figureId: element.querySelector<HTMLCanvasElement>('.figure-unlock-glb-canvas')?.dataset
            .figureId,
          top: rect.top,
          stageTop: stage.top,
          stageHeight: stage.height,
          overlayTop: overlayRect.top,
          overlayHeight: overlayRect.height,
          overlayPosition: overlayStyle.position,
          overlayTransform: overlayStyle.transform,
          viewportHeight: window.innerHeight,
          scrollY: window.scrollY,
          visualViewportTop: window.visualViewport?.offsetTop,
          visualViewportHeight: window.visualViewport?.height,
        };
      });
      await card.click();
      await expect(card).toHaveAttribute('aria-pressed', 'true');
      await expect(shareActions).toBeVisible();
      await expect(reveal.getByRole('button', { name: /關閉.+解鎖動畫/ })).toBeVisible();
      await expect
        .poll(() =>
          reveal
            .locator('.figure-unlock-dismiss')
            .evaluate((element) =>
              [...element.getAnimations()].every((animation) => animation.playState === 'finished')
            )
        )
        .toBe(true);
      const shareLayout = await reveal.locator('.figure-unlock-stage').evaluate((stage) => {
        const buttons = [
          ...stage.querySelectorAll<HTMLButtonElement>('.figure-unlock-share-button'),
        ];
        const confirmButton = stage.querySelector<HTMLButtonElement>('.figure-unlock-dismiss')!;
        const confirmRect = confirmButton.getBoundingClientRect();
        const shareRect = buttons[0].getBoundingClientRect();
        const status = stage.querySelector<HTMLElement>('.figure-unlock-share-status')!;
        const stageOffsetTop = parseFloat(getComputedStyle(stage).top);
        return {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          stageOffsetTop,
          controlsGap: parseFloat(
            getComputedStyle(stage.querySelector('.figure-unlock-controls')!).gap
          ),
          confirmTop: confirmRect.top,
          shareTop: shareRect.top,
          confirmRight: confirmRect.right,
          shareLeft: shareRect.left,
          shareButtonHeight: shareRect.height,
          shareButtonRight: shareRect.right,
          shareButtonBottom: shareRect.bottom,
          statusPosition: getComputedStyle(status).position,
          statusWidth: status.getBoundingClientRect().width,
          statusHeight: status.getBoundingClientRect().height,
        };
      });
      expect(shareLayout.stageOffsetTop).toBeCloseTo(shareLayout.viewportHeight * 0.1 - 38, 0);
      expect(shareLayout.controlsGap).toBeGreaterThanOrEqual(4);
      expect(shareLayout.shareButtonHeight).toBeGreaterThanOrEqual(40);
      expect(Math.abs(shareLayout.confirmTop - shareLayout.shareTop)).toBeLessThan(1);
      expect(shareLayout.confirmRight).toBeLessThan(shareLayout.shareLeft);
      expect(shareLayout.shareButtonRight).toBeLessThanOrEqual(shareLayout.viewportWidth);
      expect(shareLayout.shareButtonBottom).toBeLessThanOrEqual(shareLayout.viewportHeight);
      expect(shareLayout.statusPosition).toBe('absolute');
      expect(shareLayout.statusWidth).toBe(1);
      expect(shareLayout.statusHeight).toBe(1);
      const actionLabels = await shareActions
        .locator('.figure-unlock-share-button')
        .allTextContents();
      expect(actionLabels).toEqual(['分享角色卡']);
      const openShareButton = shareActions.getByRole('button', { name: '分享角色卡' });
      if (cardIndex === 0) {
        const shareStatus = reveal.locator('.figure-unlock-share-status');
        const character = reveal.locator('.figure-unlock-glb-canvas');
        await expect(character).toHaveClass(/is-ready/, { timeout: 15_000 });
        await expect(character).toHaveAttribute('data-textures-ready', '1');
        await expect(character).toHaveAttribute('data-props-ready', '1');
        await expect
          .poll(() =>
            character.evaluate((canvas: HTMLCanvasElement) => {
              const context = canvas.getContext('2d');
              if (!context) return -1;
              const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
              let lastVisibleRow = -1;
              for (let y = 0; y < canvas.height; y += 1) {
                for (let x = 0; x < canvas.width; x += 1) {
                  if (data[(y * canvas.width + x) * 4 + 3] > 16) lastVisibleRow = y;
                }
              }
              return lastVisibleRow < 0 ? -1 : canvas.height - 1 - lastVisibleRow;
            })
          )
          .toBeGreaterThanOrEqual(18);
        await expect(openShareButton).toBeEnabled({ timeout: 30_000 });
        await expect(shareStatus).toContainText('PNG 分享卡已定格於自然側望姿勢');

        await openShareButton.click();
        const shareModal = page.getByRole('dialog', { name: '分享' });
        await expect(shareModal).toBeVisible();
        const savePhotoButton = shareModal.getByRole('button', { name: '儲存照片' });
        const saveVideoButton = shareModal.getByRole('button', { name: '儲存影片' });
        await expect(savePhotoButton).toBeEnabled();
        if (await saveVideoButton.isDisabled()) {
          await expect(shareModal.getByRole('status')).toContainText('影片正在準備中');
        }
        await expect(saveVideoButton).toBeEnabled({ timeout: 15_000 });
        await expect(shareStatus).toContainText('影片包含左右觀望與持道具動作');
        expect(await shareModal.locator('.share-modal__action-label').allTextContents()).toEqual([
          '儲存照片',
          '儲存影片',
        ]);
        const videoReveal = shareModal.locator('.share-modal__video-reveal');
        await expect(videoReveal).toHaveClass(/is-(sweeping|revealed)/, { timeout: 10_000 });
        await expect(shareModal.locator('.share-modal__video')).toBeVisible();
        if (await videoReveal.evaluate((element) => element.classList.contains('is-sweeping'))) {
          const beam = shareModal.locator('.share-modal__reveal-beam');
          await expect(beam).toBeVisible();
          const startY = (await beam.boundingBox())?.y;
          await page.waitForTimeout(250);
          const nextY = (await beam.boundingBox())?.y;
          if (startY !== undefined && nextY !== undefined) {
            expect(nextY).toBeLessThan(startY);
          }
        }
        await expect(videoReveal).toHaveClass(/is-revealed/, { timeout: 5_000 });
        await expect(shareModal.locator('.share-modal__poster')).toHaveCSS('opacity', '0');
        await expect(shareModal.locator('.share-modal__poster')).toHaveJSProperty(
          'naturalWidth',
          1080
        );
        await expect(shareModal.locator('.share-modal__poster')).toHaveJSProperty(
          'naturalHeight',
          1920
        );
        const modalLayout = await shareModal.evaluate((element) => {
          const card = element
            .querySelector<HTMLElement>('.share-modal__card')!
            .getBoundingClientRect();
          const actionBar = element.querySelector<HTMLElement>('.share-modal__actions')!;
          const icon = element
            .querySelector<HTMLElement>('.share-modal__action-icon')!
            .getBoundingClientRect();
          const action = element.querySelector<HTMLButtonElement>('.share-modal__action')!;
          const actionStyle = getComputedStyle(action);
          const cardTransform = new DOMMatrix(
            getComputedStyle(element.querySelector<HTMLElement>('.share-modal__card')!).transform
          );
          const cardScale = Math.hypot(cardTransform.m11, cardTransform.m12, cardTransform.m13);
          const poster = element.querySelector<HTMLImageElement>('.share-modal__poster')!;
          return {
            viewportHeight: window.innerHeight,
            cardWithinViewport:
              card.left >= 0 &&
              card.right <= window.innerWidth &&
              card.top >= 0 &&
              card.bottom <= window.innerHeight,
            cardScale,
            iconWidth: icon.width,
            iconHeight: icon.height,
            actionBarScrolls: actionBar.scrollWidth > actionBar.clientWidth,
            actionDirection: actionStyle.flexDirection,
            actionRadius: actionStyle.borderRadius,
            actionShadow: actionStyle.boxShadow,
            actionTranslateY: new DOMMatrix(getComputedStyle(actionBar).transform).m42,
            posterWidth: poster.naturalWidth,
            posterHeight: poster.naturalHeight,
            zIndex: getComputedStyle(element).zIndex,
          };
        });
        expect(modalLayout.cardWithinViewport).toBe(true);
        expect(modalLayout.cardScale).toBeCloseTo(0.9, 2);
        await page.setViewportSize({ width: 1280, height: 900 });
        const desktopCard = shareModal.locator('.share-modal__card');
        const desktopModalLayout = await desktopCard.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const transform = new DOMMatrix(getComputedStyle(element).transform);
          return {
            scale: Math.hypot(transform.m11, transform.m12, transform.m13),
            withinViewport:
              rect.left >= 0 &&
              rect.right <= window.innerWidth &&
              rect.top >= 0 &&
              rect.bottom <= window.innerHeight,
          };
        });
        expect(desktopModalLayout.scale).toBeCloseTo(1.2, 2);
        expect(desktopModalLayout.withinViewport).toBe(true);
        await page.setViewportSize({ width: 450, height: 739 });
        expect(modalLayout.iconWidth).toBe(20);
        expect(modalLayout.iconHeight).toBe(20);
        expect(modalLayout.actionBarScrolls).toBe(false);
        expect(modalLayout.actionDirection).toBe('row');
        expect(Number.parseFloat(modalLayout.actionRadius)).toBeGreaterThan(100);
        expect(modalLayout.actionShadow).not.toBe('none');
        expect(modalLayout.actionTranslateY).toBeCloseTo(-modalLayout.viewportHeight * 0.03, 0);
        expect(modalLayout.posterWidth).toBe(1080);
        expect(modalLayout.posterHeight).toBe(1920);
        expect(modalLayout.zIndex).toBe('2147483647');

        const downloadPromise = page.waitForEvent('download');
        await savePhotoButton.click();
        const photoDownload = await downloadPromise;
        expect(photoDownload.suggestedFilename()).toBe(
          `${cardPositionBeforeReveal.figureId}-share.png`
        );

        const videoDownloadPromise = page.waitForEvent('download');
        await saveVideoButton.click();
        const videoDownload = await videoDownloadPromise;
        expect(videoDownload.suggestedFilename()).toMatch(
          new RegExp(`^${cardPositionBeforeReveal.figureId}-share\\.(mp4|webm)$`)
        );
        await shareModal.getByRole('button', { name: 'Close share screen' }).click();
      }
      const sparks = reveal.locator('.figure-unlock-sparks');
      await expect(sparks.locator('.figure-unlock-spark')).toHaveCount(40);
      await expect
        .poll(() =>
          sparks
            .locator('.figure-unlock-spark')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)
        )
        .toBe('figure-unlock-spark-burst');
      await expect
        .poll(() =>
          card
            .locator('.figure-unlock-card-face')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)
        )
        .toBe('figure-unlock-border-glow');
      await expect
        .poll(() =>
          card.evaluate((element) =>
            element
              .getAnimations({ subtree: true })
              .every((animation) => animation.playState === 'finished')
          )
        )
        .toBe(true);
      const cardPositionAfterReveal = await card.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const stage = element.closest('.figure-unlock-stage')!.getBoundingClientRect();
        const overlay = element.closest('.figure-unlock-overlay')!;
        const overlayRect = overlay.getBoundingClientRect();
        const overlayStyle = getComputedStyle(overlay);
        return {
          figureId: element.querySelector<HTMLCanvasElement>('.figure-unlock-glb-canvas')?.dataset
            .figureId,
          top: rect.top,
          stageTop: stage.top,
          stageHeight: stage.height,
          overlayTop: overlayRect.top,
          overlayHeight: overlayRect.height,
          overlayPosition: overlayStyle.position,
          overlayTransform: overlayStyle.transform,
          viewportHeight: window.innerHeight,
          scrollY: window.scrollY,
          visualViewportTop: window.visualViewport?.offsetTop,
          visualViewportHeight: window.visualViewport?.height,
        };
      });
      expect(
        Math.abs(cardPositionAfterReveal.top - cardPositionBeforeReveal.top),
        JSON.stringify({
          before: cardPositionBeforeReveal,
          after: cardPositionAfterReveal,
        })
      ).toBeLessThan(1);
      if (firstRevealedCardTop === null) {
        firstRevealedCardTop = cardPositionAfterReveal.top;
      } else {
        expect(
          Math.abs(cardPositionAfterReveal.top - firstRevealedCardTop),
          JSON.stringify({
            firstRevealedCardTop,
            current: cardPositionAfterReveal,
          })
        ).toBeLessThan(1);
      }
      if (cardIndex === 0) {
        const character = reveal.locator('.figure-unlock-glb-canvas');
        await expect(reveal.locator('.figure-unlock-portrait')).toBeVisible();
        await expect
          .poll(() =>
            character.evaluate((canvas) =>
              canvas.getAnimations().every((animation) => animation.playState === 'finished')
            )
          )
          .toBe(true);
        const characterLayout = await character.evaluate((canvas) => {
          const canvasRect = canvas.getBoundingClientRect();
          const faceRect = canvas.closest('.figure-unlock-card-front')!.getBoundingClientRect();
          const cardRect = canvas.closest('.figure-unlock-card')!.getBoundingClientRect();
          return {
            widthRatio: canvasRect.width / faceRect.width,
            cardWidthRatio: cardRect.width / window.innerWidth,
            verticalCenterRatio:
              (canvasRect.top + canvasRect.height / 2 - faceRect.top) / faceRect.height,
            fitsFace:
              canvasRect.left >= faceRect.left &&
              canvasRect.right <= faceRect.right &&
              canvasRect.top >= faceRect.top &&
              canvasRect.bottom <= faceRect.bottom,
          };
        });
        expect(characterLayout.widthRatio).toBeLessThan(0.8);
        expect(characterLayout.cardWidthRatio).toBeGreaterThan(0.75);
        expect(characterLayout.verticalCenterRatio).toBeGreaterThan(0.48);
        expect(characterLayout.verticalCenterRatio).toBeLessThan(0.52);
        expect(characterLayout.fitsFace).toBe(true);
      }
      const sparkRange = () =>
        sparks
          .locator('.figure-unlock-spark')
          .first()
          .evaluate((element) => {
            const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
            const cardWidth = element
              .closest('.figure-unlock-stage')
              .querySelector('.figure-unlock-card')
              .getBoundingClientRect().width;
            return Math.abs(matrix.m41) / cardWidth;
          });
      await expect.poll(sparkRange).toBeGreaterThan(1.4);
      await expect.poll(sparkRange).toBeLessThan(1.6);
      await reveal.getByRole('button', { name: /關閉.+解鎖動畫/ }).click();
      await expect(sync).toBeHidden();
      await expect(tour).toBeHidden();
    }

    const figurePaths = await page.evaluate(
      () =>
        window.mapBibleProgress
          ?.getBiblicalFigures()
          .map(({ id }) => `/asset/zion3d/characters/${id}.glb`) ?? []
    );
    await expect
      .poll(() => figurePaths.filter((path) => loadedFigureModels.has(path)).length, {
        timeout: 30_000,
      })
      .toBe(figurePaths.length);

    await expect(sync).toBeVisible();
    await expect(tour).toBeHidden();
    await expect(sync.getByRole('button', { name: '使用 Google 登入' })).toBeVisible();
    await sync.getByRole('button', { name: '以訪客模式繼續' }).click();
    await expect(sync).toBeHidden();
    await expect(tour).toBeVisible();
    await tour.getByRole('button', { name: '跳過導覽' }).click();

    await page.reload();
    await expect(page.locator('#startupLoader')).toBeHidden();
    await expect(checklist).toBeHidden();
    await expect(sync).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(
          () => JSON.parse(localStorage.getItem('mapbible-reading-progress') || '{}').completed
        )
      )
      .toEqual(['創世記:1', '創世記:2', '創世記:3', '創世記:4', '創世記:5']);
  });

  test('Skip dismisses all queued figure cards before onboarding continues', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');

    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    await expect(checklist).toBeVisible();
    await checklist.getByRole('button', { name: /^創世記，/ }).press('Shift+Enter');
    const editor = page.getByRole('dialog', { name: '創世記 章節進度' });
    for (let chapter = 1; chapter <= 5; chapter += 1) {
      await editor.getByRole('checkbox', { name: String(chapter), exact: true }).check();
    }
    await editor.getByRole('button', { name: '儲存進度' }).click();
    await checklist.getByRole('button', { name: '儲存進度' }).click();

    const reveal = page.getByRole('dialog', { name: /新角色解鎖/ });
    await expect(reveal).toBeVisible();
    await reveal.getByRole('button', { name: '跳過所有角色解鎖卡片' }).click();
    await expect(reveal).toBeHidden();
    await expect(page.getByRole('dialog', { name: '登入以同步讀經進度' })).toBeVisible();
  });
});

test.describe('touch reading progress', () => {
  test.use({ firstVisit: true, firstVisitProgress: true, hasTouch: true, isMobile: true });

  test('shows the touch-only book checklist hint', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    await expect(checklist.getByRole('status')).toHaveText(
      '點一下書卷切換整卷進度；長按可編輯個別章節。'
    );
    await expect(checklist.locator('.progress-checklist-intro-mobile')).toHaveText(
      '按住滑鼠拖曳可連續選取一段書卷。長按書卷可逐章修正。'
    );
    await expect(checklist.locator('.progress-checklist-intro-desktop')).toBeHidden();
    await expect(
      checklist.locator('#progressBookListView .progress-checklist-intro-line')
    ).toHaveCount(1);
    await expect(
      checklist.locator('#progressBookListView .progress-checklist-intro')
    ).not.toContainText('獎勵');
    await expect(checklist.locator('#progressBookListView')).toHaveCSS(
      'background-color',
      'rgb(255, 255, 255)'
    );
    await expect(checklist).toHaveCSS('overflow-y', 'auto');
    await expect(checklist.locator('#progressChecklistActions')).toHaveCSS('position', 'sticky');
    const bookGrid = checklist.locator('#progressBookChecklist .progress-book-grid').first();
    const bookGridWidth = await bookGrid.evaluate((element) => element.clientWidth);
    const bookButtonWidth = await bookGrid
      .locator('.progress-book-button')
      .first()
      .evaluate((element) => element.getBoundingClientRect().width);
    expect(bookButtonWidth).toBeLessThan(100);
    expect(bookGridWidth - bookButtonWidth * 3 - 24).toBeGreaterThan(0);

    const scrollGestureTarget = await checklist
      .locator('.progress-checklist-intro-mobile')
      .boundingBox();
    if (!scrollGestureTarget)
      throw new Error('Expected the mobile checklist instructions to be visible.');
    const touchX = scrollGestureTarget.x + scrollGestureTarget.width / 2;
    const touchY = scrollGestureTarget.y + scrollGestureTarget.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: touchX, y: touchY, id: 1 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: touchX, y: touchY - 140, id: 1 }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => checklist.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await checklist.evaluate((element) => element.scrollTo(0, 0));

    await checklist.getByRole('button', { name: /^創世記，/ }).press('Shift+Enter');
    const chapterEditor = page
      .getByRole('dialog', { name: '創世記 章節進度' })
      .locator('#progressChapterEditorView');
    await expect(chapterEditor).toHaveCSS('background-color', 'rgb(239, 246, 252)');
    await expect(chapterEditor.locator('.progress-checklist-intro-line')).toHaveCount(3);
    await expect(chapterEditor.locator('.progress-checklist-intro')).not.toContainText('獎勵');
    const chapterButtonMinHeight = await chapterEditor
      .locator('.progress-chapter-checkbox')
      .first()
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).minHeight));
    expect(chapterButtonMinHeight).toBeLessThan(38.4);
  });

  test('supports dragging across books with touch pointers', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    const books = checklist.locator('#progressBookChecklist .progress-book-button');
    const start = await books.nth(0).boundingBox();
    const end = await books.nth(2).boundingBox();
    if (!start || !end)
      throw new Error('Expected the first books to be visible for touch range selection.');
    await expect(books.nth(0)).toHaveCSS('touch-action', 'none');

    await page.evaluate(
      ({ startPoint, endPoint }) => {
        const startX = startPoint.x + startPoint.width / 2;
        const startY = startPoint.y + startPoint.height / 2;
        const endX = endPoint.x + endPoint.width / 2;
        const endY = endPoint.y + endPoint.height / 2;
        const startButton = document
          .elementFromPoint(startX, startY)
          ?.closest('.progress-book-button');
        if (!(startButton instanceof HTMLButtonElement))
          throw new Error('Touch drag did not start on a book.');
        const pointer = (clientX: number, clientY: number) => ({
          bubbles: true,
          cancelable: true,
          pointerId: 73,
          pointerType: 'touch',
          isPrimary: true,
          button: 0,
          clientX,
          clientY,
        });
        startButton.dispatchEvent(new PointerEvent('pointerdown', pointer(startX, startY)));
        document.dispatchEvent(new PointerEvent('pointermove', pointer(endX, endY)));
        document.dispatchEvent(new PointerEvent('pointerup', pointer(endX, endY)));
      },
      { startPoint: start, endPoint: end }
    );

    for (let index = 0; index < 3; index += 1) {
      await expect(books.nth(index)).toHaveClass(/is-complete/);
    }
    await expect(books.nth(3)).not.toHaveClass(/is-complete/);
  });

  test('auto-scrolls the checklist while a touch range is dragged toward the bottom', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');

    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    const books = checklist.locator('#progressBookChecklist .progress-book-button');
    const firstBook = await books.first().boundingBox();
    const actions = await checklist.locator('#progressChecklistActions').boundingBox();
    if (!firstBook || !actions)
      throw new Error('Expected the checklist and its action bar to be visible.');

    const touchX = firstBook.x + firstBook.width / 2;
    const touchY = firstBook.y + firstBook.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: touchX, y: touchY, id: 2 }],
    });
    try {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: touchX, y: actions.y + 8, id: 2 }],
      });
      await expect
        .poll(() => checklist.evaluate((element) => element.scrollTop))
        .toBeGreaterThan(0);
      await expect
        .poll(() => books.last().evaluate((button) => button.classList.contains('is-complete')))
        .toBe(true);
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    }
  });
});

test.describe('first visit page tours', () => {
  test.use({ firstVisit: true });

  async function expectCenteredTour(page: Page) {
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('Expected a configured browser viewport.');
    await expect
      .poll(
        async () => {
          const card = await page.locator('#mapTour .map-tour-card').boundingBox();
          if (!card) return Infinity;
          return Math.max(
            Math.abs(card.x + card.width / 2 - viewport.width / 2),
            Math.abs(card.y + card.height / 2 - viewport.height / 2)
          );
        },
        { timeout: 15_000 }
      )
      .toBeLessThanOrEqual(1);
  }

  test('centers the guide while highlighting each mobile control and remembers completion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const tour = page.locator('#mapTour');
    const next = tour.locator('#mapTourNext');
    const previous = tour.getByRole('button', { name: '上一步' });
    await expect(tour).toBeVisible();
    await expect(page.locator('#startupLoader')).toBeHidden();
    await expect(next).toBeFocused();
    await expect(previous).toBeDisabled();

    const targets = [
      ['主選單', '#menuBtn'],
      ['搜尋聖經地點', '#searchInputShell'],
      ['切換地圖圖層', '.map-type-control__toggle'],
      ['聖城 3D', '#mapEnterZion3DBtn'],
      ['聖經小幫手', '#bibleChatToggle'],
    ];
    for (const [index, [title, selector]] of targets.entries()) {
      await expect(tour.getByRole('heading', { name: title })).toBeVisible();
      await expect(tour.locator('#mapTourProgress')).toHaveText(`步驟 ${index + 1} / 5`);
      await expectCenteredTour(page);
      const target = page.locator(selector);
      await expect
        .poll(async () => {
          const [anchor, spotlight] = await Promise.all([
            target.boundingBox(),
            tour.locator('.map-tour-spotlight').boundingBox(),
          ]);
          if (!anchor || !spotlight) return false;
          return (
            spotlight.x <= anchor.x &&
            spotlight.y <= anchor.y &&
            spotlight.x + spotlight.width >= anchor.x + anchor.width - 1 &&
            spotlight.y + spotlight.height >= anchor.y + anchor.height - 1
          );
        })
        .toBe(true);
      if (index === 1) {
        await previous.click();
        await expect(tour.getByRole('heading', { name: '主選單' })).toBeVisible();
        await next.click();
      }
      await next.click();
    }
    await expect(tour).toBeHidden();
    await expect(page.locator('#menuBtn')).toBeFocused();
    await page.reload();
    await expect(page.locator('#startupLoader')).toBeHidden();
    await expect(tour).toBeHidden();
  });

  test('remembers skipping and can replay in English from settings', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('mapbible-app-settings', '{"language":"en"}')
    );
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const tour = page.locator('#mapTour');
    await expect(tour.getByRole('heading', { name: 'Main menu' })).toBeVisible();
    await tour.getByRole('button', { name: 'Skip tour' }).click();
    await page.reload();
    await expect(page.locator('#startupLoader')).toBeHidden();
    await expect(tour).toBeHidden();
    await page.locator('#menuBtn').click();
    await page.locator('#settingsmode').click();
    await page.getByRole('button', { name: 'Replay this page’s tour' }).click();
    await expect(tour.getByText('Step 1 of 5')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tour).toBeHidden();
  });

  test('offers a separate guide in every mode and replays the current page', async ({ page }) => {
    test.setTimeout(90_000);
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const tour = page.locator('#mapTour');
    const skip = tour.getByRole('button', { name: '跳過導覽' });
    const openMode = async (selector: string) => {
      await page.locator('#menuBtn').click();
      await page.locator(selector).click();
    };
    await expectCenteredTour(page);
    await skip.click();
    await openMode('#journeymode');
    await expect(tour.getByRole('heading', { name: '探索聖經旅程' })).toBeVisible();
    await expectCenteredTour(page);
    await skip.click();
    await expect(page.locator('#journeySubList')).toBeVisible();
    await page.locator('#backToMain').click();
    await page.locator('#geomode').click();
    await expect(tour.getByRole('heading', { name: '歷史時間軸' })).toBeVisible();
    await expectCenteredTour(page);
    await skip.click();

    for (const [selector, title, target] of [
      ['#familymode', '選擇族譜檢視', '#familyGenealogySelect'],
      ['#biomode', '選擇人物', '#bioPersonSelect'],
      ['#biblemode', '選擇書卷與章節', '#bibleSelectorGroup'],
    ]) {
      await openMode(selector);
      await expect(tour.getByRole('heading', { name: title })).toBeVisible();
      await expectCenteredTour(page);
      await expect(page.locator(target)).toBeVisible();
      await skip.click();
    }

    await openMode('#settingsmode');
    await page.getByRole('button', { name: '重看本頁導覽' }).click();
    await expect(tour.getByRole('heading', { name: '選擇書卷與章節' })).toBeVisible();
    await skip.click();
    await openMode('#mapmode');
    await expect(tour).toBeHidden();
    await openMode('#progressmode');
    await expect(tour.getByRole('heading', { name: '聖城資源' })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#progressVillageScene')).toHaveClass(/is-3d-ready/);
    await expectCenteredTour(page);
    await skip.click();
  });

  test('teaches timeline filters, person bars, and the bloodline branch arrow in the right views', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1500, height: 900 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const tour = page.locator('#mapTour');
    const next = tour.getByRole('button', { name: '下一步' });
    const spotlight = tour.locator('.map-tour-spotlight');
    await tour.getByRole('button', { name: '跳過導覽' }).click();
    await waitForReferenceData(page);
    await page.locator('#menuBtn').click();
    await page.locator('#familymode').click();
    await next.click();
    await next.click();
    await expect(tour.getByRole('heading', { name: '用圖例篩選人物' })).toBeVisible();
    const legend = page.locator('#lifespanLegendFilter');
    await expect(spotlight).toBeVisible();
    const legendBox = await legend.boundingBox();
    const spotlightBox = await spotlight.boundingBox();
    expect(spotlightBox?.x).toBeCloseTo((legendBox?.x ?? 0) - 4, 0);
    await next.click();
    await expect(tour.getByRole('heading', { name: '點選人物長條' })).toBeVisible();
    await expect(spotlight).toBeVisible();
    await tour.getByRole('button', { name: '完成導覽' }).click();

    await page.locator('.lifespan-bar-item').first().click();
    await expect(page.locator('#lifespanPersonModal')).toBeVisible();
    await page.locator('#closeLifespanPersonModal').click();
    const allPeople = legend.getByRole('button', { name: /全部人物/ });
    await allPeople.click();
    await expect(allPeople).toHaveClass(/font-semibold/);

    await page.locator('#familyGenealogySelect').selectOption('luke');
    await next.click();
    await next.click();
    await expect(tour.getByRole('heading', { name: '展開或收起後代' })).toBeVisible();
    await expect(spotlight).toBeVisible();
    const arrowBox = await spotlight.boundingBox();
    await tour.getByRole('button', { name: '完成導覽' }).click();
    if (!arrowBox) throw new Error('Missing spotlight on the branch arrow.');
    await page.mouse.click(arrowBox.x + arrowBox.width / 2, arrowBox.y + arrowBox.height / 2);
    const expanded = page.locator('.toggle-arrow.open');
    await expect(expanded).toHaveCount(1);
    await expanded.click();
    await expect(expanded).toHaveCount(0);
  });

  test('keeps the family lifespan timeline controls and year ruler pinned while scrolling', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    await page.locator('#mapTour').getByRole('button', { name: '跳過導覽' }).click();
    await expect(page.locator('#startupLoader')).toBeHidden();
    await waitForReferenceData(page);
    await page.locator('#menuBtn').click();
    await page.locator('#familymode').click();
    const familyTour = page.locator('#mapTour');
    if (await familyTour.isVisible()) {
      await familyTour.getByRole('button', { name: '跳過導覽' }).click();
    }

    const timeline = page.locator('#familyTimelineView');
    const toolbar = page.locator('.lifespan-timeline-toolbar');
    const ruler = page.locator('#lifespanRuler');
    await expect(toolbar).toBeVisible();
    await expect(ruler).toContainText(/BC|AD/);
    const pinnedPositions = await timeline.evaluate(async (element) => {
      element.scrollTop = 320;
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      const bounds = (selector: string) => {
        const rect = element.querySelector(selector)!.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom };
      };
      const viewportTop = element.getBoundingClientRect().top;
      return {
        scrollTop: element.scrollTop,
        viewportTop,
        paddingTop: Number.parseFloat(getComputedStyle(element).paddingTop),
        toolbar: bounds('.lifespan-timeline-toolbar'),
        ruler: bounds('#lifespanRuler'),
      };
    });

    expect(pinnedPositions.scrollTop).toBeGreaterThan(0);
    expect(pinnedPositions.toolbar.top).toBeCloseTo(
      pinnedPositions.viewportTop + pinnedPositions.paddingTop,
      0
    );
    expect(pinnedPositions.ruler.top).toBeGreaterThanOrEqual(pinnedPositions.toolbar.bottom - 1);
    expect(pinnedPositions.ruler.top).toBeLessThan(pinnedPositions.toolbar.bottom + 2);

    await page.setViewportSize({ width: 393, height: 852 });
    const mobileSpacing = await timeline.evaluate((element) => {
      const viewport = element.getBoundingClientRect();
      const toolbar = element.querySelector('.lifespan-timeline-toolbar')!.getBoundingClientRect();
      return {
        paddingTop: Number.parseFloat(getComputedStyle(element).paddingTop),
        toolbarTop: toolbar.top,
        viewportTop: viewport.top,
      };
    });
    expect(mobileSpacing.paddingTop).toBe(0);
    expect(mobileSpacing.toolbarTop).toBeCloseTo(mobileSpacing.viewportTop, 0);
  });

  test('opens the Genesis 2:11 link menu and resumes at Genesis 1:1 after the Bible practice', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');
    const tour = page.locator('#mapTour');
    await tour.getByRole('button', { name: '跳過導覽' }).click();
    await page.locator('#menuBtn').click();
    await page.locator('#biblemode').click();
    for (let step = 0; step < 2; step++) {
      await tour.getByRole('button', { name: '下一步' }).click();
    }
    await tour.getByRole('button', { name: '開始練習' }).click();
    const practice = page.locator('#bibleTourPractice');
    await expect(tour).toBeHidden();
    await expect(practice.getByRole('status')).toContainText('請開啟創世記第 2 章');
    await page.locator('#btnSelectChapter').click();
    await page
      .locator('#menuChapterSelection')
      .getByRole('button', { name: '2', exact: true })
      .click();
    await expect(practice.getByRole('button', { name: '跳過練習' })).toBeVisible();
    await page
      .locator('#menuVerseSelection')
      .getByRole('button', { name: '1', exact: true })
      .click();
    const exampleLink = page
      .locator('#col-cuv .verse-line-11')
      .getByRole('button', { name: '哈腓拉', exact: true });
    await expect(exampleLink).toBeInViewport();
    await expect(practice.getByRole('status')).toContainText('創世記 2:11');
    const finish = practice.getByRole('button', { name: '完成並返回創世記 1:1' });
    await expect(finish).toBeHidden();
    await exampleLink.press('Enter');
    const actions = page.locator('#dualMatchPopup');
    await expect(actions.getByRole('button', { name: /地點/ })).toBeVisible();
    await expect(practice.getByRole('status')).toContainText('不同連結提供的選項可能不同');
    await finish.click();
    await expect(practice).toBeHidden();
    await expect(actions).toBeHidden();
    await expect(page.locator('#btnSelectBook')).toContainText('創世記');
    await expect(page.locator('#btnSelectChapter')).toContainText('第 1 章');
    await expect(page.locator('#col-cuv .verse-line-1')).toBeInViewport();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('mapbible-page-tour-seen:bible')))
      .toBe('1');
  });
});

test('opens a quiz hint before answering from the mobile footer', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.locator('.zion-side-dock [data-zion-panel="quiz"]').click();

  const quiz = page.getByRole('dialog', { name: '📖 聖經問答' });
  await expect(quiz.locator('.progress-minigame-option')).toHaveCount(4);
  const quizPanelLayout = await quiz.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const dock = document.querySelector('.zion-side-dock')!.getBoundingClientRect();
    return {
      heightRatio: rect.height / window.innerHeight,
      bottom: rect.bottom,
      dockTop: dock.top,
    };
  });
  expect(quizPanelLayout.heightRatio).toBeCloseTo(0.7, 1);
  expect(quizPanelLayout.bottom).toBeLessThan(quizPanelLayout.dockTop);
  await quiz.getByRole('tab', { name: /地理/ }).click();
  await expect(quiz.getByRole('tab', { name: /地理/ })).toHaveAttribute('aria-selected', 'true');
  await expect(quiz.locator('.progress-minigame-option')).toHaveCount(4);
  const prompt = await quiz.locator('#miniGamePrompt').innerText();
  const next = quiz.getByRole('button', { name: '換一題' });
  await next.click();
  await expect(quiz.locator('#miniGamePrompt')).not.toHaveText(prompt);
  const hint = quiz.getByRole('button', { name: '提示：前往相關經文' });
  await expect(hint).toBeVisible();
  const left = await hint.boundingBox();
  const right = await next.boundingBox();
  expect(
    left &&
      right &&
      left.x + left.width <= right.x &&
      Math.abs(left.y + left.height / 2 - right.y - right.height / 2) < 1
  ).toBe(true);

  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    const jump = app.jumpToBible;
    app.jumpToBible = (book, chapter, verse) => {
      document.body.dataset.quizHint = JSON.stringify({ book, chapter, verse });
      jump(book, chapter, verse);
    };
  });
  await hint.click();
  await expect(quiz).toBeHidden();
  const reference = JSON.parse(
    (await page.locator('body').getAttribute('data-quiz-hint')) || 'null'
  );
  expect(reference.verse).toBeGreaterThan(0);
  await expect(page.locator('#btnSelectBook')).toContainText(reference.book);
  await expect(page.locator('#btnSelectChapter')).toContainText(`第 ${reference.chapter} 章`);
  await expect(page.locator(`#col-cuv .verse-line-${reference.verse}`).first()).toBeInViewport();
});

test.describe('mobile Zion settings dock', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('tapping the top settings icon opens settings', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await routeReferenceFeeds(page, () => false);
    await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
    await page.goto('/');
    await expect(page.locator('#startupLoader')).toBeHidden();
    await page.getByRole('button', { name: '聖城 3D', exact: true }).click();

    const settingsButton = page.locator('#zionHudSettingsBtn');
    await expect(settingsButton).toBeVisible({ timeout: 20_000 });
    const buttonBounds = await settingsButton.boundingBox();
    if (!buttonBounds) throw new Error('Expected the Zion settings button to be visible.');
    const touchX = buttonBounds.x + buttonBounds.width / 2;
    const touchY = buttonBounds.y + buttonBounds.height * 0.3;
    const hitTargetButtonId = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.id,
      { x: touchX, y: touchY }
    );
    expect(hitTargetButtonId).toBe('zionHudSettingsBtn');

    await page.touchscreen.tap(touchX, touchY);
    await expect(page.locator('#appSettingsDialog')).toBeVisible();
  });
});

test('opens a Bible verse from the Story Mode dialogue citation', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  const atlas = page.waitForResponse('**/assets/maps/exodus_hand_map.jpg');
  await page.getByRole('button', { name: '進入戰役' }).click();
  expect((await atlas).ok()).toBe(true);
  await expect(page.getByRole('dialog', { name: '離開蘭塞' })).toBeVisible();
  await page.getByRole('link', { name: '出埃及記 12:37' }).click();
  await expect(page.locator('#bibleReaderContainer')).toBeVisible();
});

test.skip('launches the extended Exodus campaign with its Jordan goal', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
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
  await page.locator('[data-campaign-battle-id="exodus_long"]').click();
  await expect(page.getByRole('dialog', { name: '離開西奈' })).toBeVisible();
  await page.getByRole('button', { name: '繼續戰役' }).click();
  await page.getByRole('button', { name: '確定（繼續直式遊玩）' }).click();
  await expect(page.locator('.exodus-objective-heading strong')).toHaveText(
    '抵達摩押平原（約但河東）'
  );
  await page.getByRole('button', { name: '技能' }).click();
  await expect(page.getByRole('button', { name: '分開紅海' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '安撫百姓' })).toBeVisible();
});

test('opens the tactical campaign from the mobile story dock and moves Moses on the canvas', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  const storyPreviews = page.waitForResponse('**/assets/maps/story-preview-atlas.webp');
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  expect((await storyPreviews).ok()).toBe(true);
  await expect(page.locator('#zionStoryMode [data-story-stage]')).toHaveCount(7);
  await expect(page.locator('#zionStoryMode .zion-story-star-preview')).toHaveCount(7);
  await expect(page.locator('#zionStoryMode .zion-story-card.is-locked')).toHaveCount(6);
  await expect(page.locator('#zionStoryMode .zion-story-card.is-unlocked')).toHaveCount(1);
  await expect(
    page.locator('#zionStoryMode .zion-story-card.is-unlocked #zionCampaignLaunch')
  ).toBeEnabled();
  await expect(page.locator('#zionStoryMode [data-campaign-battle-id="exodus_2"]')).toHaveCount(0);
  await expect(page.locator('#zionStoryMode [data-campaign-battle-id="exodus_long"]')).toHaveCount(0);
  await expect(page.locator('#zionStoryMode .zion-story-card.is-locked button')).toHaveCount(6);
  await expect(
    page.locator('#zionStoryMode .zion-story-card.is-locked button:disabled')
  ).toHaveCount(6);
  await expect(page.locator('#zionStoryMode .zion-story-preview').first()).toHaveCSS(
    'background-image',
    /story-preview-atlas\.webp/
  );
  await expect(page.locator('.zion-side-dock [data-zion-panel="quiz"]')).toBeVisible();
  await expect(page.locator('.zion-side-dock [data-zion-panel="achievements"]')).toBeVisible();
  await expect(page.locator('#zionMissionObjectivesBtn')).toBeHidden();
  const atlas = page.waitForResponse('**/assets/maps/exodus_hand_map.jpg');
  await page.route('https://docs.google.com/spreadsheets/**', async (route) => {
    const gid = new URL(route.request().url()).searchParams.get('gid');
    const feed = gid === '1737040092' ? 'script' : gid === '1894431841' ? 'map' : null;
    if (!feed) {
      await route.abort();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'access-control-allow-origin': '*' },
      body: readFileSync(`public/data/${feed}.csv`, 'utf8'),
    });
  });
  const scriptRequest = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get('gid') === '1737040092'
  );
  const launchButton = page.locator('#zionCampaignLaunch');
  await launchButton.click();
  await scriptRequest;
  await expect(launchButton).toHaveText('加載戰場中');
  await expect(launchButton).toBeDisabled();
  await expect(page.locator('#zionStoryMode')).toBeVisible();
  await expect(page.locator('#zionExodusCampaign')).toBeHidden();
  expect((await atlas).ok()).toBe(true);
  await expect(page.getByRole('dialog', { name: '離開蘭塞' })).toBeVisible();
  await expect(page.locator('#zionPanelMinigames > .zion-panel-header')).toBeHidden();
  await page.getByRole('button', { name: '繼續戰役' }).click();
  const introDialog = page.locator('.exodus-caocao-dialog:visible');
  for (const label of ['繼續 ▶', '繼續 ▶', '開始行軍']) {
    await introDialog.getByRole('button', { name: label }).press('Enter');
  }
  await page.getByRole('button', { name: '確定（繼續直式遊玩）' }).click();
  const board = page.locator('#zionBattleGrid');
  await expect
    .poll(() =>
      board.evaluate(
        (canvas: HTMLCanvasElement) => canvas.getContext('2d')?.getImageData(16, 16, 1, 1).data[3]
      )
    )
    .toBe(255);
  const mapArtworkMatches = await page
    .locator('.exodus-minimap canvas')
    .evaluate(async (canvas: HTMLCanvasElement) => {
      const image = new Image();
      image.src = '/assets/maps/exodus_hand_map.jpg';
      await image.decode();
      const reference = document.createElement('canvas');
      reference.width = canvas.width;
      reference.height = canvas.height;
      const context = reference.getContext('2d');
      const actualContext = canvas.getContext('2d');
      if (!context || !actualContext) return false;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, reference.width, reference.height);
      const actual = actualContext.getImageData(180, 10, 1, 1).data;
      const expected = context.getImageData(180, 10, 1, 1).data;
      return Array.from(actual)
        .slice(0, 3)
        .every((channel, index) => Math.abs(channel - expected[index]) <= 4);
    });
  expect(mapArtworkMatches).toBe(true);
  const supplies = page.getByRole('meter', { name: '糧水補給' });
  await expect(supplies).toHaveAttribute('aria-valuenow', '12');
  await expect(supplies).toBeVisible();
  await expect(page.getByRole('region', { name: '戰役進度' })).toContainText('抵達西奈山');
  await expect(page.getByText('隊伍抵達')).toBeVisible();
  await expect(
    page.getByRole('region', { name: '摩西行動' }).locator('.exodus-vitals')
  ).toBeVisible();
  const boardHeight = (await board.boundingBox())?.height ?? 0;
  expect(boardHeight).toBeGreaterThan(650);
  await board.press('+');
  await board.press('Home');
  await board.press('ArrowUp');
  await board.press('Enter');
  const mosesActions = page.getByRole('region', { name: '摩西行動' });
  await expect(mosesActions).toContainText('已移動');
  await expect(mosesActions).toContainText('已待命');
  await page.locator('.exodus-objective-btn').click();
  await expect(page.getByText('勝利條件', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '關閉' }).click();
  await page.locator('.exodus-menu-button').click();
  await page.locator('.exodus-menu-list').getByRole('button', { name: /設定/ }).click();
  await page.getByRole('button', { name: '顯示方格：開' }).click();
  await expect(page.getByRole('button', { name: '顯示方格：關' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await page.getByRole('button', { name: '移動速度：正常' }).click();
  await page.locator('.exodus-menu-button').click();
  await page.locator('.exodus-menu-list').getByRole('button', { name: /設定/ }).click();
  await page.getByRole('button', { name: /結束回合/ }).click();
  await expect(page.getByText('回合 2/40')).toBeVisible();
  await expect(supplies).toHaveAttribute('aria-valuenow', '10');
  await page.screenshot({ path: 'test-results/exodus-supply-mobile.png' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(supplies).toBeVisible();
  const desktopSupplyBounds = await supplies.boundingBox();
  const desktopBoardBounds = await board.boundingBox();
  const desktopObjectiveBounds = await page.getByRole('region', { name: '戰役進度' }).boundingBox();
  const desktopMinimapBounds = await page.locator('.exodus-minimap').boundingBox();
  expect(desktopSupplyBounds && desktopBoardBounds).toBeTruthy();
  expect(desktopObjectiveBounds && desktopMinimapBounds).toBeTruthy();
  expect(desktopMinimapBounds!.x).toBeGreaterThan(desktopBoardBounds!.x);
  expect(desktopMinimapBounds!.y).toBeGreaterThan(desktopBoardBounds!.y);
  expect(desktopSupplyBounds!.x + desktopSupplyBounds!.width).toBeLessThanOrEqual(1280);
  await page.screenshot({ path: 'test-results/exodus-supply-desktop.png' });
  await page.locator('.exodus-menu-button').click();
  await page
    .locator('.exodus-menu-list')
    .getByRole('button', { name: /返回主地圖/ })
    .click();
  await expect(page.locator('#zionPanelMinigames')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  await page.locator('[data-campaign-battle-id="exodus_1"]').click();
  await expect(page.getByRole('dialog', { name: '離開蘭塞' })).toBeVisible();
  await page.getByRole('button', { name: '繼續戰役' }).click();
  await expect(page.getByRole('region', { name: '戰前對話' })).toContainText(
    '十災之後'
  );
});

test('loads all bundled reference datasets when Google Sheets are unavailable', async ({
  page,
}) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page).toHaveTitle('聖經地理全集');
  await waitForReferenceData(page);
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await expect(page.locator('.leaflet-marker-icon, .marker-cluster').first()).toBeVisible();
  await expect
    .poll(async () =>
      page
        .locator('.leaflet-marker-icon')
        .first()
        .evaluate((image) => (image as HTMLImageElement).naturalWidth)
    )
    .toBeGreaterThan(0);
  await expect(page.locator('#startupLoader')).toBeHidden();
  await expect(
    page.locator('.leaflet-offlineWorld-pane path:not([d="M0 0"])').first()
  ).toBeVisible();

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

  const genealogy = page.locator('#familyGenealogySelect');
  await expect(genealogy).toHaveValue('lifespan');

  await genealogy.selectOption('matthew');
  await expect(genealogy).toHaveValue('matthew');
  await page.waitForFunction(
    () =>
      window.bibleFamilyTree?.[0]?.personID === 'Abraham001' &&
      window.bibleFamilyTree?.[window.bibleFamilyTree.length - 1]?.personID === 'Jesus001'
  );

  await genealogy.selectOption('luke');
  await expect(genealogy).toHaveValue('luke');
  await page.waitForFunction(
    () =>
      window.bibleFamilyTree?.[0]?.personID === 'Adam001' &&
      window.bibleFamilyTree?.[window.bibleFamilyTree.length - 1]?.personID === 'Jesus002'
  );
});

test('wraps ethnic-link explanation above the action buttons on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await page.evaluate(() => window.openBibleWithVerse('創世記49:16'));

  const ethnicLink = page.locator('#col-cuv .verse-line-16 .dual-ethnic-link').first();
  await expect(ethnicLink).toBeVisible();
  await ethnicLink.click();

  const popup = page.locator('#dualMatchPopup');
  const notice = page.locator('#dualEthnicNotice');
  await expect(popup).toBeVisible();
  await expect(notice).toHaveText('此處指民族/支派，\n非本人');
  const layout = await page.evaluate(() => {
    const popupRect = document.getElementById('dualMatchPopup').getBoundingClientRect();
    const noticeRect = document.getElementById('dualEthnicNotice').getBoundingClientRect();
    const buttonRowRect = document.getElementById('btnDualPerson').parentElement.getBoundingClientRect();
    return {
      popupRight: popupRect.right,
      popupBottom: popupRect.bottom,
      noticeWidth: noticeRect.width,
      buttonRowWidth: buttonRowRect.width,
      noticeBottom: noticeRect.bottom,
      buttonsTop: buttonRowRect.top,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
  expect(layout.popupRight).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.popupBottom).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.noticeWidth).toBeGreaterThanOrEqual(layout.buttonRowWidth - 1);
  expect(layout.buttonsTop).toBeGreaterThanOrEqual(layout.noticeBottom);
});

test('shows the ethnic-place notice only for an ethnic location link', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();

  const notice = page.locator('#locEthnicNotice');
  await page.evaluate(() => {
    window.eval("showInfo({ name: '約但河', en: 'Jordan River', history: '', pos: [31.8, 35.5] })");
  });
  await expect(page.locator('#locName')).toHaveText('約但河');
  await expect(notice).toBeHidden();

  await page.evaluate(() => {
    window.eval("showInfo({ name: '以東', en: 'Edom', history: '', pos: [30.5, 35.5] }, { isEthnic: true })");
  });
  await expect(page.locator('#locName')).toHaveText('以東');
  await expect(notice).toBeVisible();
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
  await expect(
    page.locator('.leaflet-offlineWorld-pane path:not([d="M0 0"])').first()
  ).toBeVisible();
  await expect(page.locator('#menuBtn')).toBeVisible();
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#bibleReaderContainer')).toHaveClass(/active/);
  await expect.poll(async () => page.locator('#bibleReadingArea').innerText()).toContain('起初');
  await expect(page.locator('#offlineAccessStatus')).toContainText('可離線使用');
});

test('reorders desktop Bible translations by dragging their tabs', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();

  const tabs = page.locator('#bibleVersionTabs .bible-version-tab');
  await expect(tabs).toHaveCount(2);
  await expect(page.locator('#bibleReadingArea .bible-column')).toHaveCount(2);
  await tabs
    .filter({ has: page.getByRole('button', { name: '前往KJV' }) })
    .dragTo(tabs.filter({ has: page.getByRole('button', { name: '前往和合本' }) }));

  await expect
    .poll(() =>
      page
        .locator('#bibleVersionTabs .bible-version-tab')
        .evaluateAll((items) => items.map((item) => item.getAttribute('data-version')))
    )
    .toEqual(['kjv', 'cuv']);
  await expect
    .poll(() =>
      page
        .locator('#bibleReadingArea .bible-column')
        .evaluateAll((columns) => columns.map((column) => column.querySelector('[id^="col-"]')?.id))
    )
    .toEqual(['col-kjv', 'col-cuv']);
  const firstColumn = page.locator('#bibleReadingArea .bible-column').first();
  const lastColumn = page.locator('#bibleReadingArea .bible-column').last();
  await expect(firstColumn.locator('.bible-progress-check')).toHaveCount(0);
  await expect(lastColumn.locator('.bible-progress-check')).toBeVisible();
  const desktopProgressPosition = await lastColumn
    .locator('.bible-header-with-progress')
    .evaluate((header) => {
      const bounds = header.getBoundingClientRect();
      const checkbox = header.querySelector('.bible-progress-check')!.getBoundingClientRect();
      return bounds.right - checkbox.right;
    });
  expect(desktopProgressPosition).toBeLessThanOrEqual(26);
});

test('mobile biography search matches Bible reader width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => true);
  await page.goto('/');
  await waitForReferenceData(page);

  await page.evaluate(() => window.changeMode?.('bible'));
  const columnTitlePadding = await page
    .locator('.bible-column-title')
    .first()
    .evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingLeft));
  expect(columnTitlePadding).toBeGreaterThanOrEqual(12);
  const bibleHeaderLayout = await page
    .locator('.bible-header-with-progress')
    .first()
    .evaluate((header) => {
      const headerBounds = header.getBoundingClientRect();
      const titleTextBounds = header
        .querySelector('.bible-column-title > span')!
        .getBoundingClientRect();
      const progressBounds = header.querySelector('.bible-progress-check')!.getBoundingClientRect();
      return {
        titleTextOffset: titleTextBounds.left - headerBounds.left,
        progressRightOffset: headerBounds.right - progressBounds.right,
        progressCenterOffset:
          progressBounds.top +
          progressBounds.height / 2 -
          (headerBounds.top + headerBounds.height / 2),
      };
    });
  expect(bibleHeaderLayout.titleTextOffset).toBeGreaterThanOrEqual(12);
  expect(bibleHeaderLayout.progressRightOffset).toBeLessThanOrEqual(8);
  expect(bibleHeaderLayout.progressCenterOffset).toBeGreaterThanOrEqual(-4);
  expect(bibleHeaderLayout.progressCenterOffset).toBeLessThanOrEqual(-1);
  const addVersionButton = page.locator('#addBibleVersionTab');
  const addButtonIcon = addVersionButton.locator('svg');
  await expect(addButtonIcon).toBeVisible();
  const outerIconScale = await addButtonIcon.locator('g').nth(0).getAttribute('transform');
  expect(outerIconScale).toBeNull();
  await expect(addButtonIcon.locator('g').nth(1)).toHaveAttribute(
    'transform',
    'translate(2.4 2.4) scale(0.8)'
  );
  const addButtonIconWidth = await addButtonIcon.evaluate(
    (element) => element.getBoundingClientRect().width
  );
  expect(addButtonIconWidth).toBeGreaterThan(33);
  const addButtonStyle = await addVersionButton.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      borderWidth: style.borderWidth,
      translateY: new DOMMatrixReadOnly(style.transform).m42,
    };
  });
  expect(addButtonStyle.borderWidth).toBe('0px');
  expect(addButtonStyle.translateY).toBe(2);
  await addVersionButton.click();
  const downloadButton = page.locator('#bibleVersionAddMenu [data-download-bible-version="bbe"]');
  await expect(downloadButton.locator('xpath=..').locator('.bible-version-name')).toHaveText(
    'BBE'
  );
  await expect(downloadButton).toHaveText('下載');
  const downloadButtonHeight = await downloadButton.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  expect(downloadButtonHeight).toBeLessThanOrEqual(28);
  const downloadButtonRadius = await downloadButton.evaluate(
    (element) => getComputedStyle(element).borderRadius
  );
  expect(downloadButtonRadius).toMatch(/px$/);
  expect(Number.parseFloat(downloadButtonRadius)).toBeGreaterThan(0);
  await page.locator('#addBibleVersionTab').click();
  const bibleSearchWidth = await page
    .locator('#searchInputShell')
    .evaluate((element) => element.getBoundingClientRect().width);
  await page.evaluate(() => window.changeMode?.('bio'));
  await expect(page.locator('#bioModeContainer')).toHaveClass(/active/);
  await expect(page.locator('body')).toHaveClass(/bio-active/);
  const bioSearchWidth = await page
    .locator('#searchInputShell')
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(bioSearchWidth).toBe(bibleSearchWidth);
  const bibleLinkModeGroup = page.locator('#bibleLinkModeGroup');
  await expect(bibleLinkModeGroup).toBeVisible();
  await expect(page.locator('#bioModeContainer .bio-mode-link-toggles')).toBeHidden();
  await expect(page.locator('#btnBiblePeople')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#btnBiblePeople').click();
  await expect(page.locator('#btnBiblePeople')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#bioTogglePeople')).toHaveAttribute('aria-pressed', 'false');
  await page.setViewportSize({ width: 800, height: 844 });
  await expect(bibleLinkModeGroup).toBeHidden();
  await expect(page.locator('#bioModeContainer .bio-mode-link-toggles')).toBeVisible();
  const desktopSearchWidth = await page
    .locator('#searchInputShell')
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(desktopSearchWidth).toBeLessThanOrEqual(24 * 16);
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
    search: document.querySelector('#searchInputShell')?.getBoundingClientRect().width ?? 0,
    viewportWidth: window.innerWidth,
  }));
  expect(searchWidths.search).toBeGreaterThan(100);
  expect(searchWidths.search).toBeLessThanOrEqual(
    Math.min(searchWidths.viewportWidth * 0.55, searchWidths.viewportWidth - 200)
  );

  const informationPanel = page.locator('#bibleInformationArea');
  await expect(page.locator('#btnBibleInformationMode')).toHaveText('資料');
  await page.locator('#btnBibleInformationMode').click();
  await expect(linkModeGroup).toBeHidden();
  await expect(page.locator('#btnBibleBookInformationTab')).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(informationPanel.locator('.bible-information-section')).toHaveCount(3);
  await expect(informationPanel).toContainText('創世記描寫世界與人類的起源');
  await expect(informationPanel.locator('.bible-information-section').nth(1)).toContainText(
    '成書時期'
  );
  await expect(informationPanel.locator('.bible-information-section').nth(2)).toContainText(
    '資料來源'
  );
  await expect(
    informationPanel
      .locator('.bible-information-section')
      .nth(2)
      .locator('.bible-information-source-link a')
  ).toHaveAttribute('href', 'https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT00.htm');
  await expect(informationPanel.locator('.bible-information-card')).toHaveCount(0);
  await page.locator('#btnBibleChapterInformationTab').click();
  await expect(page.locator('#btnBibleChapterInformationTab')).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(informationPanel).toContainText('創世記 第 1 章');
  await expect(informationPanel.locator('.bible-information-card')).toHaveCount(1);
  await expect(
    informationPanel.locator('.bible-information-card .bible-information-source-link a')
  ).toHaveAttribute('href', 'https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT01.htm');
  await expect(informationPanel).not.toContainText('本卷以創造與人類起源開篇');
  await page.locator('#btnBibleBookInformationTab').click();
  await page.locator('#btnBibleChapterInformationTab').click();
  await expect(informationPanel.locator('.bible-information-card')).toHaveCount(1);
  await page.locator('#btnBibleScriptureMode').click();
  await expect(linkModeGroup).toBeVisible();

  await page.locator('#btnSelectNewTestament').click();
  const johnBookButton = page
    .locator('#menuBookSelection')
    .getByRole('button', { name: '約', exact: true });
  await expect(johnBookButton).toBeVisible();
  await johnBookButton.click();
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
    'Original test summary.'
  );
  await expect(firstBookSection.locator('.bible-information-text').nth(3)).toHaveText(
    '1:1–2:3 Test outline；\n2:4–4:26 second section.'
  );
  await expect(
    informationPanel
      .locator('.bible-information-section')
      .nth(2)
      .locator('.bible-information-field a')
  ).toHaveAttribute('href', 'https://www.ccbiblestudy.org/index-T.htm');
  const outlineReferences = firstBookSection
    .locator('.bible-information-text')
    .nth(3)
    .locator('.bible-information-reference');
  await expect(outlineReferences).toHaveText(['1:1', '2:3', '2:4', '4:26']);
  await outlineReferences.nth(3).click();
  await expect(page.locator('#btnSelectChapter')).toContainText('第 4 章');
  await expect(page.locator('#col-cuv .verse-line-26')).toBeVisible();
  await page.locator('#btnBibleInformationMode').click();
  await page.locator('#btnBibleBookInformationTab').click();
  await firstBookSection
    .locator('.bible-information-text')
    .nth(3)
    .locator('.bible-information-reference')
    .nth(1)
    .click();
  await expect(page.locator('#btnBibleScriptureMode')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#btnSelectChapter')).toContainText('第 2 章');
  await expect(page.locator('#col-cuv .verse-line-3')).toBeVisible();
  await page.locator('#btnSelectChapter').click();
  await page.locator('#menuChapterSelection button').nth(2).click();
  await page.locator('#btnBibleInformationMode').click();
  await page.locator('#btnBibleChapterInformationTab').click();
  await expect(informationPanel).toContainText('約翰福音 第 3 章');
  await expect(informationPanel.locator('.bible-information-card a[href="#"]')).toContainText(
    '創世記1:1-3'
  );
  await expect(
    informationPanel.locator('.bible-information-card .bible-information-source-link a')
  ).toHaveAttribute('href', 'https://www.ccbiblestudy.org/New%20Testament/43John/43CT03.htm');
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

test('book selector shows full names on desktop and compact names on mobile', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.evaluate(() => {
    const app = window as Window & {
      jumpToBible: (book: string, chapter: number, verse: number) => void;
    };
    app.jumpToBible('創世記', 1, 1);
  });
  const selector = page.locator('#btnSelectBook');
  await selector.click();
  const books = page.locator('#menuBookSelection');
  await expect(books.getByRole('heading', { name: '選擇經卷' })).toHaveCount(0);
  const samuel = books.locator('button').filter({ hasText: '撒母耳記上' }).first();
  await expect(samuel).toBeVisible();
  await expect(samuel.locator('.bible-book-name-full')).toBeVisible();
  await expect(samuel.locator('.bible-book-name-short')).toBeHidden();
  await expect(books.locator('.bible-book-category-grid')).toHaveCSS(
    'grid-template-columns',
    /.+\s.+/
  );
  for (const [column, groups] of [
    [0, ['摩西五經', '歷史書', '智慧文學與詩歌']],
    [1, ['大先知書', '小先知書']],
  ] as const) {
    await expect(
      books.locator('.bible-book-category-column').nth(column).locator('.bible-book-category')
    ).toHaveCount(groups.length);
    const actualGroups = await books
      .locator('.bible-book-category-column')
      .nth(column)
      .locator('.bible-book-category')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-book-group')));
    expect(actualGroups).toEqual(groups);
  }
  expect(
    await books
      .locator('[data-book-group="歷史書"] .bible-book-grid')
      .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
  ).toBe(6);

  await page.locator('#btnSelectNewTestament').click();
  for (const [column, groups] of [
    [0, ['福音書', '歷史與使徒行傳', '保羅書信']],
    [1, ['一般書信', '啟示錄']],
  ] as const) {
    await expect(
      books.locator('.bible-book-category-column').nth(column).locator('.bible-book-category')
    ).toHaveCount(groups.length);
    const actualGroups = await books
      .locator('.bible-book-category-column')
      .nth(column)
      .locator('.bible-book-category')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-book-group')));
    expect(actualGroups).toEqual(groups);
  }
  expect(
    await books
      .locator('[data-book-group="保羅書信"] .bible-book-grid')
      .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
  ).toBe(6);

  const overlay = page.locator('#bibleDropdownOverlay');
  await page.locator('#btnSelectNewTestament').click();
  await expect(overlay).toHaveClass(/hidden/);
  await selector.click();
  await expect(overlay).not.toHaveClass(/hidden/);
  await page.locator('#btnSelectOldTestament').click();
  await expect(books.locator('[data-book-group="摩西五經"]')).toBeVisible();
  await page.locator('#btnSelectOldTestament').click();
  await expect(overlay).toHaveClass(/hidden/);
  await selector.click();
  await page.locator('#btnSelectNewTestament').click();

  await page.setViewportSize({ width: 390, height: 844 });
  const bookPickerOverflow = () =>
    books.evaluate((element) => element.scrollHeight - element.clientHeight);
  expect(await bookPickerOverflow()).toBeLessThanOrEqual(1);
  await expect(books.getByRole('heading', { name: '選擇經卷' })).toHaveCount(0);
  const john = books.locator('button').filter({ hasText: '約翰福音' }).first();
  await expect(john.locator('.bible-book-name-full')).toBeHidden();
  await expect(john.locator('.bible-book-name-short')).toBeVisible();
  await page.locator('#btnSelectOldTestament').click();
  expect(await bookPickerOverflow()).toBeLessThanOrEqual(1);
  await page.locator('#btnSelectNewTestament').click();
  expect(await bookPickerOverflow()).toBeLessThanOrEqual(1);
});

test('downloads and reads the WEB Bible translation', async ({ page }) => {
  test.setTimeout(60_000);
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await page.locator('#addBibleVersionTab').click();

  const downloadButton = page.locator('#bibleVersionAddMenu [data-download-bible-version="web"]');
  await expect(downloadButton).toHaveAttribute('aria-label', '下載WEB');
  await downloadButton.click();
  await expect(downloadButton).toHaveText('已下載');
  await page.locator('#addBibleVersionTab').click();
  await page.locator('#bibleVersionAddMenu')
    .getByRole('button', { name: 'WEB', exact: true })
    .click();
  await expect(page.locator('#col-web .verse-line-1 .verse-text'))
    .toHaveText('In the beginning, God created the heavens and the earth.');
  expect(
    await page.evaluate(async () =>
      Boolean(await caches.match(new URL('./json/web.json', document.baseURI).href))
    )
  ).toBe(true);
});

test('sends feedback with an optional photo and retains it after a failed upload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await routeReferenceFeeds(page, () => false);
  const uploads: Array<{ contentType: string; body: string }> = [];
  await page.route('**/', async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      uploads.push({
        contentType: request.headers()['content-type'],
        body: request.postDataBuffer()?.toString() ?? '',
      });
      await route.fulfill({ status: uploads.length === 1 ? 503 : 200 });
    } else {
      const response = await route.fetch();
      const html = (await response.text()).replace(
        'netlify-honeypot="website">',
        '><input type="hidden" name="form-name" value="site-feedback">'
      );
      await route.fulfill({ response, body: html });
    }
  });
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.locator('#menuBtn').click();
  const settings = await page.locator('#settingsmode').boundingBox();
  const feedback = page.getByRole('button', { name: '改善建議' });
  await expect(feedback).toBeVisible();
  const entry = await feedback.boundingBox();
  expect(entry?.y).toBe(settings?.y);
  expect(entry?.x).toBeGreaterThan(settings?.x ?? 0);
  await feedback.click();
  const dialog = page.getByRole('dialog', { name: '改善建議' });
  const category = dialog.getByRole('combobox', { name: '分類（選填）' });
  await expect(category.getByRole('option')).toHaveText([
    '請選擇分類',
    '聖城 3D',
    '全地圖模式',
    '旅程模式',
    '勢力模式',
    '族譜模式',
    '生平模式',
    '聖經研讀',
  ]);
  await expect(dialog.locator('#siteFeedbackPrivacy')).toHaveText(
    /^文字與照片會透過 Netlify 傳給網站管理員。\n請勿附上密碼、個人資料或他人的照片。$/,
    { useInnerText: true }
  );
  await category.selectOption('map');
  const message = dialog.getByRole('textbox');
  const photo = dialog.locator('input[type="file"]');
  const submit = dialog.getByRole('button', { name: '送出建議' });
  await message.fill('  地圖縮放建議  ');
  await photo.setInputFiles({
    name: 'map.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('不能大於 5 MiB');
  expect(uploads).toHaveLength(0);
  await photo.setInputFiles({
    name: 'map.png',
    mimeType: 'image/png',
    buffer: Buffer.from('fixture'),
  });
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('內容仍保留');
  await expect(category).toHaveValue('map');
  await expect(message).toHaveValue('  地圖縮放建議  ');
  await expect(photo).toHaveValue(/map\.png$/);
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('已送出建議');
  expect(uploads[1].contentType).toMatch(/^multipart\/form-data; boundary=/);
  expect(uploads[1].body).toContain('site-feedback');
  expect(uploads[1].body).toContain('name="category"\r\n\r\nmap\r\n');
  expect(uploads[1].body).toContain('\r\n地圖縮放建議\r\n');
  expect(uploads[1].body).toContain('filename="map.png"');
  await expect(message).toHaveValue('');
  await expect(category).toHaveValue('');
  await expect(photo).toHaveValue('');
  await message.fill('純文字建議');
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('已送出建議');
  expect(uploads[2].body).not.toContain('name="photo"');
});

test('animates mobile mode navigation and switches instantly with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await waitForReferenceData(page);
  await page.waitForFunction(() => performance.getEntriesByName('mapbible:app-ready').length > 0);

  await page.evaluate(() => {
    const shifts: number[] = [];
    const observerStartedAt = performance.now();
    (window as Window & { __modeMotionLayoutShifts?: number[] }).__modeMotionLayoutShifts = shifts;
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries()) {
        const layoutShift = entry as PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        };
        if (entry.startTime >= observerStartedAt && !layoutShift.hadRecentInput) {
          shifts.push(layoutShift.value);
        }
      }
    }).observe({ type: 'layout-shift', buffered: true } as PerformanceObserverInit);
  });

  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#biblemode')).toHaveClass(/active-mode/);
  await expect(page.locator('#bibleReaderContainer')).toHaveClass(/active/);
  await expect(page.locator('#map')).toBeHidden();
  await expect
    .poll(() =>
      page.locator('#bibleReaderContainer').evaluate((element) => getComputedStyle(element).animationDuration)
    )
    .toBe('0.22s');

  await page.locator('#menuBtn').click();
  await page.locator('#mapmode').click();
  await expect(page.locator('#mapmode')).toHaveClass(/active-mode/);
  await expect(page.locator('#map')).toBeVisible();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#biblemode')).toHaveClass(/active-mode/);
  const reducedMotion = await page.evaluate(() => ({
    buttonTransition: getComputedStyle(document.querySelector('#biblemode')!).transitionDuration,
    panelAnimation: getComputedStyle(document.querySelector('#bibleReaderContainer')!).animationDuration,
    layoutShifts:
      (window as Window & { __modeMotionLayoutShifts?: number[] }).__modeMotionLayoutShifts ?? [],
  }));
  expect(reducedMotion.buttonTransition).toBe('0s');
  expect(reducedMotion.panelAnimation).toBe('0s');
  expect(reducedMotion.layoutShifts.reduce((total, shift) => total + shift, 0)).toBe(0);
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
    regionalReadyMs:
      performance.getEntriesByName('mapbible:regional-basemap-ready')[0]?.startTime || null,
    regionalPaths: document.querySelectorAll(
      '.leaflet-offlineRegional-pane canvas, .leaflet-offlineRegional-pane path:not([d="M0 0"])'
    ).length,
  }));
  expect(startupMetrics.regionalReadyMs).toBeNull();
  expect(startupMetrics.regionalPaths).toBe(0);

  await page.waitForFunction(
    () => performance.getEntriesByName('mapbible:regional-basemap-ready').length > 0
  );
  const regionalReadyMs = await page.evaluate(() =>
    Math.round(performance.getEntriesByName('mapbible:regional-basemap-ready')[0].startTime)
  );
  expect(regionalReadyMs).toBeGreaterThan(startupMetrics.appReadyMs);
  await expect(
    page
      .locator(
        '.leaflet-offlineRegional-pane canvas, .leaflet-offlineRegional-pane path:not([d="M0 0"])'
      )
      .first()
  ).toBeVisible();
  console.log(
    `Mobile cold start: load ${startupMetrics.navigationLoadMs} ms, app ready ${startupMetrics.appReadyMs} ms, regional map ${regionalReadyMs} ms`
  );
});

test('keeps Zion murmurs visible and more frequent for focused characters on mobile', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => true);
  await page.addInitScript(() => {
    localStorage.setItem('mapbible-app-settings', JSON.stringify({ landingMode: 'progress' }));
    const completed = Array.from({ length: 8 }, (_, index) => `創世記:${index + 1}`);
    localStorage.setItem(
      'mapbible-reading-progress',
      JSON.stringify({
        version: 1,
        completed,
        rewarded: completed,
        tokens: 0,
        seeds: 0,
        activeSeconds: 0,
        tokenSeconds: 0,
        seedSeconds: 0,
      })
    );
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement) || !node.matches('.zion-murmur-bubble')) continue;
          if (!node.isConnected || node.style.transform) continue;
          const style = getComputedStyle(node);
          document.documentElement.dataset.zionBubbleObserved = 'true';
          if (style.visibility === 'visible' && Number(style.opacity) > 0) {
            document.documentElement.dataset.zionBubbleFlashed = 'true';
          }
        }
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });

  await page.goto('/');
  await expect(page.locator('#progressVillageScene')).toHaveClass(/is-3d-ready/, {
    timeout: 30_000,
  });
  await expect(page.locator('html')).toHaveAttribute('data-zion-bubble-observed', 'true');
  await expect(page.locator('html')).not.toHaveAttribute('data-zion-bubble-flashed', 'true');

  const visibleMurmur = page.locator('.zion-murmur-bubble.is-hero.is-visible').first();
  await expect(visibleMurmur).toBeVisible({ timeout: 8_000 });
  expect(
    await visibleMurmur.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight;
    })
  ).toBe(true);

  const figureId = await visibleMurmur.getAttribute('data-figure-id');
  expect(figureId).toBeTruthy();
  const focusedMurmur = page.locator(`.zion-murmur-bubble.is-hero[data-figure-id="${figureId}"]`);
  await visibleMurmur.dispatchEvent('click');
  await expect(page.locator('#zionFacilityInspector')).toBeVisible();
  const focusedState = () =>
    page.evaluate(() => {
      const zion = (
        window as Window & {
          mapBibleZion3D?: {
            getDebugInfo: () => {
              focusedFigureId: string | null;
              murmurCooldown: number;
              activeMurmurFigureIds: string[];
            };
          };
        }
      ).mapBibleZion3D;
      const info = zion?.getDebugInfo();
      return info
        ? {
            focusedFigureId: info.focusedFigureId,
            murmurCooldown: info.murmurCooldown,
            activeMurmurFigureIds: info.activeMurmurFigureIds,
          }
        : null;
    });
  await expect
    .poll(async () => {
      const state = await focusedState();
      return state?.activeMurmurFigureIds.includes(figureId!) && state.focusedFigureId === figureId;
    })
    .toBe(true);
  const dialogueState = await focusedState();
  expect(dialogueState?.murmurCooldown).toBeGreaterThan(0);
  expect(dialogueState?.murmurCooldown).toBeLessThan(5);
});

test('keeps Zion controls within the mobile viewport without overlapping chat', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('**/*.js', (route) => route.abort());
  await page.goto('/');
  await page
    .locator('#readingProgressContainer')
    .evaluate((element) => element.classList.add('active'));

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
      buttonHeights: Array.from(document.querySelectorAll('.zion-dock-btn')).map(
        (button) => button.getBoundingClientRect().height
      ),
    };
  });

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.dock.left).toBeGreaterThanOrEqual(0);
  expect(layout.dock.right).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.chat.bottom).toBeLessThanOrEqual(layout.dock.top);
  expect(layout.hud.bottom).toBeLessThan(layout.dock.top);
  expect(layout.buttonHeights).toHaveLength(6);
  expect(layout.buttonHeights.every((height) => height >= 44)).toBe(true);
});

test('renders unlocked figure GLBs and centered locks on locked cards', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'iPhone' });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data: ShareData) => Boolean(data.files?.length),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        const files = await Promise.all(
          (data.files || []).map(async (file) => {
            const result: {
              name: string;
              type: string;
              size: number;
              width?: number;
              height?: number;
            } = {
              name: file.name,
              type: file.type,
              size: file.size,
            };
            if (file.type === 'image/png') {
              const bytes = new DataView(await file.arrayBuffer());
              result.width = bytes.getUint32(16);
              result.height = bytes.getUint32(20);
            }
            return result;
          })
        );
        sessionStorage.setItem(
          'test-card-share',
          JSON.stringify({
            text: data.text,
            files,
          })
        );
      },
    });
    const completed = Array.from({ length: 5 }, (_, index) => `創世記:${index + 1}`);
    localStorage.setItem(
      'mapbible-reading-progress',
      JSON.stringify({
        version: 5,
        completed,
        rewarded: [],
        unlockedAchievements: [],
        rewardedAchievements: [],
        tokens: 0,
        seeds: 0,
        wood: 0,
        stone: 0,
        silver: 0,
        gold: 0,
        houseLevel: 0,
        villagers: 1,
        activeSeconds: 0,
        tokenSeconds: 0,
        seedSeconds: 0,
        upgrades: {},
        unlockedFigures: [],
        rewardedFigures: [],
        miniGameStats: {
          dateKey: '',
          dailyRewardsClaimed: 0,
          totalCorrect: 0,
          streak: 0,
          lastPlayDate: '',
        },
        lastActiveTimestamp: 0,
      })
    );
  });
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });
  const glbResponse = page.waitForResponse((response) => response.url().endsWith('/abraham.glb'));
  const propResponse = page.waitForResponse((response) =>
    response.url().endsWith('/props/staff.glb')
  );
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.locator('.zion-side-dock [data-zion-panel="figures"]').click();

  const panel = page.locator('#zionPanelFigures');
  await expect(panel).toBeVisible();
  const galleryLayout = await panel.locator('#progressFiguresGrid').evaluate((grid) => {
    const cards = [...grid.children];
    const cardHeights = cards.map((card) => card.getBoundingClientRect().height);
    const artOffsets = cards.map(
      (card) =>
        card.querySelector('.tcg-art-frame')!.getBoundingClientRect().top -
        card.getBoundingClientRect().top
    );
    return {
      heightSpread: Math.max(...cardHeights) - Math.min(...cardHeights),
      artOffsetSpread: Math.max(...artOffsets) - Math.min(...artOffsets),
      overflow: grid.scrollWidth - grid.clientWidth,
      framesFit: cards.every((card) => {
        const face = card.querySelector('.tcg-card-front')!.getBoundingClientRect();
        const frame = card.querySelector('.tcg-art-frame')!.getBoundingClientRect();
        return (
          Math.abs(face.width - card.getBoundingClientRect().width) < 1 &&
          Math.abs(frame.width / frame.height - 4 / 3) < 0.01
        );
      }),
    };
  });
  expect(galleryLayout.heightSpread).toBeLessThan(1);
  expect(galleryLayout.artOffsetSpread).toBeLessThan(1);
  expect(galleryLayout.overflow).toBe(0);
  expect(galleryLayout.framesFit).toBe(true);
  const propsToggle = panel.getByRole('button', { name: '角色道具' });
  await expect(propsToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(propsToggle).toContainText('道具：顯示');
  const unlockedCard = panel.locator('.progress-figure-card.is-unlocked').first();
  const glbCanvas = unlockedCard.locator('canvas.tcg-glb-canvas');
  await glbCanvas.scrollIntoViewIfNeeded();
  await expect(glbCanvas).toBeVisible();
  expect((await glbResponse).ok()).toBe(true);
  expect((await propResponse).ok()).toBe(true);
  await expect(glbCanvas).toHaveClass(/is-ready/, { timeout: 20_000 });
  await expect(glbCanvas).toHaveAttribute('data-props-ready', '1', { timeout: 20_000 });
  await expect(glbCanvas).toHaveAttribute('data-props-visible', 'true');
  await expect
    .poll(() =>
      glbCanvas.evaluate((canvas: HTMLCanvasElement) => {
        const context = canvas.getContext('2d');
        if (!context) return -1;
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let visiblePixels = 0;
        for (let alpha = 3; alpha < pixels.length; alpha += 4) {
          if (pixels[alpha] > 0) visiblePixels += 1;
        }
        return visiblePixels;
      })
    )
    .toBeGreaterThan(0);

  await propsToggle.click();
  await expect(propsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(propsToggle).toContainText('道具：隱藏');
  await expect(glbCanvas).toHaveAttribute('data-props-visible', 'false');

  await unlockedCard.click();
  await expect(unlockedCard).toHaveClass(/is-flipped/);
  await expect(glbCanvas).toBeHidden();
  const cardBack = unlockedCard.locator('.tcg-card-back');
  const backChildren = await cardBack.evaluate((element) =>
    [...element.children].map((child) => child.className)
  );
  expect(backChildren.slice(0, 5)).toEqual([
    'tcg-back-header',
    'tcg-bio-summary',
    'tcg-back-meta',
    'progress-figure-actions',
    'figure-unlock-share-actions',
  ]);
  const biographyLayout = await cardBack.evaluate((back) => {
    const summary = back.querySelector<HTMLElement>('.tcg-bio-summary')!;
    const summaryStyle = getComputedStyle(summary);
    return {
      textLength: [...(summary.querySelector('p')!.textContent || '')].length,
      heightRatio: summary.getBoundingClientRect().height / back.getBoundingClientRect().height,
      paddingTop: parseFloat(summaryStyle.paddingTop),
      paddingInline: parseFloat(summaryStyle.paddingLeft),
      shareWidthRatio:
        back.querySelector<HTMLElement>('.figure-unlock-share-actions')!.getBoundingClientRect()
          .width / back.getBoundingClientRect().width,
      shareStatusWidth: back
        .querySelector<HTMLElement>('.figure-unlock-share-status')!
        .getBoundingClientRect().width,
      shareStatusHeight: back
        .querySelector<HTMLElement>('.figure-unlock-share-status')!
        .getBoundingClientRect().height,
    };
  });
  expect(biographyLayout.textLength).toBeGreaterThanOrEqual(90);
  expect(biographyLayout.heightRatio).toBeGreaterThan(0.3);
  expect(biographyLayout.paddingTop).toBeGreaterThanOrEqual(16);
  expect(biographyLayout.paddingInline).toBeGreaterThanOrEqual(16);
  expect(biographyLayout.shareWidthRatio).toBeGreaterThanOrEqual(0.82);
  expect(biographyLayout.shareWidthRatio).toBeLessThanOrEqual(0.88);
  expect(biographyLayout.shareStatusWidth).toBe(1);
  expect(biographyLayout.shareStatusHeight).toBe(1);
  const figureShareActions = cardBack.locator('.figure-unlock-share-actions');
  const openShareButton = figureShareActions.getByRole('button', { name: '分享角色卡' });
  const shareStatus = cardBack.getByRole('status');
  const readShare = () =>
    page.evaluate(() => JSON.parse(sessionStorage.getItem('test-card-share') || '{}'));
  const canRecord = await page.evaluate(
    () =>
      typeof MediaRecorder === 'function' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
      MediaRecorder.isTypeSupported('video/mp4')
  );
  await expect(openShareButton).toBeEnabled({ timeout: 20_000 });
  await openShareButton.click();
  const shareModal = page.getByRole('dialog', { name: '分享' });
  const savePhotoButton = shareModal.getByRole('button', { name: '儲存照片' });
  const saveVideoButton = shareModal.getByRole('button', { name: '儲存影片' });
  await expect(savePhotoButton).toBeEnabled({ timeout: 20_000 });
  await savePhotoButton.click();
  await expect.poll(readShare).toEqual({
    files: [
      {
        name: 'abraham-share.png',
        type: 'image/png',
        size: expect.any(Number),
        width: 1080,
        height: 1920,
      },
    ],
  });
  const photo = await readShare();
  expect(photo.files[0].size).toBeGreaterThan(0);
  if (canRecord) {
    await expect(saveVideoButton).toBeEnabled({ timeout: 20_000 });
    await expect(shareStatus).toContainText('影片包含左右觀望與持道具動作');
    await saveVideoButton.click();
    await expect
      .poll(async () => (await readShare()).files?.[0]?.name)
      .toMatch(/^abraham-share\.(mp4|webm)$/);
    const video = (await readShare()).files[0];
    expect(video.name).toMatch(/^abraham-share\.(mp4|webm)$/);
    expect(video.type).toMatch(/^video\/(mp4|webm)$/);
    expect(video.size).toBeGreaterThan(0);
  } else {
    await expect(saveVideoButton).toBeDisabled();
    await expect(shareStatus).toContainText('此瀏覽器不支援 5 秒影片');
  }
  await expect(unlockedCard).toHaveClass(/is-flipped/);
  await shareModal.getByRole('button', { name: 'Close share screen' }).click();
  await unlockedCard.click();
  await expect(glbCanvas).toBeVisible();
  await expect(unlockedCard.locator('.tcg-rotate-hint')).toHaveCount(0);
  const rotationBox = await glbCanvas.boundingBox();
  expect(rotationBox).not.toBeNull();
  if (!rotationBox) throw new Error('The character preview canvas has no visible bounds.');
  const initialRotation = Number((await glbCanvas.getAttribute('data-rotation-y')) || 0);
  await page.mouse.move(
    rotationBox.x + rotationBox.width * 0.4,
    rotationBox.y + rotationBox.height * 0.5
  );
  await page.mouse.down();
  await page.mouse.move(
    rotationBox.x + rotationBox.width * 0.6,
    rotationBox.y + rotationBox.height * 0.5,
    { steps: 4 }
  );
  await page.mouse.up();
  await expect
    .poll(async () => Number(await glbCanvas.getAttribute('data-rotation-y')))
    .not.toBe(initialRotation);
  await expect(unlockedCard).not.toHaveClass(/is-flipped/);

  const lockedCard = panel.locator('.progress-figure-card.is-locked').first();
  const lockVisual = lockedCard.locator('.tcg-locked-visual');
  await expect(lockVisual).toBeVisible();
  await expect(lockedCard.locator('.tcg-card-front')).toHaveCSS('filter', 'grayscale(1)');
  const lockIsCentered = await lockVisual.evaluate((element) => {
    const lock = element.getBoundingClientRect();
    const frame = element.parentElement?.getBoundingClientRect();
    return (
      Boolean(frame) &&
      Math.abs((lock.left + lock.right) / 2 - (frame.left + frame.right) / 2) < 1 &&
      Math.abs((lock.top + lock.bottom) / 2 - (frame.top + frame.bottom) / 2) < 1
    );
  });
  expect(lockIsCentered).toBe(true);
});

test('locked figure reading task opens its first unread chapter', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });
  await page.evaluate(() => {
    const snapshot = window.mapBibleProgress.getSnapshot();
    snapshot.completed = ['民數記:1', '民數記:3'];
    window.mapBibleProgress.applyCloudSnapshot(snapshot);
  });

  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.locator('.zion-side-dock [data-zion-panel="figures"]').click();
  const panel = page.locator('#zionPanelFigures');
  const eveCard = panel.locator('.progress-figure-card[aria-label="夏娃 角色卡，點擊翻面"]');
  const readingMissionButton = eveCard.getByRole('button', { name: /閱讀《民數記》6 章/ });
  await expect(readingMissionButton).toBeVisible();
  await expect(readingMissionButton).toHaveAttribute('type', 'button');

  await readingMissionButton.click();
  await expect(page.locator('#btnSelectBook')).toContainText('民數記');
  await expect(page.locator('#btnSelectChapter')).toContainText('第 2 章');
});

test('Exodus campaign bundle loads only after its launch button is clicked', async ({ page }) => {
  await routeReferenceFeeds(page, () => false);
  const campaignRequests: string[] = [];
  page.on('request', (request) => {
    if (/turnbased-game|Campaign-[\w-]+\.js/.test(request.url())) {
      campaignRequests.push(request.url());
    }
  });
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });
  expect(campaignRequests).toEqual([]);

  await page.evaluate(() => {
    document.getElementById('zionCampaignLaunch')?.click();
  });
  await expect
    .poll(() =>
      page.locator('#zionExodusCampaign').evaluate((element) => (element as HTMLElement).hidden)
    )
    .toBe(false);
  expect(campaignRequests.length).toBeGreaterThan(0);
});

test('renders Samuel with his left-hand censer attached', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });
  await page.evaluate(() => {
    const snapshot = window.mapBibleProgress.getSnapshot();
    snapshot.unlockedFigures = ['aaron', 'samuel'];
    window.mapBibleProgress.applyCloudSnapshot(snapshot);
  });
  const glbResponse = page.waitForResponse((response) => response.url().endsWith('/samuel.glb'));
  const censerResponse = page.waitForResponse((response) =>
    response.url().endsWith('/props/censer.glb')
  );
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.locator('.zion-side-dock [data-zion-panel="figures"]').click();

  const panel = page.locator('#zionPanelFigures');
  const canvas = panel.locator('canvas.tcg-glb-canvas[data-figure-id="samuel"]');
  await canvas.scrollIntoViewIfNeeded();
  expect((await glbResponse).ok()).toBe(true);
  expect((await censerResponse).ok()).toBe(true);
  await expect(canvas).toHaveClass(/is-ready/, { timeout: 20_000 });
  await expect(canvas).toHaveAttribute('data-props-ready', '2', { timeout: 20_000 });
  await expect(canvas).toHaveAttribute('data-props-visible', 'true');
  expect(await canvas.evaluate((element) => JSON.parse(element.dataset.props || '[]'))).toEqual([
    { prop: 'horn_oil', hand: 'R' },
    { prop: 'censer', hand: 'L' },
  ]);
});

test('offline access defaults on, can be disabled, and reports acknowledgements', async ({
  page,
}) => {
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
  await expect(acknowledgements).toContainText('Cliopatria');
  await expect(acknowledgements).toContainText('CC BY 4.0');
  await expect(acknowledgements).toContainText('2852968');
  await page.getByRole('button', { name: '關閉' }).click();

  await page.locator('#menuBtn').click();
  await offlineCheckbox.uncheck();
  await expect(page.locator('#offlineAccessStatus')).toContainText('已關閉並清除');
  const offlineAssetKeysAfterDisable = await page.evaluate(async () => {
    const cache = await caches.open('mapbible-offline-v1');
    return (await cache.keys())
      .map((request) => new URL(request.url).pathname)
      .filter((path) => path.endsWith('.json') || path.endsWith('.geojson'));
  });
  expect(offlineAssetKeysAfterDisable).toEqual([]);
});

test('resets reading progress and achievements after explicit confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.evaluate(() => {
    const snapshot = window.mapBibleProgress.getSnapshot();
    Object.assign(snapshot, {
      completed: ['創世記:1'],
      rewarded: ['創世記:1'],
      unlockedAchievements: ['fixture-achievement'],
      rewardedAchievements: ['fixture-achievement'],
      tokens: 5,
      seeds: 2,
      houseLevel: 1,
      unlockedFigures: ['abraham'],
    });
    window.mapBibleProgress.applyCloudSnapshot(snapshot);
    window.mapBibleSettings.openSettingsModal();
  });

  const settings = page.locator('#appSettingsDialog');
  await expect(settings).toBeVisible();
  const resetButton = settings.getByRole('button', { name: '重設進度與成就' });
  const googleSignInButton = settings.getByRole('button', { name: '使用 Google 登入' });
  const confirmation = page.locator('#settingsResetProgressConfirm');
  await expect(settings.locator('.app-settings-offline-text strong')).toHaveCSS(
    'font-weight',
    '700'
  );
  await expect(resetButton).toHaveCSS('align-self', 'center');
  await expect(resetButton).toHaveCSS('grid-row', '1');
  await expect(resetButton).toHaveCSS(
    'width',
    await googleSignInButton.evaluate((button) => getComputedStyle(button).width)
  );
  const resetDescription = settings.locator('[data-i18n="settings.resetProgressDescription"]');
  await expect(resetDescription).toHaveCSS('grid-column', '1 / -1');
  await expect(resetDescription).toHaveCSS('margin-top', '8px');
  await expect(resetDescription).toContainText(
    '將清除本機讀經進度、資源、建築、角色解鎖、遊戲統計與成就'
  );
  const settingsHeight = await settings.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  await resetButton.click();
  await expect(confirmation).toBeVisible();
  expect(await confirmation.evaluate((element) => element.matches(':modal'))).toBe(true);
  const normalViewportDialogHeight = await confirmation.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  expect(normalViewportDialogHeight).toBeLessThan(400);
  await page.setViewportSize({ width: 390, height: 180 });
  const resetDialogLayout = await confirmation.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const button = element.querySelector<HTMLButtonElement>('#settingsResetProgressConfirmBtn')!;
    const cancelButton = element.querySelector<HTMLButtonElement>(
      '#settingsResetProgressCancelBtn'
    )!;
    const style = getComputedStyle(element);
    return {
      width: rect.width,
      height: rect.height,
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      maxHeight: parseFloat(style.maxHeight),
      overflowY: style.overflowY,
      buttonWidth: button.getBoundingClientRect().width,
      cancelButtonHeight: cancelButton.getBoundingClientRect().height,
    };
  });
  expect(resetDialogLayout.width).toBeLessThanOrEqual(320);
  expect(resetDialogLayout.maxHeight).toBeLessThanOrEqual(resetDialogLayout.viewportHeight - 32);
  expect(resetDialogLayout.height).toBeLessThanOrEqual(resetDialogLayout.maxHeight);
  expect(resetDialogLayout.left).toBeGreaterThanOrEqual(0);
  expect(resetDialogLayout.top).toBeGreaterThanOrEqual(0);
  expect(resetDialogLayout.right).toBeLessThanOrEqual(resetDialogLayout.viewportWidth);
  expect(resetDialogLayout.bottom).toBeLessThanOrEqual(resetDialogLayout.viewportHeight);
  expect(resetDialogLayout.overflowY).toBe('auto');
  expect(resetDialogLayout.buttonWidth).toBeLessThanOrEqual(112);
  expect(resetDialogLayout.cancelButtonHeight).toBeLessThanOrEqual(48);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await settings.evaluate((element) => element.getBoundingClientRect().height)).toBe(
    settingsHeight
  );
  await expect(confirmation).toContainText('此操作無法復原');
  await expect(confirmation).toContainText('不會登出 Google');
  await expect(confirmation.getByRole('button', { name: '永久清除' })).toHaveCSS(
    'background-color',
    'rgb(180, 35, 24)'
  );
  await expect(confirmation.locator('.app-settings-row-actions button').last()).toHaveAttribute(
    'id',
    'settingsResetProgressConfirmBtn'
  );
  await confirmation.getByRole('button', { name: '取消' }).click();
  await expect(confirmation).toBeHidden();
  expect((await page.evaluate(() => window.mapBibleProgress.getSnapshot())).completed).toEqual([
    '創世記:1',
  ]);

  await resetButton.click();
  await confirmation.getByRole('button', { name: '永久清除' }).click();
  await expect(confirmation.locator('#settingsResetProgressSuccess')).toContainText(
    '本機讀經進度、資源、建築、角色解鎖、遊戲統計與成就已重設'
  );
  await expect(confirmation.getByRole('button', { name: '完成' })).toBeVisible();
  await expect(confirmation.getByRole('button')).toHaveText(['完成']);
  const progress = await page.evaluate(() => ({
    snapshot: window.mapBibleProgress.getSnapshot(),
    stored: JSON.parse(localStorage.getItem('mapbible-reading-progress')),
  }));
  expect(progress.snapshot.completed).toEqual([]);
  expect(progress.snapshot.unlockedAchievements).toEqual([]);
  expect(progress.snapshot.rewardedAchievements).toEqual([]);
  expect(progress.snapshot.unlockedFigures).toEqual([]);
  expect(progress.snapshot.tokens).toBe(0);
  expect(progress.snapshot.houseLevel).toBe(0);
  expect(progress.snapshot.miniGameStats.totalCorrect).toBe(0);
  expect(progress.stored.completed).toEqual([]);
  expect(progress.stored.unlockedAchievements).toEqual([]);
  expect(progress.stored.rewardedAchievements).toEqual([]);
  expect(progress.stored.tokens).toBe(0);
  await confirmation.getByRole('button', { name: '完成' }).click();
  await expect(confirmation).toBeHidden();
  await expect(googleSignInButton).toBeVisible();
  await resetButton.click();
  await expect(confirmation.getByRole('button', { name: '永久清除' })).toBeVisible();
  await expect(confirmation.getByRole('button', { name: '完成' })).toHaveCount(0);
});

test('aligns the mobile map-layer button with the chatbot launcher', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });

  const mapLayers = page.locator('.map-type-control__toggle');
  const chatbot = page.locator('#bibleChatToggle');
  await expect(mapLayers).toBeVisible();
  await expect(chatbot).toBeVisible();
  const alignment = await page.evaluate(() => {
    const mapButton = document.querySelector('.map-type-control__toggle')!.getBoundingClientRect();
    const chatButton = document.querySelector('#bibleChatToggle')!.getBoundingClientRect();
    return {
      mapBottom: mapButton.bottom,
      chatBottom: chatButton.bottom,
      mapHeight: mapButton.height,
      chatHeight: chatButton.height,
    };
  });
  expect(alignment.mapHeight).toBe(alignment.chatHeight);
  expect(Math.abs(alignment.mapBottom - alignment.chatBottom)).toBeLessThanOrEqual(1);
});

test('opens Hebrew and Greek Strong entries from downloaded original texts', async ({ page }) => {
  test.setTimeout(60_000);
  await routeReferenceFeeds(page, () => false);
  await page.goto('/');
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();

  await expect(page.locator('#bibleVersionTabs .bible-version-tab')).toHaveCount(2);
  await expect(page.locator('#bibleVersionTabs')).toContainText('和合本');
  await expect(page.locator('#bibleVersionTabs')).toContainText('KJV');
  await page.locator('#addBibleVersionTab').click();
  await page
    .locator('#bibleVersionAddMenu')
    .getByRole('button', { name: 'WLC 希伯來文', exact: true })
    .click();
  await expect(page.locator('#col-wlc .verse-line-1 .verse-text')).toContainText('בְּרֵאשִׁ֖ית');
  await page.locator('#addBibleVersionTab').click();
  const hebrewDownload = page.locator('#bibleVersionAddMenu [data-download-bible-version="wlc"]');
  await expect(hebrewDownload).toHaveText('下載');
  await hebrewDownload.click();
  await page.locator('#addBibleVersionTab').click();
  await expect(hebrewDownload).toHaveText('已下載');
  await page.locator('#addBibleVersionTab').click();
  await expect(page.locator('#col-wlc .verse-line-1 .verse-text')).toContainText('בְּרֵאשִׁ֖ית');
  await expect(page.locator('#col-wlc')).toHaveAttribute('dir', 'rtl');
  const hebrewWord = page.locator('#col-wlc .verse-line-1 .bible-original-word').first();
  await expect(hebrewWord).toHaveAttribute('aria-label', /H7225G/);
  await hebrewWord.click();
  await expect(page.locator('#bibleStrongLexiconDialog')).toBeVisible();
  await expect(page.locator('#bibleStrongLexiconDialog')).toContainText('Strong H7225G');
  await expect(page.locator('#bibleStrongLexiconDialog')).toContainText('詞義：起初；開端');
  await expect(page.locator('#bibleStrongLexiconDialog')).not.toContainText('轉寫');
  await expect(page.locator('#bibleStrongLexiconDialog')).toContainText('和合本對照');
  await expect(page.locator('#bibleStrongLexiconDialog .bible-strong-cuv-verse')).toContainText(
    '起初'
  );
  await expect(page.locator('#bibleStrongLexiconDialog')).not.toContainText('新譯本');
  const hebrewVerseWords = page.locator('#bibleStrongLexiconDialog .bible-strong-verse-word');
  await expect(hebrewVerseWords).toHaveCount(7);
  await expect(hebrewVerseWords.nth(0)).toContainText('בְּרֵאשִׁ֖ית');
  await expect(hebrewVerseWords.nth(0)).toContainText('Strong H7225G');
  await expect(hebrewVerseWords.nth(0)).toContainText('詞義：起初；開端');
  await expect(hebrewVerseWords.nth(1)).toContainText('Strong H1254A');
  await expect(hebrewVerseWords.nth(1)).toContainText('詞義：創造');
  await expect(hebrewVerseWords.nth(0)).toHaveClass(/is-selected/);
  const hebrewOriginalWords = page.locator(
    '#bibleStrongLexiconDialog .bible-strong-verse-original-word'
  );
  await expect(hebrewOriginalWords.nth(0)).toHaveClass(/is-selected/);
  await hebrewOriginalWords.nth(1).click();
  await expect(hebrewVerseWords.nth(1)).toHaveClass(/is-selected/);
  await expect(hebrewVerseWords.nth(0)).not.toHaveClass(/is-selected/);
  await hebrewVerseWords.nth(2).click();
  await expect(hebrewOriginalWords.nth(2)).toHaveClass(/is-selected/);
  await expect(
    page.locator('#bibleStrongLexiconDialog .bible-strong-verse-original')
  ).toContainText('בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ');
  await expect(page.locator('#bibleStrongLexiconDialog .bible-strong-verse-grid')).toHaveCSS(
    'direction',
    'rtl'
  );
  const strongDialog = page.locator('#bibleStrongLexiconDialog');
  await expect(strongDialog).toHaveCSS('overflow-y', 'hidden');
  await expect(page.locator('#bibleStrongLexiconDialog .bible-strong-verse-grid')).toHaveCSS(
    'overflow-y',
    'auto'
  );
  const dialogBox = await strongDialog.boundingBox();
  if (!dialogBox) throw new Error('Strong dictionary dialog has no visible bounding box');
  await page.mouse.click(Math.max(0, dialogBox.x - 12), dialogBox.y + 30);
  await expect(strongDialog).not.toBeVisible();

  await page.evaluate(() => window.openBibleWithVerse('創世記1:7'));
  await expect(page.locator('#col-wlc .verse-line-7 .verse-text')).toContainText('אֶת־הָרָקִיעַ');
  const maqafConnectedWords = page.locator('#col-wlc .verse-line-7 .bible-original-word');
  await expect(maqafConnectedWords.nth(2)).toHaveText('אֶת');
  await expect(maqafConnectedWords.nth(3)).toContainText('הָרָקִיעַ');
  await maqafConnectedWords.nth(2).click();
  const genesisSevenStrongWords = page.locator(
    '#bibleStrongLexiconDialog .bible-strong-verse-word'
  );
  await expect(genesisSevenStrongWords.nth(2)).toContainText('Strong H853');
  await expect(genesisSevenStrongWords.nth(3)).toContainText('Strong H7549');
  await page.locator('#bibleStrongLexiconDialog').getByRole('button', { name: '關閉詞典' }).click();

  await page.locator('#btnSelectBook').click();
  await page.locator('#btnSelectNewTestament').click();
  await page
    .locator('#menuBookSelection')
    .getByRole('button', { name: '馬太福音', exact: true })
    .click();
  await page.locator('#menuChapterSelection button').first().click();
  await page.locator('#menuVerseSelection button').first().click();
  await page.locator('#addBibleVersionTab').click();
  await page
    .locator('#bibleVersionAddMenu')
    .getByRole('button', { name: 'OpenGNT 希臘文', exact: true })
    .click();
  await expect(page.locator('#bibleVersionTabs .bible-version-tab')).toHaveCount(4);
  await expect(page.locator('#addBibleVersionTab')).toBeVisible();
  await page.locator('#addBibleVersionTab').click();
  await expect(
    page.locator('#bibleVersionAddMenu').getByRole('button', { name: 'BBE', exact: true })
  ).toBeDisabled();
  await expect(page.locator('#col-ognt .verse-line-1 .verse-text')).toContainText('Βίβλος');
  const greekDownload = page.locator('#bibleVersionAddMenu [data-download-bible-version="ognt"]');
  await expect(greekDownload).toHaveText('下載');
  await greekDownload.click();
  await page.locator('#addBibleVersionTab').click();
  await expect(greekDownload).toHaveText('已下載');
  await page.locator('#addBibleVersionTab').click();
  await expect(page.locator('#col-ognt .verse-line-1 .verse-text')).toContainText('Βίβλος');
  await expect(page.locator('#col-ognt')).toHaveAttribute('dir', 'ltr');
  await page.locator('#col-ognt .verse-line-1 .bible-original-word').first().click();
  await expect(page.locator('#bibleStrongLexiconDialog')).toContainText('Strong G976');
  await expect(page.locator('#bibleStrongLexiconDialog')).toContainText('詞義：書卷');
  await expect(page.locator('#bibleStrongLexiconDialog .bible-strong-cuv-verse')).toContainText(
    '亞伯拉罕'
  );
  const greekVerseWords = page.locator('#bibleStrongLexiconDialog .bible-strong-verse-word');
  await expect(greekVerseWords.first()).toContainText('Βίβλος');
  await expect(greekVerseWords.nth(1)).toContainText('γενέσεως');
  expect(await greekVerseWords.count()).toBeGreaterThan(1);
  await page.locator('#bibleStrongLexiconDialog .bible-strong-verse-original-word').nth(1).click();
  await expect(greekVerseWords.nth(1)).toHaveClass(/is-selected/);
  const greekWordPositions = await greekVerseWords.evaluateAll((words) =>
    words.slice(0, 2).map((word) => word.getBoundingClientRect().left)
  );
  expect(greekWordPositions[0]).toBeLessThan(greekWordPositions[1]);
  await expect(page.locator('#bibleStrongLexiconDialog .bible-strong-verse-grid')).toHaveCSS(
    'direction',
    'ltr'
  );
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
  await expect(page.locator('#bibleVersionMobilePrimary')).toBeVisible();
  await expect(page.locator('#bibleVersionMobileCompare')).toBeVisible();
  await expect(page.locator('#bibleReadingArea .bible-column')).toHaveCount(2);
  await expect(page.locator('#bibleVersionMobilePrimary')).toHaveValue('cuv');
  await expect(page.locator('#bibleVersionMobileCompare')).toHaveValue('kjv');
  await page.locator('#bibleVersionMobileCompare').selectOption('bbe');
  await expect(page.locator('#bibleReadingArea .bible-column')).toHaveCount(2);
  await expect(page.locator('#col-bbe .verse-line-1 .verse-text')).toBeVisible();
  await expect(page.locator('#col-bbe')).not.toContainText('尚未下載');
  expect(
    await page.evaluate(async () =>
      Boolean(await caches.match(new URL('./json/bbe.json', document.baseURI).href))
    )
  ).toBe(false);

  await page.reload();
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#bibleVersionMobileCompare')).toHaveValue('kjv');
  await page.locator('#bibleVersionMobileCompare').selectOption('bbe');
  await expect(page.locator('#col-bbe .verse-line-1 .verse-text')).toBeVisible();

  await page.locator('#addBibleVersionTab').click();
  const bbeDownload = page.locator('#bibleVersionAddMenu [data-download-bible-version="bbe"]');
  await bbeDownload.click();
  await page.locator('#addBibleVersionTab').click();
  await expect(bbeDownload).toHaveText('已下載');
  expect(
    await page.evaluate(async () =>
      Boolean(await caches.match(new URL('./json/bbe.json', document.baseURI).href))
    )
  ).toBe(true);

  await page.reload();
  await page.locator('#menuBtn').click();
  await page.locator('#biblemode').click();
  await expect(page.locator('#bibleVersionMobileCompare')).toHaveValue('kjv');
  await page.context().setOffline(true);
  await page.locator('#bibleVersionMobileCompare').selectOption('bbe');
  await expect(page.locator('#col-bbe .verse-line-1 .verse-text')).toBeVisible();
  await page.locator('#addBibleVersionTab').click();
  await expect(page.locator('#bibleVersionAddMenu [data-download-bible-version="bbe"]')).toHaveText(
    '已下載'
  );
  await page.context().setOffline(false);

  await page.locator('#addBibleVersionTab').click();
  await expect(page.locator('#col-bbe .verse-line-1')).toBeVisible();

  const cuvVerse = await page.locator('#col-cuv .verse-line-1 .verse-text').textContent();
  const bbeVerse = await page.locator('#col-bbe .verse-line-1 .verse-text').textContent();
  const verseRow = page.locator('#col-cuv .verse-line-1');
  const triggerLongPress = async () => {
    await verseRow.evaluate((element) => {
      element.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          pointerType: 'touch',
          pointerId: 1,
          button: 0,
          clientX: 80,
          clientY: 200,
        })
      );
    });
    await expect(page.locator('#verseCopyMenu')).toBeVisible();
    await verseRow.evaluate((element) => {
      element.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          pointerType: 'touch',
          pointerId: 1,
          button: 0,
          clientX: 80,
          clientY: 200,
        })
      );
    });
  };

  await triggerLongPress();
  await page.getByRole('button', { name: '複製此譯本', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('copied-verse')))
    .toBe(`創世記 1:1\n${cuvVerse}`);

  await page.waitForTimeout(500);
  await triggerLongPress();
  await page.getByRole('button', { name: '複製所有已開啟譯本', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('copied-verse')))
    .toBe(`創世記 1:1（和合本）\n${cuvVerse}\n\n創世記 1:1（BBE）\n${bbeVerse}`);
});

test('uses the last successful spreadsheet responses after going offline', async ({ page }) => {
  let online = true;
  await routeReferenceFeeds(page, () => online);
  await page.goto('/');
  await waitForReferenceData(page);

  const cachedFeeds = await page.evaluate(async () => {
    const cache = await caches.open('mapbible-data-v1');
    return (await cache.keys()).filter((request) =>
      request.url.includes('docs.google.com/spreadsheets')
    ).length;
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
