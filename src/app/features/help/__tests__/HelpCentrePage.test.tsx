// @vitest-environment jsdom
// DISC-12 — Ayuda: behind its switch; search, topics, a question; Escríbenos
// sends through DISC-08s's door; the Libro card links to the Libro.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean | 'loading'>,
  email: null as string | null,
  sent: [] as Record<string, unknown>[],
  uploads: [] as File[][],
  answer: { status: 'sent' } as Record<string, unknown>,
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => state.switches[n] ?? false,
  useCapabilitySwitch: (n: string) => state.switches[n] === true,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: state.email ? { email: state.email } : null }),
}))
vi.mock('../supportService', () => ({
  newRequestId: () => 'req-abcdefgh',
  uploadPhotos: async (files: File[]) => { state.uploads.push(files); return { status: 'ok', keys: files.map((_, i) => `support-attachments/2026-12-15/${String(i).repeat(32)}.jpg`) } },
  sendSupportMessage: async (m: Record<string, unknown>) => { state.sent.push(m); return state.answer },
}))

import HelpCentrePage from '../HelpCentrePage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search}</p> }
const page = (at = '/ayuda') => render(
  <MemoryRouter initialEntries={[at]}>
    <Routes><Route path="*" element={<><HelpCentrePage /><Where /></>} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  state.switches = { helpCentre: true, supportMessages: true, libroReclamaciones: true }
  state.email = null
  state.sent = []
  state.uploads = []
  state.answer = { status: 'sent' }
})

