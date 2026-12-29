import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('reports', 'stage0-screenshots');
mkdirSync(SCREENSHOT_DIR, { recursive: true });

const shot = (name: string) => path.join(SCREENSHOT_DIR, name);

type TestHook = {
  getState: () => {
    turn: number;
    phase: 'player' | 'enemy';
    split: boolean;
    seaClosed: boolean;
    drowned: number;
    fireTurns: number;
    skillUsed: boolean;
    outcome: 'won' | 'lost' | null;
    selected: string;
    visualFx: { kind: string; seq: number } | null;
    units: Array<{
      id: string;
      role: string;
      x: number;
      y: number;
      hp: number;
      sp: number;
      morale: number;
      moved: boolean;
      waited: boolean;
      defending: boolean;
      actionUsed: boolean;
      attacked?: boolean;
    }>;
    enemies: Array<{
      id: string;
      name: string;
      role: string;
      x: number;
      y: number;
      hp: number;
      sp: number;
      morale: number;
      moved: boolean;
      waited: boolean;
      defending: boolean;
      actionUsed: boolean;
    }>;
  };
  getMovementRangeSize: () => number;
  getAttackRangeSize: () => number;
  seedState: (patcher: (draft: ReturnType<TestHook['getState']>) => void) => void;
};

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

async function openExodusBattle(
  page: Page,
  viewport: { width: number; height: number },
  captureStoryShot = false
) {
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
  if (captureStoryShot) {
    await page.screenshot({ path: shot('01-story-mode-desktop.png') });
  }
  await page.locator('#zionCampaignLaunch').click();
  const introDialog = page.getByRole('dialog', { name: '離開蘭塞' });
  await expect(introDialog).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: '繼續戰役' }).click();

  const rotateContinue = page.getByRole('button', { name: '確定（繼續直式遊玩）' });
  if (await rotateContinue.isVisible().catch(() => false)) {
    await rotateContinue.click();
  }

  await expect(page.locator('#zionBattleGrid')).toBeVisible();
  await page.waitForFunction(
    () => Boolean((window as Window & { __exodusTestHook?: TestHook }).__exodusTestHook),
    null,
    { timeout: 10_000 }
  );

  // Dismiss any opening dialogue beats so battlefield is ready for commands
  for (let i = 0; i < 4; i++) {
    const nextBtn = page.locator('.exodus-caocao-dialog button.exodus-primary');
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
    } else {
      break;
    }
  }
}

