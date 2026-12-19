// @vitest-environment jsdom
// RE-01: a removed listing its publisher corrected comes back to Moderar as a
// re-review. The case page says so, shows what she corrected (the description
// and the photos — Moderar cannot open a held listing), and offers «Aprobar la
// corrección» (back on the map) or «Sigue retirada»; only the holder decides.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReportCase, ServerMessage } from '../reports/reportApi'

const ops = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const rep = vi.hoisted(() => ({ get: vi.fn(), decide: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'renzo@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: ops }))
vi.mock('../reports/reportApi', () => ({ reportApi: rep }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import ReportCasePage from '../pages/ReportCasePage'

const CASE = 'report_L1'
const LABEL = '«Casa en venta en Castilla»'
const msg = (subject: string, first: string, button: string | null = null): ServerMessage => ({ subject, paragraphs: [first], button })
const hiddenFor = (line: string) => msg('Tu anuncio ya no se muestra en Oqupa', `Revisamos tu anuncio ${LABEL} y dejamos de mostrarlo porque ${line}`, 'Ver mis propiedades')

function reportCase(over: Partial<ReportCase> = {}): ReportCase {
  return {
    caseId: CASE, kind: 'report', version: 3, state: 'open', round: 1,
    openedAt: Date.now() - 3600_000, dueAt: Date.now() + 30 * 3600_000,
    holder: { email: 'renzo@test.oqupa', mine: true }, outcome: null, restored: false,
    listing: { id: 'L1', exists: true, url: 'https://oqupa-staging.web.app/property/L1', label: 'Casa en venta en Castilla', district: 'Castilla', price: 'US$ 120,000', status: 'active', statusWord: 'Activo', held: false, heldReason: null },
    reports: { total: 3, accounts: 2, guests: 1, repeats: 0, byReason: { misleading_price: 2, spam: 1 }, first: Date.now() - 7200_000, last: Date.now() - 600_000, truncated: false },
    ownCase: false,
    decisions: ['kept', 'hidden'],
    reasons: ['incorrect_info', 'inappropriate_photos', 'spam', 'not_available', 'misleading_price', 'not_authorised', 'other'],
    messages: {
      kept: { publisher: null, reporters: msg('Revisamos el anuncio que reportaste', `Gracias por avisarnos. Revisamos el anuncio ${LABEL} y no encontramos nada que vaya contra las condiciones para publicar en Oqupa, así que sigue publicado.`) },
      hidden: {
        publisherByReason: {
          misleading_price: hiddenFor('el precio publicado no coincide con el real.'),
          spam: hiddenFor('parece spam o publicidad, no una propiedad en venta o alquiler.'),
          incorrect_info: hiddenFor('la información del anuncio no corresponde a la propiedad.'),
          inappropriate_photos: hiddenFor('tiene fotos que no se pueden mostrar en Oqupa.'),
          not_available: hiddenFor('la propiedad no existe o ya no está disponible.'),
          not_authorised: hiddenFor('no tenemos la autorización del dueño para mostrar esta propiedad.'),
          other: hiddenFor('no cumple las condiciones para publicar en Oqupa.'),
        },
        reporters: msg('Revisamos el anuncio que reportaste', `Gracias por avisarnos. Revisamos el anuncio ${LABEL} y ya no se muestra en Oqupa.`),
      },
      restore: null,
    },
    history: [],
    ...over,
  }
}

function open() {
  return render(
    <MemoryRouter initialEntries={[`/app/equipo-oqupa/reportes/${CASE}`]}>
      <Routes><Route path="/app/equipo-oqupa/reportes/:caseId" element={<ReportCasePage />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const f of [...Object.values(ops), ...Object.values(rep)]) f.mockReset()
  who.email = 'renzo@test.oqupa'
})

const restoreMsg = msg('Tu publicación vuelve a mostrarse', 'Revisamos tu publicación y vuelve a mostrarse.', 'Ver mi anuncio')
const review = (over: Partial<ReportCase> = {}) => reportCase({
  round: 2,
  rereview: { at: Date.now() - 600_000, edits: 1 },
  reviewToken: 'tok-seen',
  decisions: ['restore', 'hidden'],
  reports: { total: 0, accounts: 0, guests: 0, repeats: 0, byReason: {}, first: null, last: null, truncated: false },
  listing: {
    ...reportCase().listing, status: 'deactivated', statusWord: 'Pausada', held: true, heldReason: 'misleading_price',
    review: { description: 'Casa amplia, precio corregido al real.', photoKeys: ['property-photos/x/1.webp'] },
  },
  history: [{ round: 1, outcome: 'hidden', at: Date.now() - 86400_000 }],
  messages: { ...reportCase().messages!, kept: null, restore: { publisher: restoreMsg, reporters: null, otherHold: false } },
  ...over,
})

describe('a re-review', () => {
  it('says the publisher corrected it, and shows what she corrected', async () => {
    rep.get.mockResolvedValue(review())
    open()
    expect(await screen.findByRole('heading', { name: 'Corregida por quien la publicó' })).toBeDefined()
    expect(screen.getByText(/Revísala de nuevo/)).toBeDefined()
    expect(screen.getByText('Casa amplia, precio corregido al real.')).toBeDefined()
    expect(document.querySelector('img[src*="property-photos/x/1.webp"]')).not.toBeNull()
    expect(screen.getByText(/Se retiró/)).toBeDefined()
  })

  it('approve is the first choice; it sends restore with the version seen and previews the publisher\'s email', async () => {
    rep.get.mockResolvedValue(review())
    rep.decide.mockResolvedValue({ status: 'restored', caseId: CASE, version: 5, mailQueued: 1 })
    open()
    expect(await screen.findByText('Aprobar la corrección')).toBeDefined()
    expect(screen.getByText('Tu publicación vuelve a mostrarse')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y avisar' }))
    await screen.findByText(/Aprobaste la corrección/)
    expect(rep.decide).toHaveBeenCalledWith(CASE, 3, 'restore', undefined, 'tok-seen')
  })

  it('«Sigue retirada» sends hidden with a reason', async () => {
    rep.get.mockResolvedValue(review())
    rep.decide.mockResolvedValue({ status: 'hidden', caseId: CASE, version: 5, mailQueued: 1 })
    open()
    fireEvent.click(await screen.findByText('Sigue retirada'))
    fireEvent.click(screen.getByRole('button', { name: 'Mantener retirada y avisar' }))
    await screen.findByText(/Sigue retirada\. Avisamos/)
    expect(rep.decide).toHaveBeenCalledWith(CASE, 3, 'hidden', 'misleading_price', 'tok-seen')
  })

  it('nobody approves a case he does not hold', async () => {
    rep.get.mockResolvedValue(review({ holder: null }))
    open()
    const btn = await screen.findByRole('button', { name: 'Aprobar y avisar' })
    expect((btn as HTMLButtonElement).disabled || btn.getAttribute('aria-disabled') === 'true').toBe(true)
  })

  it('an approval made stale by another edit says so', async () => {
    rep.get.mockResolvedValue(review())
    rep.decide.mockResolvedValue({ status: 'stale', caseId: CASE, version: 4 })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y avisar' }))
    expect(await screen.findByText(/El caso cambió mientras lo mirabas/)).toBeDefined()
  })

  it('a closed re-review that was approved reads so', async () => {
    rep.get.mockResolvedValue(review({ state: 'closed', outcome: 'restored', rereview: null, holder: null, decisions: [] }))
    open()
    expect(await screen.findByText(/Se corrigió y volvió a mostrarse/)).toBeDefined()
  })
})
