// @vitest-environment jsdom
// LST-10b — the owner's authorisation page, state by state as drawn (Batch D2: Z41–Z42, Z47–Z49, Z55). The server
// decides who may open it; the page shows what it is told and never invents a state.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  read: vi.fn(),
  upload: vi.fn(),
  submit: vi.fn(),
}))
vi.mock('@/components/layout/Header', () => ({ default: () => <header data-testid="site-header" /> }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { firebaseUser: { uid: 'u-rosa' } }; return sel ? sel(s) : s } }))
vi.mock('../ownerAuthorisationService', async (orig) => ({
  ...(await orig<typeof import('../ownerAuthorisationService')>()),
  readPage: (...a: unknown[]) => h.read(...a),
  uploadFile: (...a: unknown[]) => h.upload(...a),
  submitFile: (...a: unknown[]) => h.submit(...a),
}))

import OwnerAuthorisationPage from '../OwnerAuthorisationPage'

const HOUSE = { removed: false, placeDe: 'de la casa en Los Ejidos', title: 'Casa en Los Ejidos', address: 'Calle Los Robles, Los Ejidos', photoKey: null }
const ready = (over: Record<string, unknown> = {}) => ({ status: 'ready', slot: 1, ...HOUSE, ...over })
const SENT_AT = Date.parse('2026-12-11T16:30:00-05:00')

const renderIt = () => render(
  <MemoryRouter initialEntries={['/autorizacion/L1']}>
    <Routes>
      <Route path="/autorizacion/:listingId" element={<OwnerAuthorisationPage />} />
      <Route path="/app/listings" element={<p>Mis propiedades</p>} />
    </Routes>
  </MemoryRouter>,
)
const text = () => document.body.textContent ?? ''
const pdf = (name = 'autorizacion-los-ejidos.pdf', size = 1_200_000) => {
  const f = new File(['%PDF-1.4'], name, { type: 'application/pdf' })
  Object.defineProperty(f, 'size', { value: size })
  return f
}
const choose = (file: File) => fireEvent.change(screen.getByTestId('aut-input'), { target: { files: [file] } })

beforeEach(() => {
  cleanup()
  h.read = vi.fn(async () => ready())
  h.upload = vi.fn(async () => undefined)
  h.submit = vi.fn(async () => ({ ok: true, sentAt: SENT_AT, name: 'autorizacion-los-ejidos.pdf' }))
})

