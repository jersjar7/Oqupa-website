// IA-02 — the COMPARTIR window, end to end, against STAGING (or `npm run dev`,
// which uses staging), signed in as an owner with active listings: Mis
// propiedades ⋯ → Compartir, at a phone and a computer width.
//
// By default getShareKit is MOCKED (the callable and the kit files are answered
// by the test), so the window is checked without drawing anything. With
// SHARE_REAL=1 the real callable on staging draws the real kit, and the files
// are downloaded from images-staging.oqupa.com.
//
// WhatsApp and Facebook are never reached: their pages are answered by the
// test, which records the address the window opened. The Facebook page has a
// box, so the third step — pasting the copied text — is really done.
//
// Port 5173 for SHARE_REAL=1: images-staging.oqupa.com answers CORS only for
// localhost:5173 and the staging site, and a refused fetch opens the file in a
// tab instead of downloading it.
//
//   npx vite --port 5173 &
//   SHARE_CREDS=/path/.env.local E2E_BASE_URL=http://localhost:5173 \
//     npx playwright test shareWindow --project=desktop --project=phone
//
// SHARE_CREDS is a KEY=value file with STAGING_TEST_EMAIL / STAGING_TEST_PASSWORD
// (the platform repo's gitignored .env.local). SHOTS_DIR saves a screenshot of
// each page of the window. Never point it at production.
import { test, expect, type Page, type BrowserContext, type Download } from '@playwright/test'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const credsPath = process.env.SHARE_CREDS
const creds = credsPath
  ? Object.fromEntries(
      readFileSync(credsPath, 'utf8')
        .split('\n')
        .filter((l) => /^[A-Z_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
    )
  : null
const REAL = process.env.SHARE_REAL === '1'
const shots = process.env.SHOTS_DIR
const downloads = process.env.SHARE_DOWNLOADS

const IMG_HOST = 'https://images-staging.oqupa.com'
const SITE = 'https://oqupa-staging.web.app'
// A 1×1 JPEG and a one-page PDF, enough for a download to be a real file.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
)
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
)

function mockKit(listingId: string) {
  const link = (d: string, m = 'web') => `${SITE}/property/${listingId}?utm_source=share&utm_medium=${m}&utm_content=${d}`
  const file = (k: string, ext = 'jpg') => `${IMG_HOST}/share-kit/mock/${listingId}/abcdef012345-${k}.${ext}`
  const text = (d: string) => `Casa en venta en Castilla · US$ 96,000\n3 hab. · 2 baños · 160 m²\nMírala en Oqupa: ${link(d)}`
  return {
    listingId,
    version: 'mock',
    cached: true,
    renderedAt: null,
    destinations: {
      whatsapp: { text: text('whatsapp'), link: link('whatsapp') },
      facebook: { text: text('facebook'), link: link('facebook') },
      messenger: { text: text('messenger'), link: link('messenger') },
      copy: { text: text('copy'), link: link('copy') },
      whatsapp_estado: { text: null, link: link('whatsapp_estado', 'qr'), image: file('estado') },
      instagram_story: { text: null, link: link('instagram_story', 'qr'), image: file('story') },
    },
    images: {
      story: { url: file('story'), link: link('instagram_story', 'qr') },
      estado: { url: file('estado'), link: link('whatsapp_estado', 'qr') },
      post: { url: file('post'), link: link('post', 'qr') },
      square: { url: file('square'), link: link('square', 'qr') },
    },
    ficha: { url: file('ficha', 'pdf'), link: link('ficha_qr', 'qr') },
  }
}

interface Kit { destinations: Record<string, { text: string | null; link: string }>; images: Record<string, { url: string; link: string }>; ficha: { url: string; link: string } }

async function shot(page: Page, name: string, project: string) {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(shots, `${project}-${name}.png`) })
}

/** WhatsApp and Facebook answered locally; the addresses opened are recorded. */
async function fakeOutsideSites(context: BrowserContext, opened: string[]) {
  const page = (title: string) => `<!doctype html><meta charset="utf-8"><title>${title}</title><textarea aria-label="Di algo sobre esto" style="width:90%;height:200px"></textarea>`
  await context.route(/^https:\/\/(wa\.me|api\.whatsapp\.com|www\.facebook\.com)\//, (route) => {
    opened.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'text/html', body: page('fuera de Oqupa') })
  })
}

async function mockShareKit(context: BrowserContext) {
  await context.route(/cloudfunctions\.net\/getShareKit/, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } })
    }
    const body = route.request().postDataJSON() as { data: { listingId: string; surface: string } }
    expect(body.data.surface).toBe('web')
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ result: mockKit(body.data.listingId) }),
    })
  })
  await context.route(`${IMG_HOST}/share-kit/mock/**`, (route) => {
    const pdf = route.request().url().endsWith('.pdf')
    return route.fulfill({
      status: 200,
      contentType: pdf ? 'application/pdf' : 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: pdf ? PDF : JPEG,
    })
  })
}

