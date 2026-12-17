// @vitest-environment jsdom
// PUB-35 gate, one report (concept M8, w-ops-report, b-ops-outcomes): the
// listing and its reports counted (never who), the decisions the server
// offers, and — before anything is sent — what each side receives, in the
// server's own words. Only the holder decides; nobody decides about himself.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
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
import { OpsError } from '../opsApi'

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

describe('one report case', () => {
  it('a teammate without Moderar: the server is asked (and logs), nothing of the case shows', async () => {
    who.email = 'vero@test.oqupa'
    rep.get.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(rep.get).toHaveBeenCalledWith(CASE)
    expect(screen.queryByText(/Castilla/)).toBeNull()
  })

  it('shows the listing and the reports counted by reason — never who reported', async () => {
    rep.get.mockResolvedValue(reportCase())
    open()
    expect(await screen.findByRole('heading', { name: 'Precio engañoso' })).toBeDefined()
    expect(screen.getAllByText('Casa en venta en Castilla').length).toBeGreaterThan(0)
    expect(screen.getByText('3 reportes · 2 con cuenta · 1 sin cuenta')).toBeDefined()
    const reasons = screen.getByRole('list', { name: 'Motivos' })
    expect(within(reasons).getByText('Precio engañoso')).toBeDefined()
    expect(within(reasons).getByText('2')).toBeDefined()
    expect(screen.getByRole('link', { name: /Ver la publicación/ }).getAttribute('href')).toBe('https://oqupa-staging.web.app/property/L1')
  })

  it('Retirar: the publisher\'s email follows the reason picked, in the server\'s words; the reporters\' too', async () => {
    rep.get.mockResolvedValue(reportCase())
    rep.decide.mockResolvedValue({ status: 'hidden', caseId: CASE, version: 4, mailQueued: 2 })
    open()
    fireEvent.click(await screen.findByRole('radio', { name: /Retirar la publicación/ }))
    // Starts on the reason most reported.
    expect(screen.getByText(/dejamos de mostrarlo porque el precio publicado no coincide con el real\./)).toBeDefined()
    fireEvent.change(screen.getByLabelText('Motivo que verá quien la publicó'), { target: { value: 'spam' } })
    expect(screen.getByText(/dejamos de mostrarlo porque parece spam o publicidad/)).toBeDefined()
    expect(screen.getByText(/y ya no se muestra en Oqupa\./)).toBeDefined()
    expect(screen.getByText('Solo a correos verificados. Quienes reportaron sin cuenta no reciben nada.')).toBeDefined()
    expect(screen.getByText('Solo si su correo está verificado.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Retirar y avisar' }))
    expect(rep.decide).toHaveBeenCalledWith(CASE, 3, 'hidden', 'spam')
    expect(await screen.findByText('Retiraste la publicación y avisamos por correo.')).toBeDefined()
  })

  it('No hay problema: quien publicó recibe nada; quienes reportaron, the server\'s email', async () => {
    rep.get.mockResolvedValue(reportCase())
    rep.decide.mockResolvedValue({ status: 'kept', caseId: CASE, version: 4, mailQueued: 1 })
    open()
    fireEvent.click(await screen.findByRole('radio', { name: /No hay problema/ }))
    expect(screen.getByText('Quien la publicó no recibe nada: su publicación no cambia.')).toBeDefined()
    expect(screen.getByText(/así que sigue publicado\./)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar y avisar' }))
    expect(rep.decide).toHaveBeenCalledWith(CASE, 3, 'kept', undefined)
  })

  it('only the holder decides: a free case shows TOMAR and the decision is locked', async () => {
    rep.get.mockResolvedValue(reportCase({ holder: null }))
    ops.take.mockResolvedValue({ status: 'taken', caseId: CASE, version: 4 })
    open()
    const btn = await screen.findByRole('button', { name: 'Retirar y avisar' })
    expect(btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true').toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Tomar' }))
    expect(ops.take).toHaveBeenCalledWith(CASE, {})
  })

  it('nobody decides about himself: a case on your own listing (or one you reported) says so and locks the decision', async () => {
    rep.get.mockResolvedValue(reportCase({ ownCase: true }))
    open()
    expect(await screen.findByText(/es tuya o la reportaste/)).toBeDefined()
    const btn = screen.getByRole('button', { name: 'Retirar y avisar' })
    expect(btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true').toBe(true)
  })

  it('a removed listing: «Volver a mostrarla» with what the publisher receives; anyone in Moderar may do it', async () => {
    rep.get.mockResolvedValue(reportCase({
      state: 'closed', outcome: 'hidden', holder: null, decisions: ['restore'],
      listing: { ...reportCase().listing, status: 'deactivated', statusWord: 'Pausado', held: true, heldReason: 'spam' },
      messages: { kept: null, hidden: null, restore: { publisher: msg('Tu anuncio vuelve a mostrarse en Oqupa', `Revisamos de nuevo tu anuncio ${LABEL} y ya se muestra otra vez en Oqupa.`, 'Ver mi anuncio'), reporters: null, otherHold: false } },
    }))
    rep.decide.mockResolvedValue({ status: 'restored', caseId: CASE, version: 5, mailQueued: 1 })
    open()
    expect(await screen.findByText(/Retirada por/)).toBeDefined()
    expect(screen.getByText(/y ya se muestra otra vez en Oqupa\./)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a mostrar y avisar' }))
    expect(rep.decide).toHaveBeenCalledWith(CASE, 3, 'restore', undefined)
    expect(await screen.findByText('Quitaste el retiro. Avisamos a quien la publicó.')).toBeDefined()
  })

  it('a case closed with nothing left to decide shows how it ended, with no buttons', async () => {
    rep.get.mockResolvedValue(reportCase({ state: 'closed', outcome: 'kept', holder: null, decisions: [], messages: { kept: null, hidden: null, restore: null } }))
    open()
    expect(await screen.findByText(/Sigue publicada/)).toBeDefined()
    expect(screen.queryByRole('button', { name: /avisar/ })).toBeNull()
  })

  it('a stale decision reloads the case and says why', async () => {
    rep.get.mockResolvedValue(reportCase())
    rep.decide.mockResolvedValue({ status: 'stale', caseId: CASE, version: 4 })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar y avisar' }))
    expect(await screen.findByText(/cambió mientras lo mirabas/)).toBeDefined()
    expect(rep.get).toHaveBeenCalledTimes(2)
  })
})