describe('the form (Z41 and its phone width)', () => {
  it('shows the label, the title, the house, the drop box and a grey send button', async () => {
    renderIt()
    expect(await screen.findByText('Envía la autorización del dueño')).toBeTruthy()
    expect(text()).toContain('Autorización del dueño')
    expect(text()).toContain('El dueño de la casa en Los Ejidos dice que no autorizó tu publicación. Mientras lo revisamos, no se muestra en el mapa.')
    expect(text()).toContain('Casa en Los Ejidos')
    expect(text()).toContain('No se muestra')
    expect(text()).toContain('Sube una foto o un PDF')
    expect(text()).toContain('Que se lean el nombre del dueño, la casa y la fecha.')
    expect(text()).toContain('Solo la ve nuestro equipo.')
    expect(text()).toContain('Si no la tienes, retiramos la publicación.')
    expect((screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement).disabled).toBe(true)
    expect(h.read).toHaveBeenCalledWith('L1')
  })

  it('a chosen PDF shows its name and size and turns the button on (Z47)', async () => {
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(pdf())
    expect(screen.getByTestId('aut-file').textContent).toContain('autorizacion-los-ejidos.pdf')
    expect(screen.getByTestId('aut-file').textContent).toContain('PDF · 1,2 MB')
    expect((screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }))
    expect(screen.queryByTestId('aut-file')).toBeNull()
    expect((screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a file that is not a photo or a PDF gets the red line under the box and the button stays grey (Z47 red)', async () => {
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(new File(['x'], 'macro.html', { type: 'text/html' }))
    expect(screen.getByRole('alert').textContent).toContain('Ese archivo no es una foto ni un PDF. Elige una foto o un PDF.')
    expect(screen.queryByTestId('aut-file')).toBeNull()
    expect((screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a file over 7 MB is shown with «muy pesada» and the red line; nothing can be sent (Z48)', async () => {
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(new File(['x'], 'foto-autorizacion.jpg', { type: 'image/jpeg' }))
    const big = new File(['x'], 'foto-autorizacion.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 9_000_000 })
    choose(big)
    expect(screen.getByTestId('aut-file').textContent).toContain('Foto · muy pesada')
    expect(screen.getByRole('alert').textContent).toContain('Ese archivo es muy grande. Prueba con una foto más liviana o un PDF más corto.')
    expect((screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement).disabled).toBe(true)
    expect(h.upload).not.toHaveBeenCalled()
  })

  it('sending puts the file in her slot, tells the server, and shows «Recibimos tu autorización» (Z42)', async () => {
    h.read = vi.fn()
      .mockResolvedValueOnce(ready())
      .mockResolvedValueOnce({ status: 'sent', sentAt: SENT_AT, name: 'autorizacion-los-ejidos.pdf', ...HOUSE })
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(pdf())
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la autorización' }))
    await screen.findByText('Recibimos tu autorización')
    expect(h.upload).toHaveBeenCalledWith(expect.objectContaining({ listingId: 'L1', uid: 'u-rosa', slot: 1 }))
    expect(h.submit).toHaveBeenCalledWith({ listingId: 'L1', slot: 1, name: 'autorizacion-los-ejidos.pdf' })
    expect(text()).toContain('La revisamos y te avisamos por correo. Mientras tanto, tu publicación sigue sin mostrarse en el mapa.')
    expect(text()).toContain('En revisión')
    expect(text()).toContain('11 de diciembre, 16:30')
    expect(text()).toContain('autorizacion-los-ejidos.pdf')
    fireEvent.click(screen.getByRole('link', { name: 'Ir a Mis propiedades' }))
    expect(await screen.findByText('Mis propiedades')).toBeTruthy()
  })

  it('«No pudimos enviarla» keeps the file; the retry only tells the server again (Z49)', async () => {
    h.submit = vi.fn()
      .mockResolvedValueOnce({ ok: false, message: 'No pudimos enviarla. Vuelve a intentarlo.' })
      .mockResolvedValueOnce({ ok: true, sentAt: SENT_AT, name: 'autorizacion-los-ejidos.pdf' })
    h.read = vi.fn()
      .mockResolvedValueOnce(ready())
      .mockResolvedValueOnce({ status: 'sent', sentAt: SENT_AT, name: 'autorizacion-los-ejidos.pdf', ...HOUSE })
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(pdf())
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la autorización' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No pudimos enviarla. Vuelve a intentarlo.'))
    expect(screen.getByTestId('aut-file').textContent).toContain('autorizacion-los-ejidos.pdf')
    const again = screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement
    expect(again.disabled).toBe(false)
    fireEvent.click(again)
    await screen.findByText('Recibimos tu autorización')
    expect(h.upload).toHaveBeenCalledTimes(1)
    expect(h.submit).toHaveBeenCalledTimes(2)
  })

  it('an upload that fails reads the page again (a fresh slot) and says «No pudimos enviarla»', async () => {
    h.upload = vi.fn(async () => { throw new Error('offline') })
    h.read = vi.fn().mockResolvedValueOnce(ready()).mockResolvedValueOnce(ready({ slot: 2 }))
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(pdf())
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la autorización' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No pudimos enviarla. Vuelve a intentarlo.'))
    expect(h.submit).not.toHaveBeenCalled()
    expect(h.read).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la autorización' }))
    await waitFor(() => expect(h.upload).toHaveBeenLastCalledWith(expect.objectContaining({ slot: 2 })))
  })

  it('when the server judges the bytes not a PDF or a photo, she must choose another file', async () => {
    h.submit = vi.fn(async () => ({ ok: false, message: 'Ese archivo no es una foto ni un PDF. Elige una foto o un PDF.' }))
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(pdf('disfrazado.pdf'))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la autorización' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Ese archivo no es una foto ni un PDF'))
    expect((screen.getByRole('button', { name: 'Enviar la autorización' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('without a free slot nothing is uploaded and she is told it could not be sent', async () => {
    h.read = vi.fn(async () => ready({ slot: null }))
    renderIt()
    await screen.findByText('Envía la autorización del dueño')
    choose(pdf())
    fireEvent.click(screen.getByRole('button', { name: 'Enviar la autorización' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No pudimos enviarla'))
    expect(h.upload).not.toHaveBeenCalled()
  })
})

describe('the other states (Z55)', () => {
  it('after the listing was removed: «Retiramos tu publicación» with the box', async () => {
    h.read = vi.fn(async () => ready({ removed: true }))
    renderIt()
    expect(await screen.findByText('Retiramos tu publicación')).toBeTruthy()
    expect(text()).toContain('Si tienes la autorización del dueño, súbela y la revisamos.')
    expect(text()).toContain('Sube una foto o un PDF')
    expect(screen.queryByTestId('aut-house')).toBeNull()
  })

  it('«Ya recibimos una autorización» when someone of her side already sent it', async () => {
    h.read = vi.fn(async () => ({ status: 'already', ...HOUSE }))
    renderIt()
    expect(await screen.findByText('Ya recibimos una autorización')).toBeTruthy()
    expect(text()).toContain('La estamos revisando. Te avisamos por correo.')
    expect(screen.queryByTestId('aut-form')).toBeNull()
  })

  it('«No encontramos esto» for another account, a missing listing and a switch that is off — all alike', async () => {
    h.read = vi.fn(async () => ({ status: 'missing' }))
    renderIt()
    expect(await screen.findByText('No encontramos esto')).toBeTruthy()
    expect(text()).toContain('Entra con la cuenta que publicó la casa.')
    expect(screen.queryByTestId('aut-form')).toBeNull()
  })

  it('a read that fails is not «No encontramos esto»: it says it could not load and offers to retry', async () => {
    h.read = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(ready())
    renderIt()
    await screen.findByRole('button', { name: 'Reintentar' })
    expect(screen.queryByText('No encontramos esto')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Envía la autorización del dueño')).toBeTruthy()
  })
})
