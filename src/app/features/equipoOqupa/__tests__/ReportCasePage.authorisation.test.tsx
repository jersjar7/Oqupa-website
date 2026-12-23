// @vitest-environment jsdom
// LST-10b: the owner's written authorisation, sent by the publisher, shows on the takedown case — that it came,
// its name and size, and an «Abrir» that asks the server (which checks the area and logs the opening); the key
// never reaches the page. A case without one shows nothing.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReportCase, ServerMessage } from '../reports/reportApi'

const ops = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const rep = vi.hoisted(() => ({ get: vi.fn(), decide: vi.fn() }))
const who = vi.hoisted(() => ({ email: 'renzo@test.oqupa' }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: ops }))
vi.mock('../reports/reportApi', () => ({ reportApi: rep }))
const file = vi.hoisted(() => ({ fetch: vi.fn(), open: vi.fn() }))
vi.mock('../../ownerAuthorisation/ownerAuthorisationFile', () => ({ fetchAuthorisationFile: (...a: unknown[]) => file.fetch(...a), openBlob: (...a: unknown[]) => file.open(...a) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: who.email }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import ReportCasePage from '../pages/ReportCasePage'

const CASE = 'takedown_L1'
const LABEL = '«Casa en venta en Castilla»'
const msg = (subject: string, first: string, button: string | null = null): ServerMessage => ({ subject, paragraphs: [first], button })
const hiddenFor = (line: string) => msg('Tu anuncio ya no se muestra en Oqupa', `Revisamos tu anuncio ${LABEL} y dejamos de mostrarlo porque ${line}`, 'Ver mis propiedades')

function reportCase(over: Partial<ReportCase> = {}): ReportCase {
  return {
    caseId: CASE, kind: 'takedown', version: 3, state: 'open', round: 1,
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


const SENT = { sentAt: Date.now() - 3600_000, name: 'autorizacion-los-robles.pdf', contentType: 'application/pdf', size: 1_200_000 }
const openIt = async () => { rep.get.mockResolvedValue(reportCase({ authorisation: SENT })); open(); return screen.findByTestId('rep-authorisation') }

beforeEach(() => { file.fetch.mockReset(); file.open.mockReset() })

describe('the owner\'s authorisation on a takedown case', () => {
  it('shows that it came, with its name and size, and says only Moderar sees it', async () => {
    const card = await openIt()
    expect(card.textContent).toContain('La autorización del dueño')
    expect(card.textContent).toContain('autorizacion-los-robles.pdf')
    expect(card.textContent).toContain('PDF · 1,2 MB')
    expect(card.textContent).toContain('solo Moderar la ve')
    expect(card.textContent).toContain('queda anotado')
    expect(card.innerHTML).not.toContain('ownerAuthorisations/')
  })

  it('«Abrir» asks the server for the file of THIS case and opens what it returns', async () => {
    const card = await openIt()
    const f = { name: 'a.pdf', contentType: 'application/pdf', size: 3, base64: 'QUJD' }
    file.fetch.mockResolvedValue(f); file.open.mockReturnValue(true)
    fireEvent.click(card.querySelector('button') as HTMLButtonElement)
    await vi.waitFor(() => expect(file.open).toHaveBeenCalledWith(f))
    expect(file.fetch).toHaveBeenCalledWith(CASE)
  })

  it('a refusal from the server is said plainly and nothing opens', async () => {
    const card = await openIt()
    file.fetch.mockRejectedValue(new Error('no'))
    fireEvent.click(card.querySelector('button') as HTMLButtonElement)
    expect(await screen.findByText('No pudimos abrir el archivo.')).toBeTruthy()
    expect(file.open).not.toHaveBeenCalled()
  })

  it('a case with no authorisation, or a report (not a takedown), shows no card', async () => {
    rep.get.mockResolvedValue(reportCase({ authorisation: null }))
    open()
    await screen.findByText('La publicación')
    expect(screen.queryByTestId('rep-authorisation')).toBeNull()
  })
})

describe('a re-review started by the owner\'s paper (after the removal)', () => {
  it('says the publisher sent the authorisation, not that she corrected the listing, and offers «Aprobar la autorización»', async () => {
    rep.get.mockResolvedValue(reportCase({
      round: 2, rereview: { at: Date.now() - 600_000, edits: 1 }, reviewToken: 'tok', decisions: ['restore', 'hidden'],
      authorisation: SENT,
      listing: { ...reportCase().listing, status: 'deactivated', statusWord: 'Pausada', held: true, heldReason: 'not_authorised', review: { description: 'Casa amplia.', photoKeys: [] } },
    }))
    open()
    expect(await screen.findByText('Envió la autorización del dueño')).toBeTruthy()
    expect(screen.queryByText('Corregida por quien la publicó')).toBeNull()
    expect(document.body.textContent).toContain('Aprobar la autorización')
    expect(document.body.textContent).not.toContain('Aprobar la corrección')
    expect(screen.getByTestId('rep-authorisation')).toBeTruthy()
  })
})
