// @vitest-environment jsdom
// NEG-29 — «Agregar la asistente» on oqupa.com (concept F7, J44; Web PDF pp. 321, 505): one checkbox per asesor at
// US$ 5.99, «Hoy pagas» and the next total from the server's preview (Stripe), «aprox. S/. …» beside every US$ amount.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const MEMBERS = [
  { uid: 'u1', name: 'Lucía Paredes', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u2', name: 'Diego Ramírez', photoKey: null, role: 'asesor', attends: true },
  { uid: 'u3', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true },
  { uid: 'u4', name: 'Sin lugar', photoKey: null, role: 'admin', attends: false },
]
const state = vi.hoisted(() => ({
  sw: { negocioBilling: true, asistenteBilling: true } as Record<string, boolean | 'loading'>,
  ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
  settled: true,
  plan: 'negocio' as 'gratis' | 'negocio' | 'paused',
  holders: [] as string[],
  legal: { ruc: '20601234567', legalName: 'SOL DEL NORTE INMOBILIARIA S.A.C.' } as { ruc: string | null; legalName: string | null } | null,
  rate: 3.75 as number | null,
  preview: vi.fn(),
  set: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => state.sw[n] ?? false,
  useCapabilitySwitch: (n: string) => state.sw[n] === true,
}))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: state.ctx, settled: state.settled, ready: state.settled }) }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => null }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { name: 'Carla Zapata' }, firebaseUser: { uid: 'u3' } }; return sel ? sel(s) : s } }))
vi.mock('@/lib/fxRate', async (orig) => ({
  ...(await orig<typeof import('@/lib/fxRate')>()),
  useFxRate: () => (state.rate ? { usdToPen: state.rate, rateDate: '2026-12-22' } : null),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: { plan: state.plan, seats: 5, used: 4, held: 0, free: 1 }, members: MEMBERS } })),
}))
vi.mock('@/app/features/negocioActivar/companyLegal', () => ({ readCompanyLegal: vi.fn(async () => state.legal) }))
vi.mock('../holders', () => ({ readAsistenteHolders: vi.fn(async () => state.holders) }))
vi.mock('@/app/features/plan/asistenteAllocationService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/plan/asistenteAllocationService')>()),
  previewAsistente: (...a: unknown[]) => state.preview(...a),
  setAsistente: (...a: unknown[]) => state.set(...a),
}))

import AgregarAsistentePage from '../AgregarAsistentePage'

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderAt = (url = '/negocio/asistente') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/negocio/asistente" element={<AgregarAsistentePage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const ready = () => screen.findByRole('heading', { name: '¿Quién tendrá asistente?' })
const RENEWS = Date.UTC(2027, 0, 8, 17)
// What the server's preview says, for n asesores added (US$ 5.99 each; Negocio US$ 15.97 for 3 places).
const previewFor = (n: number) => ({
  ok: true,
  data: {
    status: 'preview', unitCents: 599, charged: n, restored: 0, ending: 0,
    prorationCents: n === 3 ? 2898 : n * 900, asistenteMonthlyCents: n * 599, monthlyCents: 1597 + n * 599, renewsAt: RENEWS, endsAt: null, quantity: n,
  },
})

beforeEach(() => {
  cleanup()
  state.sw = { negocioBilling: true, asistenteBilling: true }
  state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  state.settled = true
  state.plan = 'negocio'; state.holders = []
  state.legal = { ruc: '20601234567', legalName: 'SOL DEL NORTE INMOBILIARIA S.A.C.' }
  state.rate = 3.75
  state.preview = vi.fn(async (p: { add: string[] }) => previewFor(p.add.length))
  state.set = vi.fn(async () => ({ ok: true, data: { status: 'applied', added: ['u1', 'u2', 'u3'], restored: [], ending: [], endsAt: null, quantity: 3 } }))
})

