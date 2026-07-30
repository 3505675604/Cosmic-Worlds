import { expect, test } from '@playwright/test';

const debugState = (page) => page.evaluate(() => window.__universeDebug.snapshot());

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#loadingScreen')).toHaveClass(/done/);
});

test('publishes the compatibility APIs and searchable catalogs', async ({ page }) => {
  const contract = await page.evaluate(() => ({
    searchType: typeof window.searchUniverse,
    visibilityType: typeof window.updateUniverseVisibility,
    earthMatches: window.searchUniverse('地球', false).length,
    siriusMatches: window.searchUniverse('Sirius', false).length,
    ngcMatches: window.searchUniverse('NGC 1840', false).length
  }));
  expect(contract).toEqual({
    searchType: 'function',
    visibilityType: 'function',
    earthMatches: 2,
    siriusMatches: 1,
    ngcMatches: 1
  });
});

test('keeps the default search unfocused and focuses the first match when requested', async ({ page }) => {
  const before = await debugState(page);
  const contract = await page.evaluate(() => {
    const defaultMatches = window.searchUniverse('Sirius');
    const afterDefault = window.__universeDebug.snapshot();
    const focusedMatches = window.searchUniverse('Sirius', true);
    return {
      defaultMatches: defaultMatches.length,
      afterDefault,
      focusedMatches: focusedMatches.length,
      afterFocused: window.__universeDebug.snapshot()
    };
  });

  expect(contract.defaultMatches).toBe(1);
  expect(contract.focusedMatches).toBe(1);
  expect(contract.afterDefault.selectedTitle).toBe(before.selectedTitle);
  expect(contract.afterDefault.targetScaleLevel).toBe(before.targetScaleLevel);
  expect(contract.afterFocused.selectedTitle).toBe('天狼星 Sirius');
  expect(contract.afterFocused.targetScaleLevel).toBeLessThan(before.targetScaleLevel);
});

test('keeps search keyboard and UI-toggle semantics', async ({ page }) => {
  const input = page.locator('#searchInput');
  await input.fill('地球');
  await input.press('Enter');
  await expect.poll(() => debugState(page).then((state) => state.selectedTitle)).not.toBe('');
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await page.keyboard.press('h');
  await expect(page.locator('body')).toHaveClass(/ui-hidden/);
  await page.keyboard.press('h');
  await expect(page.locator('body')).not.toHaveClass(/ui-hidden/);
});

test('changes camera state for drag, wheel, pinch, resize, and retains a single live canvas', async ({ page }) => {
  const canvas = page.locator('#universeCanvas');
  const before = await canvas.boundingBox();
  const beforeState = await debugState(page);
  expect(before).not.toBeNull();
  await page.mouse.move(720, 450);
  await page.mouse.down();
  await page.mouse.move(820, 500, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => debugState(page).then((state) => state.desiredYaw)).not.toBe(beforeState.desiredYaw);
  await page.mouse.wheel(0, -420);
  await expect.poll(() => debugState(page).then((state) => state.targetScaleLevel)).not.toBe(beforeState.targetScaleLevel);
  const beforePinch = await debugState(page);
  const afterPinch = await page.evaluate(() => window.__universeDebug.pinch(320, 520));
  expect(afterPinch.targetScaleLevel).toBeLessThan(beforePinch.targetScaleLevel);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(canvas).toHaveCount(1);
  const after = await canvas.boundingBox();
  expect(Math.round(after.width)).toBe(1280);
  expect(Math.round(after.height)).toBe(800);
});

test('keeps keyboard navigation, speed modifiers, hover, click focus, and multiscale movement observable', async ({ page }) => {
  const movement = await page.evaluate(() => ({
    normal: window.__universeDebug.moveWithKeys(['KeyW'], 0.1),
    backward: window.__universeDebug.moveWithKeys(['KeyS'], 0.1),
    left: window.__universeDebug.moveWithKeys(['KeyA'], 0.1),
    right: window.__universeDebug.moveWithKeys(['KeyD'], 0.1),
    fast: window.__universeDebug.moveWithKeys(['KeyW', 'ShiftLeft'], 0.1),
    slow: window.__universeDebug.moveWithKeys(['KeyW', 'AltLeft'], 0.1),
    up: window.__universeDebug.moveWithKeys(['Space'], 0.1),
    down: window.__universeDebug.moveWithKeys(['ControlLeft'], 0.1)
  }));
  expect(movement.fast.distance).toBeGreaterThan(movement.normal.distance);
  expect(movement.slow.distance).toBeLessThan(movement.normal.distance);
  expect(movement.backward.distance).toBeGreaterThan(0);
  expect(movement.left.distance).toBeGreaterThan(0);
  expect(movement.right.distance).toBeGreaterThan(0);
  expect(movement.up.delta.y).toBeGreaterThan(0);
  expect(movement.down.delta.y).toBeLessThan(0);

  const clickResult = await page.evaluate(() => window.__universeDebug.hoverAndClickSearch('Sirius'));
  expect(clickResult.hoveredTitle).toBe('天狼星 Sirius');
  expect(clickResult.selectedTitle).toBe('天狼星 Sirius');
  expect(clickResult.targetScaleLevel).toBeLessThan(clickResult.before.targetScaleLevel);
});
