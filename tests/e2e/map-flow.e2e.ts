import { test, expect } from '@playwright/test'

test('loads the application successfully', async ({ page }) => {
   await page.goto('/')
   await expect(page).toHaveTitle(/MapBible/)
})

test('switches to journey mode', async ({ page }) => {
   await page.goto('/')
   await page.click('button[data-mode="journey"]')
   await expect(page).toHaveSelector('[data-mode="journey"]')
})

test('searches for a location', async ({ page }) => {
   await page.goto('/')
   await page.fill('[data-testid="search-input"]', 'Jerusalem')
   await page.click('[data-testid="search-button"]')
   await expect(page.locator('[data-testid="search-result"]')).toContainText('Jerusalem')
})

test('reads bible text', async ({ page }) => {
   await page.goto('/')
   await page.click('[data-mode="bible"]')
   await page.waitForSelector('[data-testid="bible-container"]')
   await expect(page.locator('[data-testid="bible-container"]')).toBeVisible()
})

test('navigates through family mode', async ({ page }) => {
   await page.goto('/')
   await page.click('[data-mode="family"]')
   await expect(page.locator('[data-testid="family-container"]')).toBeVisible()
})