describe('Agregar la asistente — who gets here', () => {
  it('is Página no encontrada while either switch is off', async () => {
    state.sw = { negocioBilling: true, asistenteBilling: false }
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Página no encontrada' })).toBeTruthy()
    cleanup()
    state.sw = { negocioBilling: false, asistenteBilling: true }
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Página no encontrada' })).toBeTruthy()
  })
  it('shows nothing while a switch is still loading', () => {
    state.sw = { negocioBilling: true, asistenteBilling: 'loading' }
    const { container } = renderAt()
    expect(container.textContent).toBe('')
  })
  it('sends a member who is not an admin to her Resumen', async () => {
    state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
  it('sends a company without Negocio to Activar Negocio', async () => {
    state.plan = 'gratis'
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/negocio/activar'))
  })
  it('sends the admin to her Resumen when everyone with a place already has la asistente', async () => {
    state.holders = ['u1', 'u2', 'u3']
    renderAt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
})

describe('Agregar la asistente — the screen (F7)', () => {
  it('draws the flow header, the title and one ticked box per asesor with a place, each US$ 5.99 with its soles', async () => {
    const { container } = renderAt()
    await ready()
    expect(screen.getAllByText('Agregar la asistente').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Paso 2 de 2 · Revisar y pagar').length).toBeGreaterThan(0)
    for (const n of ['Lucía Paredes', 'Diego Ramírez', 'Carla Zapata']) {
      expect(screen.getByRole('checkbox', { name: n }).getAttribute('aria-checked')).toBe('true')
    }
    expect(screen.queryByRole('checkbox', { name: 'Sin lugar' })).toBeNull()
    expect(screen.getAllByText('US$ 5.99 al mes')).toHaveLength(3)
    expect((container.textContent!.match(/aprox\. S\/\. 22\.50/g) ?? []).length).toBeGreaterThanOrEqual(3)
  })

  it('«Hoy pagas» and the next total are the server preview, with soles beside each', async () => {
    const { container } = renderAt()
    await ready()
    await waitFor(() => expect(container.textContent).toContain('US$ 28.98'))
    const card = screen.getByTestId('price-card')
    expect(card.textContent).toContain('Asistente · 3 asesores')
    expect(card.textContent).toContain('US$ 17.97')
    expect(card.textContent).toContain('aprox. S/. 67.40 al mes')
    expect(card.textContent).toContain('Hoy pagas')
    expect(card.textContent).toContain('aprox. S/. 108.70')
    expect(card.textContent).toContain('Por los días hasta el 8 ene')
    expect(card.textContent).toContain('IGV incluido · El RUC va en tu recibo')
    expect(card.textContent).toContain('Desde el 8 ene, con Negocio: US$ 33.94 al mes')
    expect(card.textContent).toContain('aprox. S/. 127.30')
    expect(state.preview).toHaveBeenCalledWith(expect.objectContaining({ inmId: 'inmAaaaa11', add: ['u1', 'u2', 'u3'], remove: [] }))
  })

  it('never computes «Hoy pagas» itself: unticking one asks again and shows the new answer', async () => {
    const { container } = renderAt()
    await ready()
    await waitFor(() => expect(container.textContent).toContain('US$ 28.98'))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Carla Zapata' }))
    await waitFor(() => expect(container.textContent).toContain('US$ 18.00'))
    expect(screen.getByTestId('price-card').textContent).toContain('Asistente · 2 asesores')
    expect(state.preview).toHaveBeenLastCalledWith(expect.objectContaining({ add: ['u1', 'u2'] }))
  })

  it('with nobody ticked the button is off and nothing is asked', async () => {
    renderAt()
    await ready()
    for (const n of ['Lucía Paredes', 'Diego Ramírez', 'Carla Zapata']) fireEvent.click(screen.getByRole('checkbox', { name: n }))
    const calls = state.preview.mock.calls.length
    expect(screen.getByRole('button', { name: /continuar al pago/i }).getAttribute('aria-disabled')).toBe('true')
    await new Promise((r) => setTimeout(r, 20))
    expect(state.preview.mock.calls.length).toBe(calls)
  })

  it('leaves out an asesor who already has her', async () => {
    state.holders = ['u2']
    renderAt()
    await ready()
    expect(screen.queryByRole('checkbox', { name: 'Diego Ramírez' })).toBeNull()
    expect(screen.getAllByRole('checkbox', { name: /Lucía|Carla/ })).toHaveLength(2)
  })

  it('shows no soles when there is no rate, and keeps the US$ amounts', async () => {
    state.rate = null
    const { container } = renderAt()
    await ready()
    await waitFor(() => expect(container.textContent).toContain('US$ 28.98'))
    expect(container.textContent).not.toContain('aprox.')
  })

  it('a refused preview says so in our own words and keeps the button off', async () => {
    state.preview = vi.fn(async () => ({ ok: false, reason: 'plan_ending', message: 'raw server text' }))
    const { container } = renderAt()
    await ready()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(container.textContent).not.toContain('raw server text')
    expect(container.textContent).toContain('Tu plan Negocio termina pronto')
    expect(screen.getByRole('button', { name: /continuar al pago/i }).getAttribute('aria-disabled')).toBe('true')
  })
})

describe('Agregar la asistente — the summary (J44) and the charge', () => {
  const open = async () => {
    const out = renderAt()
    await ready()
    await waitFor(() => expect(out.container.textContent).toContain('US$ 28.98'))
    fireEvent.click(screen.getByRole('button', { name: /continuar al pago/i }))
    return screen.findByRole('dialog', { name: 'Agregar la asistente' })
  }

  it('says now, with la asistente, asesores and what is charged today, all from the preview', async () => {
    const d = await open()
    const t = d.textContent!
    expect(t).toContain('Ahora')
    expect(t).toContain('Negocio · US$ 15.97')
    expect(t).toContain('Con la asistente')
    expect(t).toContain('US$ 33.94 · aprox. S/. 127.30')
    expect(t).toContain('3, cada uno con su asistente')
    expect(t).toContain('Hoy pagas US$ 28.98 (aprox. S/. 108.70) por los días que quedan hasta el 8 ene.')
    expect(t).toContain('Cancela cuando quieras')
    expect(state.set).not.toHaveBeenCalled()
  })

  it('CANCELAR closes it and charges nothing', async () => {
    const d = await open()
    fireEvent.click(within(d).getByRole('button', { name: /cancelar/i }))
    expect(state.set).not.toHaveBeenCalled()
  })

  it('AGREGAR sends the chosen asesores once, with one request id, then goes to the Plan page', async () => {
    const d = await open()
    const add = within(d).getByRole('button', { name: 'Agregar' })
    fireEvent.click(add)
    fireEvent.click(add)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/plan'))
    expect(state.set).toHaveBeenCalledTimes(1)
    expect(state.set).toHaveBeenCalledWith(expect.objectContaining({ inmId: 'inmAaaaa11', add: ['u1', 'u2', 'u3'], remove: [], requestId: expect.any(String) }))
  })

  it('a card that fails buys nothing, says so in our words, and stays on the screen', async () => {
    state.set = vi.fn(async () => ({ ok: false, reason: 'payment_failed', message: 'Your card was declined (Stripe)' }))
    const d = await open()
    fireEvent.click(within(d).getByRole('button', { name: 'Agregar' }))
    expect(await screen.findByText(/No pudimos cobrar tu tarjeta/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('declined')
    expect(screen.queryByTestId('where')).toBeNull()
  })

  it('an unknown refusal reads as the generic line', async () => {
    state.set = vi.fn(async () => ({ ok: false, reason: 'error', message: 'whatever' }))
    const d = await open()
    fireEvent.click(within(d).getByRole('button', { name: 'Agregar' }))
    expect(await screen.findByText('No pudimos cambiar la asistente. Vuelve a intentarlo.')).toBeTruthy()
  })
})

// VAR-14 — the phone drawing (m-w-checkout-full-ios): one line per asesor «US$ 5.99 · aprox. S/. 22.50», no
// Comprobante box and no company header on the card, and the card reads Al mes, Hoy pagas, Desde …, IGV.
describe('Agregar la asistente — at phone width (VAR-14)', () => {
  it('each asesor shows one line with the dollars and the soles, as drawn', async () => {
    const { container } = renderAt()
    await ready()
    const lines = container.querySelectorAll('[data-testid="row-price-phone"]')
    expect(lines).toHaveLength(3)
    expect(lines[0]!.textContent).toBe('US$ 5.99 · aprox. S/. 22.50')
    expect(lines[0]!.className).toContain('sm:hidden')
  })

  it('the Comprobante box and the company header of the card are for a computer only', async () => {
    renderAt()
    await ready()
    expect(screen.getByTestId('comprobante-block').className).toContain('max-sm:hidden')
    expect(screen.getByTestId('price-card-head').className).toContain('max-sm:hidden')
  })

  it('on a phone the card puts «Desde …» before the IGV line and drops «Por los días»', async () => {
    renderAt()
    await ready()
    await waitFor(() => expect(screen.getByTestId('price-card').textContent).toContain('Desde el'))
    expect(screen.getByTestId('card-since').className).toContain('max-sm:order-1')
    expect(screen.getByTestId('card-igv').className).toContain('max-sm:order-2')
    expect(screen.getByTestId('card-days').className).toContain('max-sm:hidden')
  })
})

// ASI-19 (J53 w-ai-renew): after la asistente ended, RENOVAR LA ASISTENTE lands on this same review page — same price, no
// discount, everyone with a place already ticked — with only its words changed.
describe('Renovar la asistente (J53)', () => {
  it('says «Renueva la asistente», keeps every asesor ticked and shows the same prices with soles', async () => {
    renderAt('/negocio/asistente?renovar=1')
    expect(await screen.findByRole('heading', { name: 'Renueva la asistente' })).toBeTruthy()
    expect(screen.getByText('Renovar la asistente')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '¿Quién tendrá asistente?' })).toBeNull()
    expect(screen.getByText('Sol del Norte · cada asesor tiene la suya')).toBeTruthy()
    const boxes = screen.getAllByRole('checkbox').filter((b) => b.getAttribute('aria-label') && b.tagName === 'BUTTON')
    expect(boxes.length).toBe(3)
    for (const b of boxes) expect(b.getAttribute('aria-checked')).toBe('true')
    // the same price as adding it (US$ 5.99 each), with its soles line, and no discount line anywhere
    expect(screen.getAllByText('US$ 5.99 al mes').length).toBeGreaterThan(0)
    expect(screen.getAllByText('aprox. S/. 22.50').length).toBeGreaterThan(0)
    expect(screen.queryByText(/descuento/i)).toBeNull()
    const calls = (state.preview as ReturnType<typeof vi.fn>).mock.calls
    expect(calls[calls.length - 1]![0]).toMatchObject({ add: ['u1', 'u2', 'u3'], remove: [] })
  })

  it('the summary window and the success go on as for adding: the Plan page says it is done', async () => {
    renderAt('/negocio/asistente?renovar=1')
    await screen.findByRole('heading', { name: 'Renueva la asistente' })
    await waitFor(() => expect(screen.getByText('Hoy pagas')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }))
    const dialog = await screen.findByRole('dialog', { name: 'Renovar la asistente' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Agregar' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/plan'))
  })

  it('without the flag the page is the one for adding', async () => {
    renderAt()
    expect(await ready()).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Renueva la asistente' })).toBeNull()
  })
})
