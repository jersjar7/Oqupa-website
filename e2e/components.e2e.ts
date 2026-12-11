// UI-03 component library, in real Chrome: what jsdom cannot show —
// maxLength cutting a paste, where the caret lands after reformatting,
// widths and tooltip positions. Runs against the staging-only /components
// page (not built for production). A missing page FAILS — a crashed page must
// never pass as "skipped" — unless E2E_PRODUCTION=1 says the target is
// production, where the page is absent on purpose.
//
//   npx vite --port 5179 &
//   E2E_BASE_URL=http://localhost:5179 npx playwright test components --project=desktop --project=phone --project=webkit
import { test, expect, type Locator, type Page } from '@playwright/test'

const CONSENT = JSON.stringify({ v: 1, choice: 'rejected', at: '2026-12-10T00:00:00.000Z' })

async function openComponents(page: Page) {
  await page.addInitScript((c) => { try { localStorage.setItem('oqupa:cookie-consent', c) } catch { /* private mode */ } }, CONSENT)
  await page.goto('/components')
  if (process.env.E2E_PRODUCTION === '1') {
    test.skip(true, '/components is not built for production')
    return
  }
  await expect(page.locator('#botones'), 'the /components page did not render').toBeVisible({ timeout: 15_000 })
}

/** Every listed bar's tooltip lies inside the chart's box. */
async function tooltipsInside(page: Page, chart: Locator, indexes: number[]) {
  const c = (await chart.boundingBox())!
  for (const i of indexes) {
    await chart.locator('li').nth(i).hover({ force: true })
    const tip = chart.getByRole('tooltip')
    await expect(tip).toBeVisible()
    const t = (await tip.boundingBox())!
    expect(t.x, `bar ${i}: left edge`).toBeGreaterThanOrEqual(c.x - 0.5)
    expect(t.x + t.width, `bar ${i}: right edge`).toBeLessThanOrEqual(c.x + c.width + 0.5)
  }
  await page.mouse.move(0, 0)
}

test.describe('UI-03 components in a real browser', () => {
  test.beforeEach(async ({ page, context, baseURL, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
    await openComponents(page)
  })

  for (const pasted of ['482 910', 'Tu código es 482910', '482-910', 'Tu código de 6 dígitos es 482910']) {
    test(`the code field keeps every digit of a paste: «${pasted}»`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'clipboard permissions are Chrome-only in Playwright')
      const box = page.getByTestId('live-code').getByLabel('Código de 6 dígitos')
      await box.click()
      await page.evaluate((t) => navigator.clipboard.writeText(t), pasted)
      await page.keyboard.press('ControlOrMeta+V')
      await expect(box).toHaveValue('482910')
    })
  }

  test('the phone field keeps the caret after a digit typed in the middle', async ({ page }) => {
    const box = page.getByTestId('live-phone').getByLabel('Celular')
    await box.fill('')
    await box.pressSequentially('98765432')
    await expect(box).toHaveValue('987 654 32')
    await box.evaluate((el: HTMLInputElement) => el.setSelectionRange(5, 5)) // after "987 6"
    await page.keyboard.type('1')
    await expect(box).toHaveValue('987 615 432')
    expect(await box.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(6)
    await page.keyboard.type('0') // already 9 digits: refused, caret stays
    await expect(box).toHaveValue('987 615 432')
  })

  test('backspace right after a space deletes the digit before it', async ({ page }) => {
    const box = page.getByTestId('live-phone').getByLabel('Celular')
    await box.fill('')
    await box.pressSequentially('987654')
    await expect(box).toHaveValue('987 654')
    await box.evaluate((el: HTMLInputElement) => el.setSelectionRange(4, 4)) // after "987 "
    await page.keyboard.press('Backspace')
    await expect(box).toHaveValue('986 54')
    expect(await box.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(2)
  })

  test('a content-width button keeps its width while its spinner shows', async ({ page }) => {
    const button = page.getByTestId('live-loading').getByRole('button')
    const before = (await button.boundingBox())!.width
    await button.click()
    await expect(button.locator('[data-spinner]')).toBeVisible()
    const during = (await button.boundingBox())!.width
    expect(Math.abs(during - before)).toBeLessThan(0.5)
  })

  test('every tooltip stays inside the chart, at the ends and in between', async ({ page }) => {
    const chart = page.getByTestId('live-chart').getByRole('group')
    await chart.scrollIntoViewIfNeeded()
    const n = await chart.locator('li').count()
    await tooltipsInside(page, chart, [0, 1, 2, Math.floor(n / 2), n - 3, n - 2, n - 1])
  })

  test('90 days fit the width: no bar outside the chart, tooltips inside', async ({ page }) => {
    const cell = page.getByTestId('live-chart-90')
    const chart = cell.getByRole('group')
    await chart.scrollIntoViewIfNeeded()
    const bars = chart.locator('li')
    expect(await bars.count()).toBe(90)
    const c = (await cell.boundingBox())!
    const last = (await bars.last().boundingBox())!
    expect(last.x + last.width).toBeLessThanOrEqual(c.x + c.width + 0.5)
    expect(await chart.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await tooltipsInside(page, chart, [0, 1, 2, 45, 87, 88, 89])
  })

  test('search: tapping Reintentar retries (Safari blurs the box on a tap)', async ({ page, isMobile }) => {
    const cell = page.getByTestId('live-search-retry')
    const box = cell.getByRole('combobox', { name: 'Buscar' })
    await box.click()
    await box.pressSequentially('cast')
    const retry = cell.getByRole('button', { name: 'Reintentar' })
    await expect(retry).toBeVisible()
    if (isMobile) await retry.tap()
    else await retry.click()
    await expect(cell.getByRole('option', { name: /Castilla/ })).toBeVisible()
  })

  test('search: pressing the Recientes heading keeps the panel open', async ({ page }) => {
    const cell = page.getByTestId('live-search')
    const box = cell.getByRole('combobox', { name: 'Buscar' })
    await box.click()
    await cell.getByText('Recientes').click()
    await expect(box).toHaveAttribute('aria-expanded', 'true')
    await expect(cell.getByRole('listbox')).toBeVisible()
  })

  test('the confirm window keeps Tab inside, both ways (Safari included)', async ({ page }) => {
    await page.locator('#ventanas').getByRole('button', { name: 'Quitar a Jorge' }).click()
    // The live one is drawn on top of the page (a portal into <body>).
    const dialog = page.locator('body > div > [role="alertdialog"]')
    await expect(dialog).toBeVisible()
    for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `after ${key}`).toBe(true)
    }
  })

  test('search: Esc twice keeps the text', async ({ page }) => {
    const box = page.getByTestId('live-search').getByRole('combobox', { name: 'Buscar' })
    await box.click()
    await box.pressSequentially('cast')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(box).toHaveValue('cast')
  })
})