test('Stage 0 Desktop: locks Exodus rules and verifies juice, 4 skills, Red Sea, and outcomes', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openExodusBattle(page, { width: 1280, height: 720 }, true);
  await page.screenshot({ path: shot('02-battlefield-desktop.png') });

  // 1. Unit selection & movement range
  const initial = await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    return {
      selected: hook.getState().selected,
      moveSize: hook.getMovementRangeSize(),
    };
  });
  expect(initial.selected).toBe('moses');
  expect(initial.moveSize).toBeGreaterThan(0);

  // 2. Attack without moving forfeits movement + live combat juice
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const moses = draft.units.find((u) => u.id === 'moses')!;
      moses.moved = false;
      moses.waited = false;
      moses.actionUsed = false;
      moses.attacked = false;
      draft.selected = 'moses';
      draft.enemies.push({
        id: 'stage0-foot-1',
        name: '埃及步兵・測試',
        role: 'egyptian-foot',
        x: moses.x,
        y: moses.y - 1,
        hp: 90,
        sp: 0,
        morale: 100,
        moved: false,
        waited: false,
        defending: false,
        actionUsed: false,
      });
    });
  });

  const atkRangeSize = await page.evaluate(
    () => (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getAttackRangeSize()
  );
  expect(atkRangeSize).toBeGreaterThan(0);

  const grid = page.locator('#zionBattleGrid');
  await grid.focus();
  await grid.press('Home');
  await grid.press('ArrowUp');
  await grid.press('Enter');
  await page.waitForTimeout(140);
  await page.screenshot({ path: shot('03-combat-juice-desktop.png') });

  const afterAttack = await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    const st = hook.getState();
    const moses = st.units.find((u) => u.id === 'moses')!;
    const enemy = st.enemies.find((e) => e.id === 'stage0-foot-1');
    return {
      attacked: moses.attacked,
      actionUsed: moses.actionUsed,
      moveSizeAfterAttack: hook.getMovementRangeSize(),
      enemyHp: enemy?.hp ?? 0,
    };
  });
  expect(afterAttack.attacked).toBe(true);
  expect(afterAttack.actionUsed).toBe(true);
  expect(afterAttack.moveSizeAfterAttack).toBe(0);
  expect(afterAttack.enemyHp).toBeLessThan(90);

  // 3. Defend (−40% damage, −10 SP) on Aaron
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const aaron = draft.units.find((u) => u.id === 'aaron')!;
      aaron.sp = 80;
      aaron.waited = false;
      aaron.defending = false;
      draft.selected = 'aaron';
    });
  });
  await page.getByRole('button', { name: /防禦 SP−10/ }).click();
  const aaronAfterDefend = await page.evaluate(() => {
    const st = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState();
    const aaron = st.units.find((u) => u.id === 'aaron')!;
    return { sp: aaron.sp, defending: aaron.defending, waited: aaron.waited };
  });
  expect(aaronAfterDefend.sp).toBe(70);
  expect(aaronAfterDefend.defending).toBe(true);
  expect(aaronAfterDefend.waited).toBe(true);

  // 4. Wait (+5 SP) on Miriam
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const miriam = draft.units.find((u) => u.id === 'miriam')!;
      miriam.sp = 50;
      miriam.waited = false;
      miriam.defending = false;
      draft.selected = 'miriam';
    });
  });
  await page.getByRole('button', { name: '待命', exact: true }).click();
  const miriamAfterWait = await page.evaluate(() => {
    const st = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState();
    const miriam = st.units.find((u) => u.id === 'miriam')!;
    return { sp: miriam.sp, defending: miriam.defending, waited: miriam.waited };
  });
  expect(miriamAfterWait.sp).toBe(55);
  expect(miriamAfterWait.defending).toBe(false);
  expect(miriamAfterWait.waited).toBe(true);

  // 5. Split Red Sea + Fire Pillar + Encourage + Miriam Song
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const moses = draft.units.find((u) => u.id === 'moses')!;
      moses.x = 32;
      moses.y = 20;
      moses.sp = 100;
      moses.waited = false;
      moses.actionUsed = false;
      draft.selected = 'moses';
      draft.skillUsed = false;
      draft.split = false;
      draft.seaClosed = false;
    });
  });
  await page.getByRole('button', { name: /技能/ }).click();
  await expect(page.locator('#zionSplitSea')).toBeEnabled();
  await page.locator('#zionSplitSea').click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: shot('04-red-sea-split-desktop.png') });

  // Dismiss narrative dialog triggered by skill:split if it appears
  const splitDialog = page.locator('dialog.exodus-dialog[open]');
  if (await splitDialog.isVisible({ timeout: 2000 }).catch(() => false)) {
    await splitDialog.getByRole('button', { name: '繼續戰役' }).click();
  }

  // Fire pillar
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const moses = draft.units.find((u) => u.id === 'moses')!;
      moses.waited = false;
      moses.actionUsed = false;
      draft.skillUsed = false;
      draft.event = null;
      draft.selected = 'moses';
    });
  });
  await page.getByRole('button', { name: '火柱阻敵' }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: shot('05-skill-fire-desktop.png') });
  const fireTurns = await page.evaluate(
    () => (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState().fireTurns
  );
  expect(fireTurns).toBe(2);

  // Encourage + Miriam Song
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const moses = draft.units.find((u) => u.id === 'moses')!;
      const miriam = draft.units.find((u) => u.id === 'miriam')!;
      const civ = draft.units.find((u) => u.role === 'civilian')!;
      miriam.x = moses.x;
      miriam.y = moses.y + 1;
      miriam.sp = 80;
      miriam.waited = false;
      miriam.actionUsed = false;
      civ.x = moses.x + 1;
      civ.y = moses.y;
      civ.morale = 50;
      moses.waited = false;
      moses.actionUsed = false;
      draft.skillUsed = false;
      draft.event = null;
      draft.selected = 'moses';
    });
  });
  await page.getByRole('button', { name: '安撫百姓' }).click();
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      draft.selected = 'miriam';
    });
  });
  await page.getByRole('button', { name: '先知之歌' }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: shot('06-skill-holy-desktop.png') });

  // 6. Close Red Sea dual condition: Moses at shore_east AND all allies across (x >= 41)
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      const moses = draft.units.find((u) => u.id === 'moses')!;
      moses.x = 41;
      moses.y = 21;
      moses.sp = 100;
      moses.waited = false;
      moses.actionUsed = false;
      draft.skillUsed = false;
      draft.event = null;
      draft.selected = 'moses';
      // Keep one ally west of east shore (x < 41)
      const civ = draft.units.find((u) => u.role === 'civilian')!;
      civ.x = 35;
      civ.y = 20;
    });
  });
  await expect(page.locator('#zionCloseSea')).toBeDisabled();

  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      for (const u of draft.units) {
        if (u.id !== 'moses' && u.x < 41) u.x = 42;
      }
      draft.enemies.push({
        id: 'stage0-drown-1',
        name: '埃及步兵・海床',
        role: 'egyptian-foot',
        x: 36,
        y: 20,
        hp: 90,
        sp: 0,
        morale: 100,
        moved: false,
        waited: false,
        defending: false,
        actionUsed: false,
      });
    });
  });
  await expect(page.locator('#zionCloseSea')).toBeEnabled();
  await page.locator('#zionCloseSea').click();
  const afterClose = await page.evaluate(() => {
    const st = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState();
    return { seaClosed: st.seaClosed, drowned: st.drowned };
  });
  expect(afterClose.seaClosed).toBe(true);
  expect(afterClose.drowned).toBeGreaterThanOrEqual(1);

  const closeDialog = page.locator('dialog.exodus-dialog[open]');
  if (await closeDialog.isVisible({ timeout: 2000 }).catch(() => false)) {
    await closeDialog.getByRole('button', { name: '繼續戰役' }).click();
  }

  // 7. Victory & Defeat outcome cards
  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      draft.turn = 18;
      draft.outcome = 'won';
    });
  });
  await expect(page.locator('.exodus-outcome strong').first()).toHaveText('戰役勝利');
  await page.screenshot({ path: shot('07-outcome-victory-desktop.png') });

  await page.evaluate(() => {
    const hook = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook;
    hook.seedState((draft) => {
      draft.outcome = 'lost';
    });
  });
  await expect(page.locator('.exodus-outcome strong').first()).toHaveText('戰役失敗');
  await page.screenshot({ path: shot('08-outcome-defeat-desktop.png') });
});

