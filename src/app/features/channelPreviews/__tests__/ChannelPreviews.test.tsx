// @vitest-environment jsdom
// IA-17 — Instagram and Facebook "Próximamente" previews in Canales (boards
// w-ch-ig, w-ch-assets, w-ch-consent, w-ch-consent-fb). Preview only: behind
// the `channelPreviews` server switch (off), every Continuar is off, nothing
// can be connected, no Meta window opens, and nothing claims it works.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const state = vi.hoisted(() => ({ on: false as boolean | 'loading', meta: null as unknown }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => (name === 'channelPreviews' ? state.on : false),
  useCapabilitySwitch: (name: string) => name === 'channelPreviews' && state.on === true,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'carla' } }),
}))
const notify = vi.hoisted(() => vi.fn())
vi.mock('../channelInterestService', async (orig) => ({
  ...(await orig<typeof import('../channelInterestService')>()),
  notifyWhenReady: (...a: unknown[]) => notify(...a),
}))

import InstagramPreviewPage from '../pages/InstagramPreviewPage'
import AccountsPreviewPage from '../pages/AccountsPreviewPage'
import ConsentPreviewPage from '../pages/ConsentPreviewPage'
import { CHANNEL_PREVIEW_ROUTES, CHANNEL_PREVIEWS_SWITCH } from '../channelPreviewWords'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})

const Where = () => <div data-testid="where">{useLocation().pathname}</div>
const R = CHANNEL_PREVIEW_ROUTES

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={R.instagram} element={<InstagramPreviewPage />} />
        <Route path={R.accounts} element={<AccountsPreviewPage />} />
        <Route path={R.consentInstagram} element={<ConsentPreviewPage channel="instagram" />} />
        <Route path={R.consentFacebook} element={<ConsentPreviewPage channel="facebook" />} />
        <Route path="/app" element={<div>INICIO</div>} />
        <Route path="/app/asistente/canales" element={<div>CANALES</div>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const isOff = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true'
const where = () => screen.getByTestId('where').textContent
let openSpy: ReturnType<typeof vi.spyOn>
let fetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  notify.mockReset()
  state.on = true
  state.meta = null
  openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  fetchSpy = vi.fn()
  vi.stubGlobal('fetch', fetchSpy)
})
afterEach(() => {
  vi.unstubAllGlobals()
  openSpy.mockRestore()
})

describe('the switch', () => {
  it('is named channelPreviews', () => {
    expect(CHANNEL_PREVIEWS_SWITCH).toBe('channelPreviews')
  })
  it.each([
    ['instagram', R.instagram],
    ['accounts', R.accounts],
    ['consent instagram', R.consentInstagram],
    ['consent facebook', R.consentFacebook],
  ])('off: %s sends the person back to /app and shows nothing of it', (_n, path) => {
    state.on = false
    renderAt(path)
    expect(screen.getByText('INICIO')).toBeTruthy()
    expect(screen.queryByText('Próximamente')).toBeNull()
  })
  it('loading: shows neither the page nor a redirect', () => {
    state.on = 'loading'
    renderAt(R.instagram)
    expect(where()).toBe(R.instagram)
    expect(screen.queryByText('INICIO')).toBeNull()
    expect(screen.queryByText('Próximamente')).toBeNull()
  })
})

describe('Instagram · próximamente (w-ch-ig)', () => {
  it('says Próximamente and lists what will be needed', () => {
    renderAt(R.instagram)
    expect(state.meta).toMatchObject({ title: 'Canales' })
    expect(screen.getByText('Próximamente')).toBeTruthy()
    expect(screen.getByText('Responde tus mensajes directos')).toBeTruthy()
    expect(screen.getByText('Tu cuenta es profesional')).toBeTruthy()
    // "puede ser necesaria": Meta's rule for the Page is not decided, so it is never stated as fact.
    expect(screen.getByText('Una Página de Facebook puede ser necesaria')).toBeTruthy()
    expect(screen.getByText('Todavía no se puede conectar')).toBeTruthy()
  })
  it('leads to the accounts preview, and nothing else', () => {
    renderAt(R.instagram)
    fireEvent.click(screen.getByRole('link', { name: 'Así será conectarla' }))
    expect(where()).toBe(R.accounts)
  })
  it('offers Avísame cuando esté: it records her interest for Instagram, nothing more', async () => {
    notify.mockResolvedValue({ ok: true, already: false })
    renderAt(R.instagram)
    fireEvent.click(screen.getByRole('button', { name: 'Avísame cuando esté' }))
    expect(await screen.findByText('Te avisaremos cuando se pueda conectar.')).toBeTruthy()
    expect(notify).toHaveBeenCalledWith('carla', 'instagram', expect.any(String))
    expect(openSpy).not.toHaveBeenCalled()
    expect(where()).toBe(R.instagram)
  })
  it('goes back to Canales (IA-12), not to Inicio', () => {
    renderAt(R.instagram)
    fireEvent.click(screen.getByRole('link', { name: /Canales/ }))
    expect(where()).toBe('/app/asistente/canales')
  })
})

