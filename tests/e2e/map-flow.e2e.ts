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
      for (const mode of ['default', 'progress', 'journey', 'geo', 'family', 'family-timeline', 'bio', 'bible']) {
        localStorage.setItem(`mapbible-page-tour-seen:${mode}`, '1');
      }
    });
  }
});

declare const bibleLocations: unknown[] | undefined;
declare const journeyDataMap: Record<string, unknown> | undefined;
declare const bibleFamilyTree: unknown[] | undefined;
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

test('chat can be closed while loading CSV or waiting for an answer', async ({ page }) => {
  let releaseSummary!: () => void;
  let releaseFaq!: () => void;
  const summaryGate = new Promise<void>(resolve => { releaseSummary = resolve; });
  const faqGate = new Promise<void>(resolve => { releaseFaq = resolve; });
  const csvHeaders = { 'access-control-allow-origin': '*' };
  await routeReferenceFeeds(page, () => true);
  await page.route(url => url.searchParams.get('gid') === '1533549894', async route => {
    await summaryGate;
    await route.fulfill({ contentType: 'text/csv', headers: csvHeaders, body: referenceCsv.bible });
  });
  await page.route(url => url.searchParams.get('gid') === '357936782', async route => {
    await faqGate;
    await route.fulfill({
      contentType: 'text/csv',
      headers: csvHeaders,
      body: 'created_at,question,keywords,answer,model\n,What is grace?,grace,Grace is a gift from God.,test',
    });
  });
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

  const faqRequest = page.waitForRequest(req => new URL(req.url()).searchParams.get('gid') === '357936782');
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

test('preloads five priority figure models before startup and the rest in the background', async ({ page }) => {
  test.setTimeout(90_000);
  await routeReferenceFeeds(page, () => false);
  const loadedFigureModels = new Set<string>();
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.includes('/asset/zion3d/characters/') && url.pathname.endsWith('.glb') && response.ok()) {
      loadedFigureModels.add(url.pathname);
    }
  });

  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 60_000 });
  const priorityIds = ['abraham', 'adam', 'eve', 'noah', 'sarah'];
  expect(priorityIds.every(id =>
    [...loadedFigureModels].some(path => path.endsWith(`/characters/${id}.glb`))
  )).toBe(true);

  const figurePaths = await page.evaluate(() =>
    window.mapBibleProgress?.getBiblicalFigures()
      .map(({ id }) => `/asset/zion3d/characters/${id}.glb`) ?? []
  );
  expect(figurePaths).toHaveLength(40);
  await expect.poll(
    () => figurePaths.filter(path => loadedFigureModels.has(path)).length,
    { timeout: 30_000 }
  ).toBe(40);
});