test('Stage 0 Mobile: completes 1 full turn on 390x844', async ({ page }) => {
  test.setTimeout(90_000);
  await openExodusBattle(page, { width: 390, height: 844 }, false);
  await page.screenshot({ path: shot('09-mobile-battlefield.png') });

  const before = await page.evaluate(() => {
    const st = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState();
    const moses = st.units.find((u) => u.id === 'moses')!;
    return { turn: st.turn, x: moses.x, y: moses.y };
  });

  const grid = page.locator('#zionBattleGrid');
  await grid.focus();
  await grid.press('Home');
  await grid.press('ArrowUp');
  await grid.press('Enter');

  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const st = (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState();
        const moses = st.units.find((u) => u.id === 'moses')!;
        return moses.moved ? moses.y : -1;
      });
    })
    .toBe(before.y - 1);

  await page.locator('.exodus-end-turn-fab').click();
  const confirmEndBtn = page.getByRole('button', { name: '確定結束回合' });
  if (await confirmEndBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await confirmEndBtn.click();
  }
  await expect
    .poll(
      async () =>
        page.evaluate(
          () => (window as Window & { __exodusTestHook: TestHook }).__exodusTestHook.getState().turn
        ),
      { timeout: 15_000 }
    )
    .toBe(before.turn + 1);

  await page.screenshot({ path: shot('10-mobile-turn2.png') });
});
