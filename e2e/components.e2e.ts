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

// UI-03b — listing card, photos, paying, status and notifications,
// opportunities. Clicks, the keyboard and what a screen reader is told.
test.describe('UI-03b components in a real browser', () => {
  test.beforeEach(async ({ page }) => { await openComponents(page) })

  test('card: the heart saves without opening the listing; hover reaches the map pin', async ({ page, isMobile }) => {
    const cell = page.getByTestId('live-card')
    await cell.scrollIntoViewIfNeeded()
    const heart = cell.getByRole('button', { name: 'Guardar' })
    const url = page.url()
    await expect(heart).toHaveAttribute('aria-pressed', 'false')
    if (isMobile) await heart.tap()
    else await heart.click()
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    expect(page.url()).toBe(url)
    if (!isMobile) {
      await cell.getByRole('link').hover()
      await expect(page.getByTestId('live-card-pin')).toContainText('oscuro')
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('live-card-pin')).toContainText('normal')
    }
  })

  test('card: one link with the price and place, then the heart, in Tab order', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari does not Tab to links by default')
    const cell = page.getByTestId('live-card')
    const link = cell.getByRole('link')
    await expect(link).toHaveAccessibleName(/US\$ 96,000.*Casa · 3 hab\. · 160 m².*Urb\. Miraflores, Castilla/)
    await link.focus()
    await page.keyboard.press('Tab')
    await expect(cell.getByRole('button', { name: 'Guardar' })).toBeFocused()
  })

  test('photos: Enter on the zone opens the file chooser', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'file chooser events are Chrome-only here')
    const zone = page.getByTestId('live-photos').getByRole('button', { name: /Arrastra fotos o elígelas/ })
    await zone.focus()
    const chooser = page.waitForEvent('filechooser')
    await page.keyboard.press('Enter')
    expect((await chooser).isMultiple()).toBe(true)
  })

  test('photos: a file that cannot be used is refused in live Publicar\'s words; the photo with it is added and uploads', async ({ page }) => {
    const cell = page.getByTestId('live-photos')
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await cell.locator('input[type=file]').setInputFiles([
      { name: 'plano.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') },
      { name: 'sala.png', mimeType: 'image/png', buffer: png },
    ])
    await expect(cell.getByRole('status').filter({ hasText: 'no se puede usar' })).toHaveText('1 foto no se puede usar y no la agregamos. Elige otra foto.')
    await expect(cell.getByRole('listitem')).toHaveCount(4)
    await expect(cell.getByRole('progressbar')).toHaveCount(0, { timeout: 5000 })
    await expect(cell.getByRole('button', { name: /Foto 4 de 4/ })).toBeVisible()
  })

  test('photos: → moves a photo and keeps focus on it; Enter makes it the cover', async ({ page }) => {
    const cell = page.getByTestId('live-photos')
    const order = page.getByTestId('live-photos-order')
    await cell.getByRole('button', { name: /Foto 1 de 3/ }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(order).toHaveText('p2,p1,p3')
    await expect(cell.getByRole('button', { name: /Foto 2 de 3/ })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(order).toHaveText('p1,p2,p3')
    await expect(cell.getByRole('button', { name: /Foto 1 de 3, portada/ })).toBeVisible()
  })

  test('photos: × removes a photo and Deshacer puts it back in its place', async ({ page }) => {
    const cell = page.getByTestId('live-photos')
    await cell.getByRole('button', { name: 'Quitar foto 2' }).click()
    await expect(page.getByTestId('live-photos-order')).toHaveText('p1,p3')
    await page.getByTestId('toast-region').getByTestId('toast').filter({ hasText: 'Foto quitada' }).getByRole('button', { name: 'Deshacer' }).click()
    await expect(page.getByTestId('live-photos-order')).toHaveText('p1,p2,p3')
  })

  test('company: the right RUC shows the company; another turns red and stops the payment', async ({ page }) => {
    const cell = page.getByTestId('live-company')
    await cell.getByRole('checkbox', { name: 'Compro para mi empresa' }).click()
    const ruc = cell.getByLabel('RUC', { exact: true })
    await ruc.fill('20601234567')
    await expect(cell.getByText('SOL DEL NORTE INMOBILIARIA S.A.C.')).toBeVisible()
    await expect(cell.getByText('Tu comprobante sirve para tu crédito fiscal.')).toBeVisible()
    await expect(cell).not.toContainText('sin IGV')
    await ruc.fill('20609999999')
    await expect(ruc).toHaveAttribute('aria-invalid', 'true')
    const pay = cell.getByRole('button', { name: 'Continuar al pago' })
    await expect(pay).toHaveAttribute('aria-disabled', 'true')
    await expect(pay).toHaveAccessibleDescription('Revisa tu RUC para continuar')
  })

  test('pay: a double click is one charge; it says the secure payment is opening', async ({ page }) => {
    const cell = page.getByTestId('live-pay')
    await cell.getByRole('button', { name: 'Continuar al pago' }).dblclick()
    await expect(cell.getByRole('status')).toHaveText('Abriendo el pago seguro…')
    await expect(page.getByTestId('live-pay-count')).toHaveText('Clics que cobrarían: 1')
  })

  test('status: chosen with the keyboard, acts at once, Deshacer undoes', async ({ page }) => {
    const cell = page.getByTestId('live-status')
    const chip = cell.getByRole('button', { name: 'Estado: Disponible' })
    await chip.focus()
    await page.keyboard.press('ArrowDown')
    const menu = cell.getByRole('menu', { name: 'Estado de la propiedad' })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitemradio', { name: /Disponible/ })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(menu).toBeHidden()
    await expect(cell.getByRole('button', { name: 'Estado: Alquilada' })).toBeFocused()
    const toast = page.getByTestId('toast-region').getByTestId('toast')
    await expect(toast).toContainText('Marcada como alquilada')
    await toast.getByRole('button', { name: 'Deshacer' }).click()
    await expect(cell.getByRole('button', { name: 'Estado: Disponible' })).toBeVisible()
  })

  test('status: Esc closes the menu and gives focus back to the chip', async ({ page }) => {
    const chip = page.getByTestId('live-status').getByRole('button', { name: /Estado/ })
    await chip.click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('live-status').getByRole('menu')).toBeHidden()
    await expect(chip).toBeFocused()
  })

  test('notifications: opening one reads it; "Marcar todo como leído" clears the rest and goes', async ({ page }) => {
    const panel = page.getByTestId('live-notif').getByRole('region', { name: 'Notificaciones' })
    const first = panel.getByRole('button', { name: /Sol del Norte publicó/ })
    await expect(first).toHaveAccessibleName(/No leída/)
    await first.click()
    await expect(first).not.toHaveAccessibleName(/No leída/)
    await panel.getByRole('button', { name: 'Marcar todo como leído' }).click()
    await expect(panel.getByRole('button', { name: /No leída/ })).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Marcar todo como leído' })).toHaveCount(0)
  })

  test('opportunity: open it, write, Enviar — it moves to "Esperando al dueño"', async ({ page }) => {
    // The page draws some menus open as examples; the first press anywhere
    // closes them and the page gets shorter, which on a phone moves this item
    // between press and release. Close them first (a page artefact only).
    await page.locator('h1').click()
    const cell = page.getByTestId('live-opportunity')
    const item = cell.getByRole('button', { name: /Quiere vender/ })
    await item.click()
    await expect(item).toHaveAttribute('aria-current', 'true')
    const send = cell.getByRole('button', { name: 'Enviar' })
    await expect(send).toHaveAccessibleDescription('Escribe un mensaje')
    await cell.getByLabel('Mensaje para el dueño').fill('Hola, soy Jorge de Sol del Norte.')
    await expect(send).not.toHaveAttribute('aria-disabled', 'true')
    await send.click()
    await expect(page.getByTestId('toast-region').getByTestId('toast').filter({ hasText: 'Mensaje enviado al dueño' })).toBeVisible()
    await expect(item).toContainText('Esperando al dueño')
  })
})
