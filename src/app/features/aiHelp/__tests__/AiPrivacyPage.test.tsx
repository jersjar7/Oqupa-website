// @vitest-environment jsdom
// IA-26 — Privacidad y ayuda for AI connections (concept w-ia-privacy).
// Ajustes with «Conexiones de IA» chosen in its menu, a way back to Conexiones
// de IA, four cards quoting the Condiciones para conectar una IA (LEG-B
// text 3), Preguntas frecuentes, the provisional-text marker and a link to the
// Política de Privacidad. Behind the aiConnections switch: off, the address is
// "Página no encontrada", as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({
  switchState: true as boolean | 'loading',
  asked: [] as string[],
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => { state.asked.push(name); return state.switchState },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel(state.auth) }))
// IA-22: the foot of the page (REPORTAR UN PROBLEMA) has its own tests in aiConnections.
vi.mock('@/app/features/aiConnections/ReportEntry', () => ({ default: () => null }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))

import AiPrivacyPage from '../AiPrivacyPage'
import { AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH, AI_PRIVACY_CARDS, AI_PRIVACY_PATH } from '../aiHelpWords'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={[AI_PRIVACY_PATH]}>
      <Routes>
        <Route path={AI_PRIVACY_PATH} element={<AiPrivacyPage />} />
        <Route path="/app/login" element={<div>ENTRAR</div>} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  state.switchState = true
  state.asked = []
  state.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
})

describe('AiPrivacyPage — switch', () => {
  it('reads the aiConnections switch', () => {
    renderPage()
    expect(AI_CONNECTIONS_SWITCH).toBe('aiConnections')
    expect(state.asked).toContain('aiConnections')
  })

  it('switch off: Página no encontrada, nothing of the page', () => {
    state.switchState = false
    renderPage()
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    expect(screen.queryByText('Privacidad y ayuda')).toBeNull()
  })

  it('switch loading: neither the page nor Página no encontrada', () => {
    state.switchState = 'loading'
    renderPage()
    expect(screen.queryByText('PÁGINA NO ENCONTRADA')).toBeNull()
    expect(screen.queryByText('Privacidad y ayuda')).toBeNull()
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeTruthy()
  })
})

describe('AiPrivacyPage — who sees it', () => {
  it('signed out: to Entrar', () => {
    state.auth = { firebaseUser: null, isInitialized: true }
    renderPage()
    expect(screen.getByText('ENTRAR')).toBeTruthy()
  })

  it('auth not known yet: waits', () => {
    state.auth = { firebaseUser: null, isInitialized: false }
    renderPage()
    expect(screen.queryByText('ENTRAR')).toBeNull()
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeTruthy()
  })
})

describe('AiPrivacyPage — what it says', () => {
  it('Ajustes, with Conexiones de IA chosen in its menu', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeTruthy()
    const menu = screen.getByRole('navigation', { name: 'Ajustes' })
    const item = within(menu).getByRole('link', { name: 'Conexiones de IA' })
    expect(item.getAttribute('href')).toBe(AI_CONNECTIONS_PATH)
    expect(item.getAttribute('aria-current')).toBe('page')
    // The account pages that exist stay in the menu.
    for (const name of ['Cuenta', 'Notificaciones', 'Pagos', 'Ayuda']) {
      expect(within(menu).getByRole('link', { name })).toBeTruthy()
    }
  })

  it('a way back to Conexiones de IA and the title Privacidad y ayuda', () => {
    renderPage()
    const back = screen.getByRole('link', { name: 'Volver a Conexiones de IA' })
    expect(back.getAttribute('href')).toBe(AI_CONNECTIONS_PATH)
    expect(screen.getByRole('heading', { level: 2, name: 'Privacidad y ayuda' })).toBeTruthy()
  })

  it('the four drawn cards, each with the legal text word for word', () => {
    renderPage()
    const titles = ['Lo que ve tu IA', 'Lo que recibe se guarda fuera de Oqupa', 'Al desconectar', 'Quién responde']
    expect(AI_PRIVACY_CARDS.map((c) => c.title)).toEqual(titles)
    for (const c of AI_PRIVACY_CARDS) {
      expect(screen.getByRole('heading', { level: 3, name: c.title })).toBeTruthy()
      expect(screen.getByText(c.text)).toBeTruthy()
    }
    // What disconnecting does not do, and what the AI keeps, in the legal words.
    expect(screen.getByText(/Desconectar no borra lo que tu IA ya recibió/)).toBeTruthy()
    expect(screen.getByText(/ni cuánto tiempo lo guarda/)).toBeTruthy()
  })

  it('no claim the legal text does not make', () => {
    renderPage()
    // The drawing's placeholder lines that the Condiciones do not say.
    expect(screen.queryByText(/contraseña, tu DNI/)).toBeNull()
    expect(screen.queryByText(/Casi siempre/)).toBeNull()
  })

  it('Preguntas frecuentes: the four drawn questions', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Preguntas frecuentes' })).toBeTruthy()
    for (const q of ['¿Puede borrar mi cuenta?', '¿Puede pagar algo?', '¿Puedo deshacer lo que hizo?', '¿Cuesta algo?']) {
      expect(screen.getByText(q)).toBeTruthy()
    }
    expect(screen.getByText('No. Tu IA no puede comprar ni pagar nada en Oqupa.')).toBeTruthy()
  })

  it('marked TEXTO LEGAL PROVISIONAL, with a link to the Política de Privacidad', () => {
    renderPage()
    expect(screen.getByText('TEXTO LEGAL PROVISIONAL')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Política de Privacidad' })
    expect(link.getAttribute('href')).toBe('/privacy')
  })
})