describe('HelpCentrePage', () => {
  it('does not exist while its switch is off', () => {
    state.switches.helpCentre = false
    page()
    expect(screen.getByText('Página no encontrada')).toBeTruthy()
    expect(screen.queryByText('¿En qué te ayudamos?')).toBeNull()
  })

  it('waits for the switch before deciding', () => {
    state.switches.helpCentre = 'loading'
    page()
    expect(screen.queryByText('Página no encontrada')).toBeNull()
    expect(screen.queryByText('¿En qué te ayudamos?')).toBeNull()
  })

  it('shows search, the six topics (no payments), Escríbenos and the Libro card', () => {
    page()
    expect(screen.getByRole('heading', { name: '¿En qué te ayudamos?' })).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: 'Busca una pregunta' })).toBeTruthy()
    const topics = within(screen.getByRole('list', { name: 'Temas' })).getAllByRole('link')
    expect(topics.map((l) => l.textContent)).toEqual([
      expect.stringContaining('Buscar propiedades'), expect.stringContaining('Contactar al dueño'),
      expect.stringContaining('Publicar tu propiedad'), expect.stringContaining('Guardados'),
      expect.stringContaining('Privacidad'), expect.stringContaining('Tu cuenta'),
    ])
    expect(screen.queryByText(/Pagos/)).toBeNull()
    expect(screen.getByText('¿No la encuentras?')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Libro de Reclamaciones/ }).getAttribute('href')).toBe('/libro-de-reclamaciones')
  })

  // ALN-05 (w-x-help-topics, C35): each topic with the drawn subtitle and icon.
  it('ALN-05: the topics carry C35\'s lines and icons (Buscar is a map)', () => {
    page()
    const topics = within(screen.getByRole('list', { name: 'Temas' })).getAllByRole('link')
    expect(topics.map((l) => l.textContent)).toEqual([
      'Buscar propiedadesMapa, filtros y lista', 'Contactar al dueñoWhatsApp y reportes', 'Publicar tu propiedadPublicar y editar',
      'GuardadosGuardar propiedades', 'PrivacidadTu número y tus datos', 'Tu cuentaCrear, entrar y eliminar',
    ])
    const icon = (i: number) => topics[i]!.querySelector('svg')!.getAttribute('class') ?? ''
    expect(icon(0)).toContain('lucide-map')
    expect(icon(1)).toContain('lucide-message-circle')
    expect(icon(2)).toContain('lucide-house-plus')
    expect(icon(3)).toContain('lucide-heart')
    expect(icon(4)).toContain('lucide-shield-check')
    expect(icon(5)).toMatch(/lucide-user/)
  })

  it('hides the Libro card while the Libro is switched off', () => {
    state.switches.libroReclamaciones = false
    page()
    expect(screen.queryByRole('link', { name: /Libro de Reclamaciones/ })).toBeNull()
  })

  it('searching lists the matching questions; nothing found says so', () => {
    page()
    const box = screen.getByRole('searchbox', { name: 'Busca una pregunta' })
    fireEvent.change(box, { target: { value: 'contrasena' } })
    expect(screen.queryByRole('list', { name: 'Temas' })).toBeNull()
    expect(screen.getByRole('link', { name: /Olvidé mi contraseña/ }).getAttribute('href')).toBe('/ayuda?pregunta=cuenta-contrasena')
    fireEvent.change(box, { target: { value: 'zzzz' } })
    expect(screen.getByText('Sin resultados para «zzzz»')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la búsqueda' }))
    expect(screen.getByRole('list', { name: 'Temas' })).toBeTruthy()
  })

  it('a topic lists its questions and a question shows its answer, web lines only', () => {
    page('/ayuda?tema=contactar')
    expect(screen.getByRole('heading', { name: 'Contactar al dueño' })).toBeTruthy()
    expect(screen.queryByText('¿Cómo bloqueo a un usuario?')).toBeNull() // app only
    fireEvent.click(screen.getByRole('link', { name: '¿Cómo reporto un anuncio?' }))
    expect(screen.getByTestId('where').textContent).toBe('/ayuda?pregunta=contactar-reportar')
    expect(screen.getByRole('heading', { name: '¿Cómo reporto un anuncio?' })).toBeTruthy()
    expect(screen.getByText(/En oqupa.com, Reportar anuncio está debajo/)).toBeTruthy()
    expect(screen.queryByText(/En la app, Reportar anuncio/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Contactar al dueño' }).getAttribute('href')).toBe('/ayuda?tema=contactar')
  })

  it('Escríbenos as a guest asks for an address, then sends to the team', async () => {
    page('/ayuda?tema=publicar')
    fireEvent.click(screen.getByRole('button', { name: 'Escríbenos' }))
    const dialog = screen.getByRole('dialog', { name: 'Escríbenos' })
    // The topic being read is chosen already.
    expect(within(dialog).getByRole('button', { name: /^Publicar$/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    expect(await within(dialog).findByText('Cuéntanos en qué podemos ayudarte.')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Tu mensaje'), { target: { value: 'Mi casa tiene 140 m².' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    expect(await within(dialog).findByText('Escribe tu correo para que podamos responderte.')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Tu correo'), { target: { value: 'ana@example.com' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(state.sent.length).toBe(1))
    expect(state.sent[0]).toEqual({
      topic: 'publicar', message: 'Mi casa tiene 140 m².', email: 'ana@example.com', attachments: [], requestId: 'req-abcdefgh',
    })
    expect(await screen.findByText('Mensaje enviado')).toBeTruthy()
    expect(screen.getByText('ana@example.com')).toBeTruthy()
  })

  it('signed in, the reply goes to the account and photos are uploaded first', async () => {
    state.email = 'carmen@example.com'
    page()
    fireEvent.click(screen.getByRole('button', { name: 'Escríbenos' }))
    const dialog = screen.getByRole('dialog', { name: 'Escríbenos' })
    expect(within(dialog).queryByLabelText('Tu correo')).toBeNull()
    expect(within(dialog).getByText('carmen@example.com')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Algo no funciona' }))
    fireEvent.change(within(dialog).getByLabelText('Tu mensaje'), { target: { value: 'No carga el mapa.' } })
    const photo = new File(['x'], 'mapa.jpg', { type: 'image/jpeg' })
    const pdf = new File(['x'], 'a.pdf', { type: 'application/pdf' })
    fireEvent.change(within(dialog).getByTestId('contact-photos'), { target: { files: [photo, pdf] } })
    expect(within(dialog).getByText('mapa.jpg')).toBeTruthy()
    expect(within(dialog).getByText('Solo fotos JPG, PNG, WEBP o HEIC.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(state.sent.length).toBe(1))
    expect(state.uploads).toEqual([[photo]])
    expect(state.sent[0]).toMatchObject({ topic: 'problema', attachments: [`support-attachments/2026-12-15/${'0'.repeat(32)}.jpg`] })
    expect(state.sent[0]).not.toHaveProperty('email')
  })

  it('shows the server\'s refusal and keeps the message', async () => {
    state.email = 'carmen@example.com'
    state.answer = { status: 'refused', code: 'rate_limited', message: 'Recibimos muchos mensajes seguidos. Espera unos minutos y vuelve a intentarlo, o escríbenos a admin@oqupa.com.' }
    page()
    fireEvent.click(screen.getByRole('button', { name: 'Escríbenos' }))
    const dialog = screen.getByRole('dialog', { name: 'Escríbenos' })
    fireEvent.change(within(dialog).getByLabelText('Tu mensaje'), { target: { value: 'Hola' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }))
    expect(await within(dialog).findByText(/Recibimos muchos mensajes seguidos/)).toBeTruthy()
    expect((within(dialog).getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('Hola')
    expect(state.sent[0]).toMatchObject({ topic: 'otro' })
  })

  it('with the server door off, Escríbenos is an email to the team', () => {
    state.switches.supportMessages = false
    page()
    expect(screen.queryByRole('button', { name: 'Escríbenos' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Escríbenos' }).getAttribute('href')).toBe('mailto:admin@oqupa.com')
  })
})
