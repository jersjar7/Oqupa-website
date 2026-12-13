// @vitest-environment jsdom
// NEG-05 — the page an owner opens from WhatsApp: oqupa.com/informe/<reportId>.
// No app, no account; the link is the key (spec 04 §4). Concept screens
// m-w-report, m-w-report-2 (numbers) and m-w-report-off (no longer available).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { OwnerReportAnswer } from '../types'
import { stripReportFragment } from '@/lib/privatePaths'

const svc = vi.hoisted(() => ({
  fetchOwnerReport: vi.fn(),
  recordOwnerReportOpen: vi.fn(),
}))
vi.mock('../ownerReportService', () => svc)
vi.mock('@/lib/clientId', () => ({ getOrCreateClientId: () => 'device-0123456789abcdef' }))
const privacy = vi.hoisted(() => ({ setPrivatePage: vi.fn() }))
vi.mock('@/lib/analyticsSuppression', () => privacy)
// The site footer is not what is under test here.
vi.mock('@/components/layout/Footer', () => ({ default: () => <footer>pie</footer> }))

import OwnerReportPage from '../OwnerReportPage'

const ID = 'abcdefghijklmnopqrstuv'
const KEY = 'KEY_key-0123456789abcd'

function okAnswer(over: Partial<OwnerReportAnswer> = {}): OwnerReportAnswer {
  return {
    status: 'ok',
    title: 'Casa en Los Ejidos',
    operationType: 'venta',
    preparedBy: { firstName: 'Lucía', inmName: 'Sol del Norte' },
    period: 30,
    numbersReady: true,
    from: '2026-11-12',
    to: '2026-12-11',
    updatedAt: '2026-12-12T09:31:00Z',
    numbers: { shown: 640, seen: 84, saved: 12, whatsapp: 5 },
    daily: { start: '2026-11-12', seen: Array.from({ length: 30 }, (_, i) => i % 5), marks: [{ day: '2026-11-24', kind: 'price-down' }] },
    searches: { status: 'not-recorded' },
    pricePerM2: { status: 'ok', n: 7, mine: 2640, median: 2400, step: 100, pct: 10, bins: [], district: 'Los Ejidos', usdRate: 3.75 },
    ...over,
  }
}

function open(path = `/informe/${ID}`) {
  window.history.replaceState(null, '', path)
  return render(
    <MemoryRouter initialEntries={[path.split('#')[0] ?? path]}>
      <Routes><Route path="/informe/:reportId" element={<OwnerReportPage />} /></Routes>
    </MemoryRouter>,
  )
}

/** Lets the fetch resolve and React render it. */
async function settle() {
  await act(async () => { await Promise.resolve() })
  await act(async () => { await Promise.resolve() })
}