test.describe('first visit reading progress', () => {
  test.use({ firstVisit: true, firstVisitProgress: true });

  test('opens new figure cards before Google sync and the page tour', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 450, height: 739 });
    await routeReferenceFeeds(page, () => false);
    const loadedFigureModels = new Set<string>();
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.pathname.includes('/asset/zion3d/characters/') && url.pathname.endsWith('.glb') && response.ok()) {
        loadedFigureModels.add(url.pathname);
      }
    });
    await page.goto('/');
    await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 60_000 });
    const startupPriorityIds = ['abraham', 'adam', 'eve', 'noah', 'sarah'];
    expect(startupPriorityIds.every(id =>
      [...loadedFigureModels].some(path => path.endsWith(`/characters/${id}.glb`))
    )).toBe(true);
    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    const sync = page.getByRole('dialog', { name: '登入以同步讀經進度' });
    const tour = page.locator('#mapTour');
    await expect(checklist).toBeVisible();
    await expect(checklist.getByRole('status')).toContainText('長按或按 Shift+Enter 可編輯個別章節。');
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
        const horizontalCenterOffset = await reveal.locator('.figure-unlock-card').evaluate(element => {
          const rect = element.getBoundingClientRect();
          return rect.left + rect.width / 2 - window.innerWidth / 2;
        });
        expect(Math.abs(horizontalCenterOffset)).toBeLessThan(1);
        await page.setViewportSize({ width: 450, height: 739 });
      }
      const skipButton = reveal.getByRole('button', { name: '跳過所有角色解鎖卡片' });
      await expect(skipButton)
        .toHaveCSS('color', 'rgba(235, 235, 235, 0.72)');
      await expect(skipButton).toHaveCSS('position', 'fixed');
      const skipButtonPosition = await skipButton.evaluate(element => {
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
      await expect.poll(() => card.evaluate(element =>
        [...element.getAnimations()].every(animation => animation.playState === 'finished')
      )).toBe(true);
      const cardPositionBeforeReveal = await card.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const stage = element.closest('.figure-unlock-stage')!.getBoundingClientRect();
        const overlay = element.closest('.figure-unlock-overlay')!;
        const overlayRect = overlay.getBoundingClientRect();
        const overlayStyle = getComputedStyle(overlay);
        return {
          figureId: element.querySelector<HTMLCanvasElement>('.figure-unlock-glb-canvas')?.dataset.figureId,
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
      await expect.poll(() => reveal.locator('.figure-unlock-dismiss').evaluate(element =>
        [...element.getAnimations()].every(animation => animation.playState === 'finished')
      )).toBe(true);
      const shareLayout = await reveal.locator('.figure-unlock-stage').evaluate(stage => {
        const buttons = [...stage.querySelectorAll<HTMLButtonElement>('.figure-unlock-share-button')];
        const confirmButton = stage.querySelector<HTMLButtonElement>('.figure-unlock-dismiss')!;
        const confirmRect = confirmButton.getBoundingClientRect();
        const shareRect = buttons[0].getBoundingClientRect();
        const status = stage.querySelector<HTMLElement>('.figure-unlock-share-status')!;
        const stageOffsetTop = parseFloat(getComputedStyle(stage).top);
        return {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          stageOffsetTop,
          controlsGap: parseFloat(getComputedStyle(stage.querySelector('.figure-unlock-controls')!).gap),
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
      const actionLabels = await shareActions.locator('.figure-unlock-share-button').allTextContents();
      expect(actionLabels).toEqual(['分享角色卡']);
      const openShareButton = shareActions.getByRole('button', { name: '分享角色卡' });
      if (cardIndex === 0) {
        const shareStatus = reveal.locator('.figure-unlock-share-status');
        const character = reveal.locator('.figure-unlock-glb-canvas');
        await expect(character).toHaveClass(/is-ready/, { timeout: 15_000 });
        await expect(character).toHaveAttribute('data-textures-ready', '1');
        await expect(character).toHaveAttribute('data-props-ready', '1');
        await expect.poll(() => character.evaluate((canvas: HTMLCanvasElement) => {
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
        })).toBeGreaterThanOrEqual(18);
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
        expect(await shareModal.locator('.share-modal__action-label').allTextContents())
          .toEqual(['儲存照片', '儲存影片']);
        const videoReveal = shareModal.locator('.share-modal__video-reveal');
        await expect(videoReveal).toHaveClass(/is-(sweeping|revealed)/, { timeout: 10_000 });
        await expect(shareModal.locator('.share-modal__video')).toBeVisible();
        if (await videoReveal.evaluate(element => element.classList.contains('is-sweeping'))) {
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
        await expect(shareModal.locator('.share-modal__poster')).toHaveJSProperty('naturalWidth', 1080);
        await expect(shareModal.locator('.share-modal__poster')).toHaveJSProperty('naturalHeight', 1920);
        const modalLayout = await shareModal.evaluate(element => {
          const card = element.querySelector<HTMLElement>('.share-modal__card')!.getBoundingClientRect();
          const actionBar = element.querySelector<HTMLElement>('.share-modal__actions')!;
          const icon = element.querySelector<HTMLElement>('.share-modal__action-icon')!.getBoundingClientRect();
          const action = element.querySelector<HTMLButtonElement>('.share-modal__action')!;
          const actionStyle = getComputedStyle(action);
          const cardTransform = new DOMMatrix(
            getComputedStyle(element.querySelector<HTMLElement>('.share-modal__card')!).transform
          );
          const cardScale = Math.hypot(cardTransform.m11, cardTransform.m12, cardTransform.m13);
          const poster = element.querySelector<HTMLImageElement>('.share-modal__poster')!;
          return {
            viewportHeight: window.innerHeight,
            cardWithinViewport: card.left >= 0 && card.right <= window.innerWidth &&
              card.top >= 0 && card.bottom <= window.innerHeight,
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
        const desktopModalLayout = await desktopCard.evaluate(element => {
          const rect = element.getBoundingClientRect();
          const transform = new DOMMatrix(getComputedStyle(element).transform);
          return {
            scale: Math.hypot(transform.m11, transform.m12, transform.m13),
            withinViewport: rect.left >= 0 && rect.right <= window.innerWidth &&
              rect.top >= 0 && rect.bottom <= window.innerHeight,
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
        expect(photoDownload.suggestedFilename()).toBe(`${cardPositionBeforeReveal.figureId}-share.png`);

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
      await expect.poll(() =>
        sparks.locator('.figure-unlock-spark').first().evaluate(element => getComputedStyle(element).animationName)
      ).toBe('figure-unlock-spark-burst');
      await expect.poll(() =>
        card.locator('.figure-unlock-card-face').first().evaluate(element => getComputedStyle(element).animationName)
      ).toBe('figure-unlock-border-glow');
      await expect.poll(() => card.evaluate(element =>
        element.getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')
      )).toBe(true);
      const cardPositionAfterReveal = await card.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const stage = element.closest('.figure-unlock-stage')!.getBoundingClientRect();
        const overlay = element.closest('.figure-unlock-overlay')!;
        const overlayRect = overlay.getBoundingClientRect();
        const overlayStyle = getComputedStyle(overlay);
        return {
          figureId: element.querySelector<HTMLCanvasElement>('.figure-unlock-glb-canvas')?.dataset.figureId,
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
      expect(Math.abs(cardPositionAfterReveal.top - cardPositionBeforeReveal.top), JSON.stringify({
        before: cardPositionBeforeReveal,
        after: cardPositionAfterReveal,
      })).toBeLessThan(1);
      if (firstRevealedCardTop === null) {
        firstRevealedCardTop = cardPositionAfterReveal.top;
      } else {
        expect(Math.abs(cardPositionAfterReveal.top - firstRevealedCardTop), JSON.stringify({
          firstRevealedCardTop,
          current: cardPositionAfterReveal,
        })).toBeLessThan(1);
      }
      if (cardIndex === 0) {
        const character = reveal.locator('.figure-unlock-glb-canvas');
        await expect(reveal.locator('.figure-unlock-portrait')).toBeVisible();
        await expect.poll(() => character.evaluate(canvas =>
          canvas.getAnimations().every(animation => animation.playState === 'finished')
        )).toBe(true);
        const characterLayout = await character.evaluate(canvas => {
          const canvasRect = canvas.getBoundingClientRect();
          const faceRect = canvas.closest('.figure-unlock-card-front')!.getBoundingClientRect();
          const cardRect = canvas.closest('.figure-unlock-card')!.getBoundingClientRect();
          return {
            widthRatio: canvasRect.width / faceRect.width,
            cardWidthRatio: cardRect.width / window.innerWidth,
            verticalCenterRatio: (canvasRect.top + canvasRect.height / 2 - faceRect.top) / faceRect.height,
            fitsFace: canvasRect.left >= faceRect.left &&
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
        sparks.locator('.figure-unlock-spark').first().evaluate(element => {
          const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
          const cardWidth = element.closest('.figure-unlock-stage')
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

    const figurePaths = await page.evaluate(() =>
      window.mapBibleProgress?.getBiblicalFigures()
        .map(({ id }) => `/asset/zion3d/characters/${id}.glb`) ?? []
    );
    await expect.poll(
      () => figurePaths.filter(path => loadedFigureModels.has(path)).length,
      { timeout: 30_000 }
    ).toBe(figurePaths.length);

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
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('mapbible-reading-progress') || '{}').completed
    )).toEqual(['創世記:1', '創世記:2', '創世記:3', '創世記:4', '創世記:5']);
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
    await expect(checklist.getByRole('status')).toHaveText('點一下書卷切換整卷進度；長按可編輯個別章節。');
    await expect(checklist.locator('.progress-checklist-intro-mobile')).toHaveText(
      '按住滑鼠拖曳可連續選取一段書卷。長按書卷可逐章修正。'
    );
    await expect(checklist.locator('.progress-checklist-intro-desktop')).toBeHidden();
    await expect(checklist.locator('#progressBookListView .progress-checklist-intro-line')).toHaveCount(1);
    await expect(checklist.locator('#progressBookListView .progress-checklist-intro')).not.toContainText('獎勵');
    await expect(checklist.locator('#progressBookListView')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(checklist).toHaveCSS('overflow-y', 'auto');
    await expect(checklist.locator('#progressChecklistActions')).toHaveCSS('position', 'sticky');
    const bookGrid = checklist.locator('#progressBookChecklist .progress-book-grid').first();
    const bookGridWidth = await bookGrid.evaluate(element => element.clientWidth);
    const bookButtonWidth = await bookGrid.locator('.progress-book-button').first()
      .evaluate(element => element.getBoundingClientRect().width);
    expect(bookButtonWidth).toBeLessThan(100);
    expect(bookGridWidth - bookButtonWidth * 3 - 24).toBeGreaterThan(0);

    const scrollGestureTarget = await checklist.locator('.progress-checklist-intro-mobile').boundingBox();
    if (!scrollGestureTarget) throw new Error('Expected the mobile checklist instructions to be visible.');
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
    await expect.poll(() => checklist.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await checklist.evaluate(element => element.scrollTo(0, 0));

    await checklist.getByRole('button', { name: /^創世記，/ }).press('Shift+Enter');
    const chapterEditor = page.getByRole('dialog', { name: '創世記 章節進度' })
      .locator('#progressChapterEditorView');
    await expect(chapterEditor).toHaveCSS('background-color', 'rgb(239, 246, 252)');
    await expect(chapterEditor.locator('.progress-checklist-intro-line')).toHaveCount(3);
    await expect(chapterEditor.locator('.progress-checklist-intro')).not.toContainText('獎勵');
    const chapterButtonMinHeight = await chapterEditor.locator('.progress-chapter-checkbox').first()
      .evaluate(element => Number.parseFloat(getComputedStyle(element).minHeight));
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
    if (!start || !end) throw new Error('Expected the first books to be visible for touch range selection.');
    await expect(books.nth(0)).toHaveCSS('touch-action', 'none');

    await page.evaluate(({ startPoint, endPoint }) => {
      const startX = startPoint.x + startPoint.width / 2;
      const startY = startPoint.y + startPoint.height / 2;
      const endX = endPoint.x + endPoint.width / 2;
      const endY = endPoint.y + endPoint.height / 2;
      const startButton = document.elementFromPoint(startX, startY)?.closest('.progress-book-button');
      if (!(startButton instanceof HTMLButtonElement)) throw new Error('Touch drag did not start on a book.');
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
    }, { startPoint: start, endPoint: end });

    for (let index = 0; index < 3; index += 1) {
      await expect(books.nth(index)).toHaveClass(/is-complete/);
    }
    await expect(books.nth(3)).not.toHaveClass(/is-complete/);
  });

  test('auto-scrolls the checklist while a touch range is dragged toward the bottom', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeReferenceFeeds(page, () => false);
    await page.goto('/');

    const checklist = page.getByRole('dialog', { name: '設定讀經進度' });
    const books = checklist.locator('#progressBookChecklist .progress-book-button');
    const firstBook = await books.first().boundingBox();
    const actions = await checklist.locator('#progressChecklistActions').boundingBox();
    if (!firstBook || !actions) throw new Error('Expected the checklist and its action bar to be visible.');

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
      await expect.poll(() => checklist.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
      await expect.poll(() => books.last().evaluate(button => button.classList.contains('is-complete')))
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
    await expect.poll(async () => {
      const card = await page.locator('#mapTour .map-tour-card').boundingBox();
      if (!card) return Infinity;
      return Math.max(
        Math.abs(card.x + card.width / 2 - viewport.width / 2),
        Math.abs(card.y + card.height / 2 - viewport.height / 2),
      );
    }, { timeout: 15_000 }).toBeLessThanOrEqual(1);
  }

  test('centers the guide while highlighting each mobile control and remembers completion', async ({ page }) => {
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
      await expect.poll(async () => {
        const [anchor, spotlight] = await Promise.all([
          target.boundingBox(),
          tour.locator('.map-tour-spotlight').boundingBox(),
        ]);
        if (!anchor || !spotlight) return false;
        return spotlight.x <= anchor.x && spotlight.y <= anchor.y
          && spotlight.x + spotlight.width >= anchor.x + anchor.width - 1
          && spotlight.y + spotlight.height >= anchor.y + anchor.height - 1;
      }).toBe(true);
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
    await page.addInitScript(() => localStorage.setItem('mapbible-app-settings', '{"language":"en"}'));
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

  test('teaches timeline filters, person bars, and the bloodline branch arrow in the right views', async ({ page }) => {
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

  test('opens the Genesis 2:11 link menu and resumes at Genesis 1:1 after the Bible practice', async ({ page }) => {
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
    await page.locator('#menuChapterSelection').getByRole('button', { name: '2', exact: true }).click();
    await expect(practice.getByRole('button', { name: '跳過練習' })).toBeVisible();
    await page.locator('#menuVerseSelection').getByRole('button', { name: '1', exact: true }).click();
    const exampleLink = page.locator('#col-cuv .verse-line-11').getByRole('button', { name: '哈腓拉', exact: true });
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
    await expect.poll(() => page.evaluate(() => localStorage.getItem('mapbible-page-tour-seen:bible'))).toBe('1');
  });
});

test('opens a quiz hint before answering from the mobile footer', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.locator('.zion-side-dock [data-zion-panel="quiz"]').click();

  const quiz = page.getByRole('dialog', { name: '📖 聖經問答' });
  await expect(quiz.locator('.progress-minigame-option')).toHaveCount(4);
  const quizPanelLayout = await quiz.evaluate(element => {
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
  expect(left && right && left.x + left.width <= right.x &&
    Math.abs(left.y + left.height / 2 - right.y - right.height / 2) < 1).toBe(true);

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
  const reference = JSON.parse(await page.locator('body').getAttribute('data-quiz-hint') || 'null');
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
    await page.route('https://gibs.earthdata.nasa.gov/**', route => route.abort());
    await page.goto('/');
    await expect(page.locator('#startupLoader')).toBeHidden();
    await page.getByRole('button', { name: '聖城 3D', exact: true }).click();

    const settingsButton = page.locator('#zionHudSettingsBtn');
    await expect(settingsButton).toBeVisible({ timeout: 20_000 });
    const buttonBounds = await settingsButton.boundingBox();
    if (!buttonBounds) throw new Error('Expected the Zion settings button to be visible.');
    const touchX = buttonBounds.x + buttonBounds.width / 2;
    const touchY = buttonBounds.y + buttonBounds.height * 0.3;
    const hitTargetButtonId = await page.evaluate(({ x, y }) =>
      document.elementFromPoint(x, y)?.closest('button')?.id, { x: touchX, y: touchY });
    expect(hitTargetButtonId).toBe('zionHudSettingsBtn');

    await page.touchscreen.tap(touchX, touchY);
    await expect(page.locator('#appSettingsDialog')).toBeVisible();
  });
});

test('opens the tactical campaign from the mobile story dock and moves Moses on the canvas', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden();
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.getByRole('button', { name: '故事模式', exact: true }).click();
  await expect(page.locator('.zion-side-dock [data-zion-panel="quiz"]')).toBeVisible();
  await expect(page.locator('.zion-side-dock [data-zion-panel="achievements"]')).toBeVisible();
  await expect(page.locator('#zionMissionObjectivesBtn')).toBeHidden();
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
  await board.press('Home');
  await board.press('Enter');
  await expect(page.getByText('已待命防守，待全隊待命後自動換回合。')).toBeVisible();
  await page.getByRole('button', { name: '任務目標', exact: true }).click();
  await expect(page.getByText('勝利條件', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '關閉' }).click();
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.getByRole('button', { name: '顯示方格：開' }).click();
  await expect(page.getByRole('button', { name: '顯示方格：關' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '移動速度：正常' }).click();
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.getByRole('button', { name: '結束回合' }).click();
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

  const genealogy = page.locator('#familyGenealogySelect');
  await expect(genealogy).toHaveValue('lifespan');

  await genealogy.selectOption('matthew');
  await expect(genealogy).toHaveValue('matthew');
  await page.waitForFunction(() => (
    window.bibleFamilyTree?.[0]?.personID === 'Abraham001'
      && window.bibleFamilyTree?.[window.bibleFamilyTree.length - 1]?.personID === 'Jesus001'
  ));

  await genealogy.selectOption('luke');
  await expect(genealogy).toHaveValue('luke');
  await page.waitForFunction(() => (
    window.bibleFamilyTree?.[0]?.personID === 'Adam001'
      && window.bibleFamilyTree?.[window.bibleFamilyTree.length - 1]?.personID === 'Jesus002'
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

test('mobile biography search matches Bible reader width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => true);
  await page.goto('/');
  await waitForReferenceData(page);

  await page.evaluate(() => window.changeMode?.('bible'));
  const bibleSearchWidth = await page.locator('#searchInputShell').evaluate(element =>
    element.getBoundingClientRect().width
  );
  await page.evaluate(() => window.changeMode?.('bio'));
  await expect(page.locator('#bioModeContainer')).toHaveClass(/active/);
  await expect(page.locator('body')).toHaveClass(/bio-active/);
  const bioSearchWidth = await page.locator('#searchInputShell').evaluate(element =>
    element.getBoundingClientRect().width
  );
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
  const desktopSearchWidth = await page.locator('#searchInputShell').evaluate(element =>
    element.getBoundingClientRect().width
  );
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

test('sends feedback with an optional photo and retains it after a failed upload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await routeReferenceFeeds(page, () => false);
  const uploads: Array<{ contentType: string; body: string }> = [];
  await page.route('**/', async route => {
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
        '><input type="hidden" name="form-name" value="site-feedback">',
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
    '請選擇分類', '聖城 3D', '全地圖模式', '旅程模式', '勢力模式', '族譜模式', '生平模式', '聖經研讀',
  ]);
  await expect(dialog.locator('#siteFeedbackPrivacy')).toHaveText(
    /^文字與照片會透過 Netlify 傳給網站管理員。\n請勿附上密碼、個人資料或他人的照片。$/,
    { useInnerText: true },
  );
  await category.selectOption('map');
  const message = dialog.getByRole('textbox');
  const photo = dialog.locator('input[type="file"]');
  const submit = dialog.getByRole('button', { name: '送出建議' });
  await message.fill('  地圖縮放建議  ');
  await photo.setInputFiles({ name: 'map.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await submit.click();
  await expect(dialog.getByRole('status')).toContainText('不能大於 5 MiB');
  expect(uploads).toHaveLength(0);
  await photo.setInputFiles({ name: 'map.png', mimeType: 'image/png', buffer: Buffer.from('fixture') });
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

test('keeps Zion murmurs visible and more frequent for focused characters on mobile', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => true);
  await page.addInitScript(() => {
    localStorage.setItem('mapbible-app-settings', JSON.stringify({ landingMode: 'progress' }));
    const completed = Array.from({ length: 8 }, (_, index) => `創世記:${index + 1}`);
    localStorage.setItem('mapbible-reading-progress', JSON.stringify({
      version: 1, completed, rewarded: completed,
      tokens: 0, seeds: 0, activeSeconds: 0, tokenSeconds: 0, seedSeconds: 0,
    }));
    const observer = new MutationObserver(records => {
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
  await expect(page.locator('#progressVillageScene')).toHaveClass(/is-3d-ready/, { timeout: 30_000 });
  await expect(page.locator('html')).toHaveAttribute('data-zion-bubble-observed', 'true');
  await expect(page.locator('html')).not.toHaveAttribute('data-zion-bubble-flashed', 'true');

  const visibleMurmur = page.locator('.zion-murmur-bubble.is-hero.is-visible').first();
  await expect(visibleMurmur).toBeVisible({ timeout: 8_000 });
  expect(await visibleMurmur.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight;
  })).toBe(true);

  const figureId = await visibleMurmur.getAttribute('data-figure-id');
  expect(figureId).toBeTruthy();
  const focusedMurmur = page.locator(`.zion-murmur-bubble.is-hero[data-figure-id="${figureId}"]`);
  await visibleMurmur.dispatchEvent('click');
  await expect(page.locator('#zionFacilityInspector')).toBeVisible();
  const focusedState = () => page.evaluate(() => {
    const zion = (window as Window & {
      mapBibleZion3D?: {
        getDebugInfo: () => {
          focusedFigureId: string | null;
          murmurCooldown: number;
          activeMurmurFigureIds: string[];
        };
      };
    }).mapBibleZion3D;
    const info = zion?.getDebugInfo();
    return info ? {
      focusedFigureId: info.focusedFigureId,
      murmurCooldown: info.murmurCooldown,
      activeMurmurFigureIds: info.activeMurmurFigureIds
    } : null;
  });
  await expect.poll(async () => {
    const state = await focusedState();
    return state?.activeMurmurFigureIds.includes(figureId!) && state.focusedFigureId === figureId;
  }).toBe(true);
  const dialogueState = await focusedState();
  expect(dialogueState?.murmurCooldown).toBeGreaterThan(0);
  expect(dialogueState?.murmurCooldown).toBeLessThan(5);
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

test('renders unlocked figure GLBs and centered locks on locked cards', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'iPhone' });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data: ShareData) => Boolean(data.files?.length),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        const files = await Promise.all((data.files || []).map(async file => {
          const result: { name: string; type: string; size: number; width?: number; height?: number } = {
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
        }));
        sessionStorage.setItem('test-card-share', JSON.stringify({
          text: data.text,
          files,
        }));
      },
    });
    const completed = Array.from({ length: 5 }, (_, index) => `創世記:${index + 1}`);
    localStorage.setItem('mapbible-reading-progress', JSON.stringify({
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
      miniGameStats: { dateKey: '', dailyRewardsClaimed: 0, totalCorrect: 0, streak: 0, lastPlayDate: '' },
      lastActiveTimestamp: 0,
    }));
  });
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });
  const glbResponse = page.waitForResponse(response => response.url().endsWith('/abraham.glb'));
  const propResponse = page.waitForResponse(response => response.url().endsWith('/props/staff.glb'));
  await page.getByRole('button', { name: '聖城 3D', exact: true }).click();
  await page.locator('.zion-side-dock [data-zion-panel="figures"]').click();

  const panel = page.locator('#zionPanelFigures');
  await expect(panel).toBeVisible();
  const galleryLayout = await panel.locator('#progressFiguresGrid').evaluate(grid => {
    const cards = [...grid.children];
    const cardHeights = cards.map(card => card.getBoundingClientRect().height);
    const artOffsets = cards.map(card =>
      card.querySelector('.tcg-art-frame')!.getBoundingClientRect().top - card.getBoundingClientRect().top
    );
    return {
      heightSpread: Math.max(...cardHeights) - Math.min(...cardHeights),
      artOffsetSpread: Math.max(...artOffsets) - Math.min(...artOffsets),
      overflow: grid.scrollWidth - grid.clientWidth,
      framesFit: cards.every(card => {
        const face = card.querySelector('.tcg-card-front')!.getBoundingClientRect();
        const frame = card.querySelector('.tcg-art-frame')!.getBoundingClientRect();
        return Math.abs(face.width - card.getBoundingClientRect().width) < 1 &&
          Math.abs(frame.width / frame.height - 4 / 3) < 0.01;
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
  await expect.poll(() => glbCanvas.evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext('2d');
    if (!context) return -1;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let visiblePixels = 0;
    for (let alpha = 3; alpha < pixels.length; alpha += 4) {
      if (pixels[alpha] > 0) visiblePixels += 1;
    }
    return visiblePixels;
  })).toBeGreaterThan(0);

  await propsToggle.click();
  await expect(propsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(propsToggle).toContainText('道具：隱藏');
  await expect(glbCanvas).toHaveAttribute('data-props-visible', 'false');

  await unlockedCard.click();
  await expect(unlockedCard).toHaveClass(/is-flipped/);
  await expect(glbCanvas).toBeHidden();
  const cardBack = unlockedCard.locator('.tcg-card-back');
  const backChildren = await cardBack.evaluate(element =>
    [...element.children].map(child => child.className)
  );
  expect(backChildren.slice(0, 5)).toEqual([
    'tcg-back-header',
    'tcg-bio-summary',
    'tcg-back-meta',
    'progress-figure-actions',
    'figure-unlock-share-actions',
  ]);
  const biographyLayout = await cardBack.evaluate(back => {
    const summary = back.querySelector<HTMLElement>('.tcg-bio-summary')!;
    const summaryStyle = getComputedStyle(summary);
    return {
      textLength: [...(summary.querySelector('p')!.textContent || '')].length,
      heightRatio: summary.getBoundingClientRect().height / back.getBoundingClientRect().height,
      paddingTop: parseFloat(summaryStyle.paddingTop),
      paddingInline: parseFloat(summaryStyle.paddingLeft),
      shareWidthRatio: back.querySelector<HTMLElement>('.figure-unlock-share-actions')!
        .getBoundingClientRect().width / back.getBoundingClientRect().width,
      shareStatusWidth: back.querySelector<HTMLElement>('.figure-unlock-share-status')!
        .getBoundingClientRect().width,
      shareStatusHeight: back.querySelector<HTMLElement>('.figure-unlock-share-status')!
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
  const readShare = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('test-card-share') || '{}'));
  const canRecord = await page.evaluate(() => typeof MediaRecorder === 'function'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function'
    && MediaRecorder.isTypeSupported('video/mp4'));
  await expect(openShareButton).toBeEnabled({ timeout: 20_000 });
  await openShareButton.click();
  const shareModal = page.getByRole('dialog', { name: '分享' });
  const savePhotoButton = shareModal.getByRole('button', { name: '儲存照片' });
  const saveVideoButton = shareModal.getByRole('button', { name: '儲存影片' });
  await expect(savePhotoButton).toBeEnabled({ timeout: 20_000 });
  await savePhotoButton.click();
  await expect.poll(readShare).toEqual({
    files: [{
      name: 'abraham-share.png',
      type: 'image/png',
      size: expect.any(Number),
      width: 1080,
      height: 1920,
    }],
  });
  const photo = await readShare();
  expect(photo.files[0].size).toBeGreaterThan(0);
  if (canRecord) {
    await expect(saveVideoButton).toBeEnabled({ timeout: 20_000 });
    await expect(shareStatus).toContainText('影片包含左右觀望與持道具動作');
    await saveVideoButton.click();
    await expect.poll(async () => (await readShare()).files?.[0]?.name)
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
  const initialRotation = Number(await glbCanvas.getAttribute('data-rotation-y') || 0);
  await page.mouse.move(rotationBox.x + rotationBox.width * 0.4, rotationBox.y + rotationBox.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(rotationBox.x + rotationBox.width * 0.6, rotationBox.y + rotationBox.height * 0.5, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number(await glbCanvas.getAttribute('data-rotation-y')))
    .not.toBe(initialRotation);
  await expect(unlockedCard).not.toHaveClass(/is-flipped/);

  const lockedCard = panel.locator('.progress-figure-card.is-locked').first();
  const lockVisual = lockedCard.locator('.tcg-locked-visual');
  await expect(lockVisual).toBeVisible();
  await expect(lockedCard.locator('.tcg-card-front')).toHaveCSS('filter', 'grayscale(1)');
  const lockIsCentered = await lockVisual.evaluate(element => {
    const lock = element.getBoundingClientRect();
    const frame = element.parentElement?.getBoundingClientRect();
    return Boolean(frame) &&
      Math.abs((lock.left + lock.right) / 2 - (frame.left + frame.right) / 2) < 1 &&
      Math.abs((lock.top + lock.bottom) / 2 - (frame.top + frame.bottom) / 2) < 1;
  });
  expect(lockIsCentered).toBe(true);
});

test('renders Samuel with his left-hand censer attached', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeReferenceFeeds(page, () => false);
  await page.route('https://gibs.earthdata.nasa.gov/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#startupLoader')).toBeHidden({ timeout: 15_000 });
  await page.evaluate(() => {
    const snapshot = window.mapBibleProgress.getSnapshot();
    snapshot.unlockedFigures = ['aaron', 'samuel'];
    window.mapBibleProgress.applyCloudSnapshot(snapshot);
  });
  const glbResponse = page.waitForResponse(response => response.url().endsWith('/samuel.glb'));
  const censerResponse = page.waitForResponse(response => response.url().endsWith('/props/censer.glb'));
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
  expect(await canvas.evaluate(element => JSON.parse(element.dataset.props || '[]'))).toEqual([
    { prop: 'horn_oil', hand: 'R' },
    { prop: 'censer', hand: 'L' },
  ]);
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
      unlockedFigures: ['abraham']
    });
    window.mapBibleProgress.applyCloudSnapshot(snapshot);
    window.mapBibleSettings.openSettingsModal();
  });

  const settings = page.locator('#appSettingsDialog');
  await expect(settings).toBeVisible();
  const resetButton = settings.getByRole('button', { name: '重設進度與成就' });
  const googleSignInButton = settings.getByRole('button', { name: '使用 Google 登入' });
  const confirmation = page.locator('#settingsResetProgressConfirm');
  await expect(settings.locator('.app-settings-offline-text strong')).toHaveCSS('font-weight', '700');
  await expect(resetButton).toHaveCSS('align-self', 'center');
  await expect(resetButton).toHaveCSS('grid-row', '1');
  await expect(resetButton).toHaveCSS('width', await googleSignInButton.evaluate(button => getComputedStyle(button).width));
  const resetDescription = settings.locator('[data-i18n="settings.resetProgressDescription"]');
  await expect(resetDescription).toHaveCSS('grid-column', '1 / -1');
  await expect(resetDescription).toHaveCSS('margin-top', '8px');
  await expect(resetDescription)
    .toContainText('將清除本機讀經進度、資源、建築、角色解鎖、遊戲統計與成就');
  const settingsHeight = await settings.evaluate(element => element.getBoundingClientRect().height);
  await resetButton.click();
  await expect(confirmation).toBeVisible();
  expect(await confirmation.evaluate(element => element.matches(':modal'))).toBe(true);
  const normalViewportDialogHeight = await confirmation.evaluate(element =>
    element.getBoundingClientRect().height
  );
  expect(normalViewportDialogHeight).toBeLessThan(400);
  await page.setViewportSize({ width: 390, height: 180 });
  const resetDialogLayout = await confirmation.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const button = element.querySelector<HTMLButtonElement>('#settingsResetProgressConfirmBtn')!;
    const cancelButton = element.querySelector<HTMLButtonElement>('#settingsResetProgressCancelBtn')!;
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
  expect(await settings.evaluate(element => element.getBoundingClientRect().height)).toBe(settingsHeight);
  await expect(confirmation).toContainText('此操作無法復原');
  await expect(confirmation).toContainText('不會登出 Google');
  await expect(confirmation.getByRole('button', { name: '永久清除' })).toHaveCSS('background-color', 'rgb(180, 35, 24)');
  await expect(confirmation.locator('.app-settings-row-actions button').last())
    .toHaveAttribute('id', 'settingsResetProgressConfirmBtn');
  await confirmation.getByRole('button', { name: '取消' }).click();
  await expect(confirmation).toBeHidden();
  expect((await page.evaluate(() => window.mapBibleProgress.getSnapshot())).completed).toEqual(['創世記:1']);

  await resetButton.click();
  await confirmation.getByRole('button', { name: '永久清除' }).click();
  await expect(confirmation.locator('#settingsResetProgressSuccess'))
    .toContainText('本機讀經進度、資源、建築、角色解鎖、遊戲統計與成就已重設');
  await expect(confirmation.getByRole('button', { name: '完成' })).toBeVisible();
  await expect(confirmation.getByRole('button')).toHaveText(['完成']);
  const progress = await page.evaluate(() => ({
    snapshot: window.mapBibleProgress.getSnapshot(),
    stored: JSON.parse(localStorage.getItem('mapbible-reading-progress'))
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
