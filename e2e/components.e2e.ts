// UI-03 component library, in real Chrome: what jsdom cannot show —
// maxLength cutting a paste, where the caret lands after reformatting,
// widths and tooltip positions. Runs against the staging-only /components
// page (not built for production), so it skips where the page is absent.
//
//   npx vite --port 5179 &
//   E2E_BASE_URL=http://localhost:5179 npx playwright test components --project=desktop
import { test, expect, type Page } from '@playwright/test'

const CONSENT = JSON.stringify({ v: 1, choice: 'rejected', at: '2026-12-10T00:00:00.000Z' })

async function openComponents(page: Page) {
  await page.addInitScript((c) => { try { localStorage.setItem('oqupa:cookie-consent', c) } catch { /* private mode */ } }, CONSENT)
  await page.goto('/components')
  const present = await page.locator('#botones').waitFor({ timeout: 15_000 }).then(() => true, () => false)
  test.skip(!present, '/components is not built here (production)')
}

test.describe('UI-03 components in a real browser', () => {
  test.beforeEach(async ({ page, context, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
    await openComponents(page)
  })

  for (const pasted of ['482 910', 'Tu código es 482910', '482-910']) {
    test(`the code field keeps every digit of a paste: «${pasted}»`, async ({ page }) => {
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

  test("the first bar's tooltip stays inside the chart", async ({ page }) => {
    const chart = page.getByTestId('live-chart').getByRole('group')
    await chart.scrollIntoViewIfNeeded()
    await chart.locator('li').first().hover()
    const tip = chart.getByRole('tooltip')
    await expect(tip).toBeVisible()
    const t = (await tip.boundingBox())!
    const c = (await chart.boundingBox())!
    expect(t.x).toBeGreaterThanOrEqual(c.x - 0.5)
  })
})