describe('Cuentas que podrás elegir (w-ch-assets)', () => {
  it('shows example accounts, marked as examples, none selectable', () => {
    renderAt(R.accounts)
    expect(state.meta).toMatchObject({ title: 'Canales' })
    expect(screen.getByText('Próximamente')).toBeTruthy()
    expect(screen.getByText('Así será. Todavía no se puede conectar.')).toBeTruthy()
    expect(screen.getAllByText(/ejemplo/i).length).toBeGreaterThan(0)
    expect(screen.getByText('Cuenta profesional')).toBeTruthy()
    expect(screen.getByText(/Cuenta personal\. Pásala a profesional/)).toBeTruthy()
    expect(screen.getByText('Página que administras')).toBeTruthy()
    expect(document.querySelectorAll('input[type=radio]').length).toBe(0)
    expect(document.querySelectorAll('[aria-checked="true"]').length).toBe(0)
  })
  it('Continuar is off, says why, and does nothing', () => {
    renderAt(R.accounts)
    const go = screen.getByRole('button', { name: 'Continuar' })
    expect(isOff(go)).toBe(true)
    expect(screen.getAllByText('Todavía no se puede conectar').length).toBeGreaterThan(0)
    fireEvent.click(go)
    expect(where()).toBe(R.accounts)
    expect(openSpy).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('opens each channel\'s permission preview', () => {
    renderAt(R.accounts)
    fireEvent.click(screen.getByRole('link', { name: 'Ver el permiso de Instagram' }))
    expect(where()).toBe(R.consentInstagram)
  })
  it('opens the Facebook permission preview', () => {
    renderAt(R.accounts)
    fireEvent.click(screen.getByRole('link', { name: 'Ver el permiso de Facebook' }))
    expect(where()).toBe(R.consentFacebook)
  })
})

describe.each([
  ['instagram', R.consentInstagram, 'Instagram', ['Responder los mensajes que te escriban', 'Publicar en tu cuenta']],
  ['facebook', R.consentFacebook, 'Facebook', ['Responder los mensajes que lleguen a tu Página', 'Publicar en tu Página']],
] as const)('Permiso del canal · %s (w-ch-consent)', (_k, path, name, lines) => {
  it('draws the consent as "Así será": no checkbox (one acceptance, at sign-up, as WhatsApp\'s), Continuar con Meta off', () => {
    renderAt(path)
    const dlg = screen.getByRole('dialog', { name: `Antes de conectar ${name}` })
    expect(within(dlg).getByText('Próximamente')).toBeTruthy()
    for (const l of lines) expect(within(dlg).getByText(l)).toBeTruthy()
    expect(within(dlg).getByText('La asistente podrá')).toBeTruthy()
    expect(within(dlg).getByText('No podrá')).toBeTruthy()
    expect(within(dlg).queryByRole('checkbox')).toBeNull()
    expect(within(dlg).queryByText(/Acepto|Aceptación expresa/)).toBeNull()
    expect(within(dlg).getByText('Así será. Todavía no se puede conectar.')).toBeTruthy()
    const meta = within(dlg).getByRole('button', { name: 'Continuar con Meta' })
    expect(isOff(meta)).toBe(true)
    // Design review r1: said once, in the strip — not again under the off button.
    expect(within(dlg).getAllByText(/Todavía no se puede conectar/).length).toBe(1)
  })
  it('offers Avísame cuando esté for this channel', async () => {
    notify.mockResolvedValue({ ok: true, already: true })
    renderAt(path)
    const dlg = screen.getByRole('dialog', { name: `Antes de conectar ${name}` })
    fireEvent.click(within(dlg).getByRole('button', { name: 'Avísame cuando esté' }))
    expect(await within(dlg).findByText('Te avisaremos cuando se pueda conectar.')).toBeTruthy()
    expect(notify).toHaveBeenCalledWith('carla', _k, expect.any(String))
  })
  it('no Meta window opens, however it is poked', () => {
    renderAt(path)
    const dlg = screen.getByRole('dialog', { name: `Antes de conectar ${name}` })
    fireEvent.click(within(dlg).getByRole('button', { name: 'Continuar con Meta' }))
    expect(openSpy).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(document.querySelector('a[href^="http"],a[target="_blank"],form[action]')).toBeNull()
  })
  it('Volver goes back to the accounts preview', () => {
    renderAt(path)
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(where()).toBe(R.accounts)
  })
  it('the window\'s X also goes back to the accounts preview', () => {
    renderAt(path)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(where()).toBe(R.accounts)
  })
})

describe('nothing claims it works', () => {
  it.each([R.instagram, R.accounts, R.consentInstagram, R.consentFacebook])('%s', (path) => {
    renderAt(path)
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/\bActivo\b|\bconectad[oa]\b|ya puedes|ya está disponible|te avisamos/i)
    expect(text).toMatch(/Todavía no se puede conectar/)
  })
})
