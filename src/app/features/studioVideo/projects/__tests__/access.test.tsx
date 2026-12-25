// @vitest-environment jsdom
// STU-WEB-PROJ — the two switches and the account of Mis proyectos and the video page; off, the address leads to /app.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  sw: { estudioIA: true, estudioAutoVideo: true } as Record<string, boolean | 'loading'>,
  ctx: { ctx: { kind: 'person' }, settled: true } as { ctx: unknown; settled: boolean },
  uid: 'u1' as string | null,
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => h.sw[n] ?? false, useCapabilitySwitch: (n: string) => h.sw[n] === true }))
vi.mock('@/app/features/account/accountContext', async (orig) => ({ ...(await orig<typeof import('@/app/features/account/accountContext')>()), useAccountContext: () => h.ctx }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: h.uid ? { uid: h.uid } : null }) }))
vi.mock('../pages/ProyectosPage', () => ({ default: ({ accountKey, uid }: { accountKey: string; uid: string }) => <p>LISTA {uid} {accountKey}</p> }))
vi.mock('../pages/VideoPage', () => ({ default: ({ accountKey, projectId }: { accountKey: string; projectId: string }) => <p>VIDEO {projectId} {accountKey}</p> }))

import { EstudioProyectos, EstudioProyecto } from '../ProjectsRoutes'

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/app" element={<p>HOME</p>} />
      <Route path="/app/estudio/proyectos" element={<EstudioProyectos />} />
      <Route path="/app/estudio/proyectos/:projectId" element={<EstudioProyecto />} />
    </Routes>
  </MemoryRouter>,
)

describe('project pages: switches and account', () => {
  beforeEach(() => { cleanup(); h.sw = { estudioIA: true, estudioAutoVideo: true }; h.ctx = { ctx: { kind: 'person' }, settled: true }; h.uid = 'u1' })

  it('both on: her own account is her uid', async () => {
    at('/app/estudio/proyectos')
    expect(await screen.findByText('LISTA u1 u1')).toBeTruthy()
  })
  it('the video page gets the project id from the address', async () => {
    at('/app/estudio/proyectos/pj_9')
    expect(await screen.findByText('VIDEO pj_9 u1')).toBeTruthy()
  })
  it('an inmobiliaria member (admin or asesor) acts in the inmobiliaria account; the server shows an asesor only her own', async () => {
    h.ctx = { ctx: { kind: 'member', inmId: 'X9', inmName: 'Sol', role: 'asesor', logoKey: null }, settled: true }
    at('/app/estudio/proyectos')
    expect(await screen.findByText('LISTA u1 inm_X9')).toBeTruthy()
  })
  it.each([['estudioIA'], ['estudioAutoVideo']])('with %s off the address leads to /app', (name) => {
    h.sw = { estudioIA: true, estudioAutoVideo: true, [name]: false }
    at('/app/estudio/proyectos/pj_9')
    expect(screen.getByText('HOME')).toBeTruthy()
  })
  it('signed out leads to /app too', () => {
    h.uid = null
    at('/app/estudio/proyectos')
    expect(screen.getByText('HOME')).toBeTruthy()
  })
  it('shows nothing but a skeleton while a switch is still being read', () => {
    h.sw = { estudioIA: 'loading', estudioAutoVideo: true }
    at('/app/estudio/proyectos')
    expect(screen.queryByText('HOME')).toBeNull()
    expect(screen.queryByText(/LISTA/)).toBeNull()
  })
})

describe('STU-UX-NAV: titles and the loading shape', () => {
  beforeEach(() => { cleanup(); document.title = 'Página no encontrada - Oqupa'; h.sw = { estudioIA: true, estudioAutoVideo: true }; h.ctx = { ctx: { kind: 'person' }, settled: true }; h.uid = 'u1' })
  it('each page names itself in the tab, even after a 404 had set its own', async () => {
    at('/app/estudio/proyectos')
    await screen.findByText('LISTA u1 u1')
    expect(document.title).toBe('Mis proyectos · Estudio IA - Oqupa')
    cleanup()
    at('/app/estudio/proyectos/pj_9')
    await screen.findByText('VIDEO pj_9 u1')
    expect(document.title).toBe('Tu video · Estudio IA - Oqupa')
  })
  it("while the switches are read, the page's own skeleton shows (Mis proyectos: switch, chips, search, cards)", () => {
    h.sw = { estudioIA: 'loading', estudioAutoVideo: true }
    at('/app/estudio/proyectos')
    expect(screen.getByTestId('proyectos-skeleton')).toBeTruthy()
    cleanup()
    at('/app/estudio/proyectos/pj_9')
    expect(screen.getByTestId('video-skeleton')).toBeTruthy()
  })
})