async function saveDownload(d: Download, project: string) {
  const name = d.suggestedFilename()
  if (downloads) {
    mkdirSync(downloads, { recursive: true })
    await d.saveAs(join(downloads, `${project}-${name}`))
  }
  return name
}

test.describe.configure({ mode: 'serial' })

test('Mis propiedades ⋯ → Compartir: WhatsApp, Facebook, images and the ficha', async ({ page, context, browserName }, testInfo) => {
  test.skip(!creds, 'needs SHARE_CREDS (staging QA account)')
  test.skip(/oqupa\.com/.test(testInfo.project.use.baseURL ?? ''), 'staging only')
  test.skip(!['desktop', 'phone'].includes(testInfo.project.name), 'computer and phone widths')
  test.setTimeout(REAL ? 300_000 : 180_000)
  const project = testInfo.project.name === 'desktop' ? 'computer-1280' : 'phone-390'
  if (testInfo.project.name === 'desktop') await page.setViewportSize({ width: 1280, height: 860 })
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const phone = testInfo.project.name === 'phone'
  if (phone) {
    // The phone's share sheet, recorded: headless Chrome has none to show.
    await context.addInitScript(() => {
      const w = window as unknown as { __shared: string[] }
      w.__shared = []
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d: { files?: File[] }) => !!d.files?.length })
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (d: { files: File[] }) => { w.__shared.push(d.files[0]!.name) },
      })
    })
  }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const opened: string[] = []
  await fakeOutsideSites(context, opened)
  if (!REAL) await mockShareKit(context)
  let kit: Kit | null = null
  page.on('response', async (r) => {
    if (/getShareKit/.test(r.url()) && r.request().method() === 'POST' && r.ok()) kit = (await r.json()).result
  })

  // Sign in and open the first active listing's ⋯ → Compartir.
  await page.goto('/app/login')
  const cookies = page.getByRole('button', { name: /rechazar/i })
  if (await cookies.isVisible({ timeout: 3000 }).catch(() => false)) await cookies.click()
  await page.getByRole('button', { name: /continuar con correo/i }).click()
  await page.getByLabel('Correo electrónico').fill(creds!.STAGING_TEST_EMAIL!)
  await page.getByLabel('Contraseña', { exact: true }).fill(creds!.STAGING_TEST_PASSWORD!)
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/app/login'), { timeout: 30_000 })
  await page.goto('/app/listings')
  const more = page.getByRole('button', { name: 'Más opciones' })
  await expect(more.first()).toBeVisible({ timeout: 30_000 })
  let opened_ = false
  for (let i = 0; i < (await more.count()) && !opened_; i++) {
    await more.nth(i).click()
    const share = page.getByTestId('listing-actions-menu').getByRole('button', { name: 'Compartir' })
    if (await share.count()) {
      await share.click()
      opened_ = true
    } else await page.keyboard.press('Escape')
  }
  expect(opened_, 'an active listing with Compartir').toBe(true)

  const win = page.locator('[data-share-window]')
  await expect(win).toHaveAttribute('data-view', 'sheet', { timeout: REAL ? 150_000 : 30_000 })
  const box = win.getByRole('textbox', { name: 'Mensaje' })
  await expect(box).toBeVisible()
  expect(kit).not.toBeNull()
  const k = kit as unknown as Kit
  await expect(box).toHaveValue(k.destinations.copy.text!)
  await shot(page, '01-compartir', project)

  // Copiar texto.
  await win.getByRole('button', { name: /^Copiar texto/ }).click()
  await expect(win.getByText('Texto copiado')).toBeVisible()
  await shot(page, '02-texto-copiado', project)

  // WhatsApp: wa.me with the text written and no number.
  await box.fill(`Hola, te paso esta casa:\n${k.destinations.copy.link}`)
  await win.getByRole('button', { name: /^WhatsApp/ }).click()
  await expect(win).toHaveAttribute('data-view', 'whatsapp')
  await shot(page, '03-whatsapp', project)
  const [wa] = await Promise.all([context.waitForEvent('page'), win.getByRole('button', { name: /Abrir WhatsApp/i }).click()])
  await wa.waitForLoadState()
  const waUrl = new URL(opened.find((u) => u.includes('wa.me'))!)
  expect(waUrl.hostname).toBe('wa.me')
  expect(waUrl.pathname).toBe('/')
  expect(waUrl.searchParams.get('text')).toBe(`Hola, te paso esta casa:\n${k.destinations.whatsapp.link}`)
  expect(waUrl.searchParams.has('phone')).toBe(false)
  await wa.close()

  // Facebook in three steps, ending with the text pasted in Facebook's box.
  await win.getByRole('button', { name: 'Compartir' }).click()
  await win.getByRole('button', { name: /^Facebook/ }).click()
  await expect(win).toHaveAttribute('data-view', 'facebook')
  await shot(page, '04-facebook', project)
  const fbText = `Hola, te paso esta casa:\n${k.destinations.facebook.link}`
  await win.getByRole('button', { name: /^Copiar texto$/i }).click()
  await expect(win.getByText('Texto copiado')).toBeVisible()
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(fbText)
  const [fb] = await Promise.all([context.waitForEvent('page'), win.getByRole('button', { name: /Abrir Facebook/i }).click()])
  await fb.waitForLoadState()
  const fbUrl = new URL(opened.find((u) => u.includes('facebook.com'))!)
  expect(fbUrl.pathname).toBe('/sharer/sharer.php')
  expect(fbUrl.searchParams.get('u')).toBe(k.destinations.facebook.link)
  if (browserName === 'chromium') {
    const fbBox = fb.getByRole('textbox')
    await fbBox.click()
    await fb.keyboard.press(process.platform === 'darwin' ? 'Meta+V' : 'Control+V')
    await expect(fbBox).toHaveValue(fbText)
  }
  await fb.close()

  // Estado / Instagram: the 9:16 image saved — through the share sheet on a
  // phone (so it lands in Fotos), downloaded on a computer.
  for (const [row, view, file] of [['Estado de WhatsApp', 'estado', 'estado'], ['Instagram historia', 'instagram', 'historia']] as const) {
    await win.getByRole('button', { name: 'Compartir' }).click()
    // On a phone the image is fetched when its page opens, for the share sheet.
    const fetched = phone
      ? page.waitForResponse((r) => r.url().includes(view === 'estado' ? '-estado.' : '-story.') && r.request().resourceType() === 'fetch')
      : null
    await win.getByRole('button', { name: new RegExp(`^${row}`) }).click()
    await expect(win).toHaveAttribute('data-view', view)
    await expect(win.getByRole('img', { name: new RegExp(row) })).toHaveJSProperty('complete', true)
    // Drawn, not just finished: the screenshot shows the image itself.
    await expect.poll(() => win.getByRole('img', { name: new RegExp(row) }).evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await shot(page, `05-${view}`, project)
    if (fetched) {
      await expect(win.getByText('Elige «Guardar imagen»')).toBeVisible()
      await expect(win.getByText(/Pásala a tu celular/)).toHaveCount(0)
      await fetched
      // The button waits (loading) until its image is ready.
      await expect(win.getByRole('button', { name: /Guardar imagen/i })).not.toHaveAttribute('aria-busy', 'true')
      await win.getByRole('button', { name: /Guardar imagen/i }).click()
      await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toContainEqual(
        expect.stringMatching(new RegExp(`^oqupa-${file}-.+\\.(jpg|png)$`)),
      )
    } else {
      await expect(win.getByText('Pásala a tu celular y ábrela desde ahí')).toBeVisible()
      const [d] = await Promise.all([page.waitForEvent('download'), win.getByRole('button', { name: /Guardar imagen/i }).click()])
      expect(await saveDownload(d, project)).toMatch(new RegExp(`^oqupa-${file}-.+\\.(jpg|png)$`))
    }
  }

  // Imágenes para redes: three Descargar.
  await win.getByRole('button', { name: 'Compartir' }).click()
  await win.getByRole('button', { name: /^Imágenes para redes/ }).click()
  await expect(win).toHaveAttribute('data-view', 'images')
  for (const img of await win.getByRole('img').all()) await expect(img).toHaveJSProperty('complete', true)
  await shot(page, '06-imagenes', project)
  const names: string[] = []
  for (const b of await win.getByRole('button', { name: /Descargar/i }).all()) {
    const [d] = await Promise.all([page.waitForEvent('download'), b.click()])
    names.push(await saveDownload(d, project))
  }
  expect(names.map((n) => n.split('-')[1])).toEqual(['historia', 'publicacion', 'cuadrada'])

  // Ficha en PDF: Descargar, then Imprimir.
  await win.getByRole('button', { name: 'Compartir' }).click()
  await win.getByRole('button', { name: /^Ficha en PDF/ }).click()
  await expect(win).toHaveAttribute('data-view', 'pdf')
  await shot(page, '07-ficha', project)
  const [pdf] = await Promise.all([page.waitForEvent('download'), win.getByRole('button', { name: /Descargar PDF/i }).click()])
  expect(await saveDownload(pdf, project)).toMatch(/^oqupa-ficha-.+\.pdf$/)
  // Imprimir opens the PDF itself in a new tab, where the browser's viewer prints it.
  const [tab] = await Promise.all([context.waitForEvent('page'), win.getByRole('button', { name: /Imprimir/i }).click()])
  await expect.poll(() => tab.url()).toBe(k.ficha.url)
  expect(await tab.evaluate(() => window.opener)).toBeNull()
  await tab.close()
  await expect(page.locator('iframe[data-ficha-print], iframe[src^="blob:"]')).toHaveCount(0)

  // The QR links in the kit open this listing.
  for (const l of [k.ficha.link, ...Object.values(k.images).map((i) => i.link)]) {
    expect(new URL(l).pathname).toMatch(/^\/property\/[A-Za-z0-9_-]+$/)
  }
  if (downloads) writeFileSync(join(downloads, `${project}-kit.json`), JSON.stringify(k, null, 2))
  expect(errors).toEqual([])
})