function clearCookies() {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; max-age=0; path=/informe/${ID}`
  }
}

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  vi.useFakeTimers()
  svc.fetchOwnerReport.mockReset().mockResolvedValue(okAnswer())
  svc.recordOwnerReportOpen.mockReset().mockResolvedValue({ counted: true })
  privacy.setPrivatePage.mockReset()
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  clearCookies()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  document.querySelectorAll('meta[name="robots"]').forEach((m) => m.remove())
})

describe('the report', () => {
  it('shows the concept\'s header, the four numbers and the daily line', async () => {
    open()
    await settle()
    expect(svc.fetchOwnerReport).toHaveBeenCalledWith(ID)
    expect(screen.getByText('Informe de tu casa')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Casa en Los Ejidos' })).toBeTruthy()
    expect(screen.getByText('Preparado por Lucía · Sol del Norte')).toBeTruthy()
    expect(screen.getByText('Sol del Norte ve cuándo abres este informe.')).toBeTruthy()
    expect(screen.getByText('Últimos 30 días')).toBeTruthy()
    expect(screen.getByText(/^Actualizado /)).toBeTruthy()
    const totals = screen.getByTestId('numbers-totals')
    for (const [label, value] of [['Se mostró', '640'], ['La abrieron', '84'], ['La guardaron', '12'], ['Tocaron WhatsApp', '5']]) {
      expect(totals.textContent).toContain(label)
      expect(totals.textContent).toContain(value)
    }
    expect(screen.getByTestId('numbers-by-day')).toBeTruthy()
    expect(screen.getByText('12 nov – 11 dic')).toBeTruthy()
    expect(screen.getByText('24 nov: bajó el precio')).toBeTruthy()
  })

  it('reads "Necesitamos más datos" for map searches — never the district\'s searches as the house\'s', async () => {
    open()
    await settle()
    const searches = screen.getByTestId('report-searches')
    expect(searches.textContent).toContain('Búsquedas del mapa')
    expect(searches.textContent).toContain('Necesitamos más datos')
    expect(searches.textContent).not.toMatch(/\d/)
  })

  it('shows one zone price, the owner screen\'s, and says what it is', async () => {
    open()
    await settle()
    const price = screen.getByTestId('report-price')
    expect(price.textContent).toContain('Tu precio por m²: S/.\u00a02,640')
    expect(price.textContent).toContain('Casas en venta en Los Ejidos: S/.\u00a02,400 por m², la mediana de 7 (precios pedidos, no de venta; dólares a S/.\u00a03.75).')
  })

  it('hides the zone price when there is none: the owner sees no measuring gaps', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({ pricePerM2: { status: 'too-few', n: 2, min: 5 } }))
    open()
    await settle()
    expect(screen.queryByTestId('report-price')).toBeNull()
    // Map searches stay: spec 04 §4.2 (decided 2026-12-12) says it reads "Necesitamos más datos" until PUB-38.
    expect(screen.getByTestId('report-searches').textContent).toContain('Necesitamos más datos')
  })

  it('hides the WhatsApp tile while WhatsApp taps are not recorded, and never explains it', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({ numbers: { shown: 640, seen: 84, saved: 12, whatsapp: null } }))
    open()
    await settle()
    const totals = screen.getByTestId('numbers-totals')
    expect(totals.querySelectorAll('li')).toHaveLength(3)
    expect(totals.textContent).not.toContain('Tocaron WhatsApp')
    expect(document.body.textContent).not.toContain('Todavía no registramos')
  })

  it('hides Desde dónde la abrieron when there are too few places', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({ places: { status: 'too-few', n: 2, min: 3 } }))
    open()
    await settle()
    expect(screen.queryByTestId('report-places')).toBeNull()
  })

  it('says "Necesitamos más datos" only once: for map searches', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({
      numbers: { shown: 640, seen: 84, saved: 12, whatsapp: null },
      places: { status: 'too-few', n: 2, min: 3 },
      pricePerM2: { status: 'too-few', n: 2, min: 5 },
    }))
    open()
    await settle()
    expect(document.body.textContent?.match(/Necesitamos más datos/g)).toHaveLength(1)
  })

  it('draws the daily bars across the card\'s full width, in solid Pacific Green', async () => {
    open()
    await settle()
    const bars = screen.getByTestId('numbers-by-day').querySelectorAll('[data-bars] li')
    expect(bars.length).toBe(30)
    for (const bar of Array.from(bars)) {
      expect(bar.className).not.toContain('max-w-4')
      expect(bar.className).toMatch(/\bbg-secondary\b|\bbg-green-d\b/)
      expect(bar.className).not.toContain('bg-green-soft2')
    }
  })

  // VAR-07 design review: at 200 px the chart filled a phone's first screen;
  // the concept draws it short. A computer keeps the taller chart.
  it('draws a shorter daily chart on a phone', async () => {
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({
      matches: q === '(max-width: 639px)', media: q, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    try {
      open()
      await settle()
      const bars = screen.getByTestId('numbers-by-day').querySelector('[data-bars]') as HTMLElement
      expect(bars.style.height).toBe('128px')
    } finally {
      window.matchMedia = original
    }
  })

  it('keeps the taller chart on a computer, and where the screen width cannot be read', async () => {
    open()
    await settle()
    const bars = screen.getByTestId('numbers-by-day').querySelector('[data-bars]') as HTMLElement
    expect(bars.style.height).toBe('200px')
  })

  it('ends with a slim footer: the logo and one line, not the site\'s marketing footer', async () => {
    open()
    await settle()
    expect(screen.queryByText('pie')).toBeNull()
    const footer = screen.getByTestId('report-footer')
    expect(footer.querySelector('img[alt="Oqupa"]')).toBeTruthy()
    expect(footer.querySelectorAll('p')).toHaveLength(1)
    expect(footer.querySelectorAll('a').length).toBeLessThanOrEqual(1)
  })

  it('leaves out the sections the sender did not choose', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({ numbers: undefined, daily: undefined, searches: undefined, pricePerM2: undefined }))
    open()
    await settle()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
    expect(screen.queryByTestId('numbers-by-day')).toBeNull()
    expect(screen.queryByTestId('report-searches')).toBeNull()
    expect(screen.queryByTestId('report-price')).toBeNull()
    expect(screen.queryByTestId('report-places')).toBeNull()
  })

  it('shows Desde dónde la abrieron only when chosen, by district name', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({
      places: { status: 'ok', n: 7, since: '2026-11-01', districts: { PE200101: 4, PE200104: 3 }, away: {} },
    }))
    open()
    await settle()
    const places = screen.getByTestId('report-places')
    expect(places.textContent).toContain('Desde dónde la abrieron')
    expect(places.textContent).toContain('Piura')
    expect(places.textContent).toContain('Castilla')
    expect(places.textContent).not.toContain('PE200')
  })

  // VAR-07 — the worst case (concept m-w-report-2, research P16): few people
  // with a known place. The card says how many, and each bar is that row's
  // share of them, so a group of 3 never reads as "everyone came from there".
  it('says how many people it knows the place of, and draws each place as a share of them', async () => {
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({
      places: { status: 'ok', n: 12, since: '2026-11-01', districts: { PE200101: 3 }, away: {} },
    }))
    open()
    await settle()
    const places = screen.getByTestId('report-places')
    expect(places.textContent).toContain('Sabemos el lugar de 12 personas.')
    expect(places.textContent).toContain('Solo lugares con 3\u00a0o\u00a0más.')
    const bar = places.querySelector('[data-share]') as HTMLElement
    expect(bar.style.width).toBe('25%')
  })

  it('never draws a bar past the whole card', async () => {
    // n can lag a row by a rounding of the server's groups; the bar stops at 100%.
    svc.fetchOwnerReport.mockResolvedValue(okAnswer({
      places: { status: 'ok', n: 3, since: '2026-11-01', districts: { PE200101: 4 }, away: {} },
    }))
    open()
    await settle()
    const bar = screen.getByTestId('report-places').querySelector('[data-share]') as HTMLElement
    expect(bar.style.width).toBe('100%')
  })

  it('says when the numbers are not ready yet (a listing published today)', async () => {
    svc.fetchOwnerReport.mockResolvedValue({
      status: 'ok', title: 'Casa en Los Ejidos', operationType: 'venta', preparedBy: { firstName: 'Lucía', inmName: null }, period: 30, numbersReady: false,
    })
    open()
    await settle()
    expect(screen.getByText(/Todavía no hay números/)).toBeTruthy()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
  })

  it('never shows a WhatsApp button: the server sends no business number to show', async () => {
    open()
    await settle()
    expect(screen.queryByText(/escribir a/i)).toBeNull()
    expect(document.querySelector('a[href*="wa.me"], a[href*="whatsapp"]')).toBeNull()
  })

  it('has no link that carries an owner_report tag', async () => {
    open()
    await settle()
    for (const a of Array.from(document.querySelectorAll('a'))) {
      expect(a.getAttribute('href') ?? '').not.toMatch(/owner_report|utm_/)
    }
  })

  it('keeps search engines out and Google/Meta away while on screen', async () => {
    const view = open()
    await settle()
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
    expect(privacy.setPrivatePage).toHaveBeenCalledWith(true)
    view.unmount()
    // Never switched back on from this page: analytics stay off for the rest of the page load.
    expect(privacy.setPrivatePage).not.toHaveBeenCalledWith(false)
    expect(document.querySelector('meta[name="robots"]')).toBeNull()
  })
})

describe('no longer available', () => {
  it('shows the concept\'s words, and whom to ask', async () => {
    svc.fetchOwnerReport.mockResolvedValue({ status: 'unavailable', preparedBy: { firstName: 'Lucía', inmName: 'Sol del Norte' } })
    open()
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'Este informe ya no está disponible' })).toBeTruthy()
    expect(screen.getByText('Pídele a Lucía uno nuevo.')).toBeTruthy()
    expect(screen.queryByText(/Actualizado/)).toBeNull()
    expect(screen.queryByTestId('numbers-totals')).toBeNull()
    await act(async () => { vi.advanceTimersByTime(10_000) })
    expect(svc.recordOwnerReportOpen).not.toHaveBeenCalled()
  })

  it('a malformed link never asks the server', async () => {
    open('/informe/short')
    await settle()
    expect(svc.fetchOwnerReport).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: 'Este informe ya no está disponible' })).toBeTruthy()
    expect(screen.getByText('Pídele uno nuevo a quien te lo envió.')).toBeTruthy()
  })

  it('a link the server calls invalid reads the same', async () => {
    svc.fetchOwnerReport.mockRejectedValue(Object.assign(new Error('x'), { code: 'functions/invalid-argument' }))
    open()
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'Este informe ya no está disponible' })).toBeTruthy()
  })
})

describe('a failed load', () => {
  it('offers to try again, and tries again', async () => {
    svc.fetchOwnerReport.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/internal' }))
    open()
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'No pudimos abrir el informe' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }))
    await settle()
    expect(svc.fetchOwnerReport).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { level: 1, name: 'Casa en Los Ejidos' })).toBeTruthy()
  })
})

describe('counting an open', () => {
  it('counts only after a moment on screen, once', async () => {
    open()
    await settle()
    await act(async () => { vi.advanceTimersByTime(2_000) })
    expect(svc.recordOwnerReportOpen).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(1_500) })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledTimes(1)
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledWith({ reportId: ID, deviceId: 'device-0123456789abcdef' })
    await act(async () => { vi.advanceTimersByTime(60_000) })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledTimes(1)
  })

  it('does not count while the tab is in the background', async () => {
    visibility = 'hidden'
    open()
    await settle()
    await act(async () => { vi.advanceTimersByTime(30_000) })
    expect(svc.recordOwnerReportOpen).not.toHaveBeenCalled()
    visibility = 'visible'
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    await act(async () => { vi.advanceTimersByTime(3_500) })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledTimes(1)
  })

  it('a page closed before the moment passes counts nothing', async () => {
    const view = open()
    await settle()
    view.unmount()
    await act(async () => { vi.advanceTimersByTime(10_000) })
    expect(svc.recordOwnerReportOpen).not.toHaveBeenCalled()
  })
})

describe('the sender\'s own browser', () => {
  it('removes #<senderKey> from the address at once, before anything loads', async () => {
    let hashWhenFetched = 'not fetched'
    svc.fetchOwnerReport.mockImplementation(async () => { hashWhenFetched = window.location.hash; return okAnswer() })
    open(`/informe/${ID}#${KEY}`)
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe(`/informe/${ID}`)
    await settle()
    expect(hashWhenFetched).toBe('')
  })

  it('tells the server at once, and remembers the answer in a cookie', async () => {
    svc.recordOwnerReportOpen.mockResolvedValue({ counted: false, sender: true })
    open(`/informe/${ID}#${KEY}`)
    await settle()
    await act(async () => { await Promise.resolve() })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledWith({ reportId: ID, deviceId: 'device-0123456789abcdef', senderKey: KEY })
    await act(async () => { await Promise.resolve() })
    expect(document.cookie).toContain(`oqupa_informe_${ID}=1`)
    cleanup()

    // Later, the same browser opens the plain link (copied from the address bar).
    svc.recordOwnerReportOpen.mockClear()
    open()
    await settle()
    await act(async () => { vi.advanceTimersByTime(3_500) })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledWith({ reportId: ID, deviceId: 'device-0123456789abcdef', senderDevice: true })
  })

  it('uses the key main.tsx took off the address at start-up', async () => {
    svc.recordOwnerReportOpen.mockResolvedValue({ counted: false, sender: true })
    window.history.replaceState(null, '', `/informe/${ID}#${KEY}`)
    stripReportFragment()
    expect(window.location.hash).toBe('')
    render(
      <MemoryRouter initialEntries={[`/informe/${ID}`]}>
        <Routes><Route path="/informe/:reportId" element={<OwnerReportPage />} /></Routes>
      </MemoryRouter>,
    )
    await settle()
    await act(async () => { await Promise.resolve() })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledWith({ reportId: ID, deviceId: 'device-0123456789abcdef', senderKey: KEY })
  })

  it('also strips a key that arrives in a tab already showing the report (only the # changes)', async () => {
    svc.recordOwnerReportOpen.mockResolvedValue({ counted: false, sender: true })
    open()
    await settle()
    await act(async () => {
      window.history.replaceState(null, '', `/informe/${ID}#${KEY}`)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(window.location.hash).toBe('')
    await act(async () => { await Promise.resolve() })
    expect(svc.recordOwnerReportOpen).toHaveBeenCalledWith({ reportId: ID, deviceId: 'device-0123456789abcdef', senderKey: KEY })
    await act(async () => { await Promise.resolve() })
    expect(document.cookie).toContain(`oqupa_informe_${ID}=1`)
    // and the waiting stranger's open is never sent after it
    svc.recordOwnerReportOpen.mockClear()
    await act(async () => { vi.advanceTimersByTime(10_000) })
    expect(svc.recordOwnerReportOpen).not.toHaveBeenCalled()
  })

  it('sets no cookie when the server does not say it is the sender', async () => {
    svc.recordOwnerReportOpen.mockResolvedValue({ counted: false })
    open(`/informe/${ID}#${KEY}`)
    await settle()
    await act(async () => { await Promise.resolve() })
    expect(document.cookie).not.toContain('oqupa_informe_')
  })
})
