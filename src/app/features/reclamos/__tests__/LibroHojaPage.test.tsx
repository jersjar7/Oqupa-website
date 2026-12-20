// @vitest-environment jsdom
// PUB-05: one Hoja — answered in writing beside every Anexo I field, the team
// refund that answers a complaint, then «respondida y guardada» with its PDF.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { opened } from './fixtures'

const api = vi.hoisted(() => ({
  list: vi.fn(), open: vi.fn(), answer: vi.fn(), exportOne: vi.fn(), exportPeriod: vi.fn(), refund: vi.fn(), take: vi.fn(),
}))
const download = vi.hoisted(() => vi.fn())
vi.mock('../libroApi', async (orig) => ({ ...(await orig<typeof import('../libroApi')>()), libroApi: api, downloadPdf: download }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { email: 'admin@oqupa.com' } }; return sel ? sel(s) : s } }))

import LibroHojaPage from '../pages/LibroHojaPage'
import { LibroError } from '../libroApi'

function renderPage(number = '000000124-2026') {
  return render(
    <MemoryRouter initialEntries={[`/app/reclamos/${number}`]}>
      <Routes>
        <Route path="/app/reclamos/:number" element={<LibroHojaPage />} />
        <Route path="/app/reclamos" element={<div data-testid="bandeja" />} />
      </Routes>
    </MemoryRouter>,
  )
}

const answeredHoja = () => opened({ payments: [] }, {
  status: 'answered', daysLeft: null, version: 2,
  answer: { text: 'Persona, tienes razón.\n\nTe devolvimos S/. 29.90.', answerDate: '2026-12-18', onTime: true, channel: 'email', answeredAtMs: Date.parse('2026-12-18T16:20:00Z'), communicatedAtMs: Date.parse('2026-12-18T16:20:00Z'), backdated: false },
  refunds: [{ paymentId: 'pay_1', amount: 29.9, currency: 'PEN', refundedAtMs: Date.parse('2026-12-18T16:12:00Z'), reason: 'Destacado no se mostró', payerEmailMatchesHoja: true }],
})

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  download.mockReset()
})

describe('an open Hoja', () => {
  it('shows every Anexo I section and field, as filed', async () => {
    api.open.mockResolvedValue(opened())
    renderPage()
    expect(api.open).toHaveBeenCalledWith('000000124-2026')
    const hoja = await screen.findByRole('region', { name: /Hoja 000000124-2026/ })
    for (const t of ['Proveedor', '1. Identificación del consumidor reclamante', '2. Identificación del bien contratado',
      '3. Detalle de la reclamación y pedido del consumidor', '4. Observaciones y acciones adoptadas por el proveedor']) {
      expect(within(hoja).getByText(t)).toBeDefined()
    }
    for (const v of ['DNI 00000000', 'Calle Los Ejemplos 100, Castilla', '+51 900 000 214', 'persona.prueba@example.com', 'S/. 29.90',
      'No apareció como destacada durante dos días.', 'Que me devuelvan lo que pagué.', 'Por correo electrónico', 'En trámite',
      '8 de diciembre de 2026, 15:06 (hora de Lima)']) {
      expect(within(hoja).getByText(v)).toBeDefined()
    }
    expect(screen.getByText('Vence 31 dic · quedan 11 días hábiles')).toBeDefined()
  })

  it('sends the written answer with the version it saw, after a confirmation', async () => {
    api.open.mockResolvedValueOnce(opened())
    api.open.mockResolvedValueOnce(answeredHoja())
    api.answer.mockResolvedValue({ status: 'answered', number: '000000124-2026', answerDate: '2026-12-18', onTime: true })
    renderPage()
    const box = await screen.findByLabelText('Respuesta por escrito')
    expect(screen.getByRole('button', { name: /Enviar respuesta/i }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(box, { target: { value: 'Persona, tienes razón.' } })
    fireEvent.click(screen.getByRole('button', { name: /Enviar respuesta/i }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/no se puede cambiar/)).toBeDefined()
    fireEvent.click(within(dialog).getByRole('button', { name: /^Enviar$/i }))
    await waitFor(() => expect(api.answer).toHaveBeenCalledWith({ number: '000000124-2026', text: 'Persona, tienes razón.', version: 1 }))
    expect(await screen.findByText('Respondida el 18 dic, a tiempo')).toBeDefined()
  })

  it('a queja can be answered as a reclamo', async () => {
    api.open.mockResolvedValue(opened({}, { type: 'queja', handledAs: 'queja' }))
    api.answer.mockResolvedValue({ status: 'answered', number: '000000124-2026', answerDate: '2026-12-18', onTime: true })
    renderPage()
    expect(await screen.findByText('Responder la queja')).toBeDefined()
    fireEvent.click(screen.getByRole('checkbox', { name: /Atender como reclamo/ }))
    fireEvent.change(screen.getByLabelText('Respuesta por escrito'), { target: { value: 'R' } })
    fireEvent.click(screen.getByRole('button', { name: /Enviar respuesta/i }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Enviar$/i }))
    await waitFor(() => expect(api.answer).toHaveBeenCalledWith({ number: '000000124-2026', text: 'R', version: 1, handledAs: 'reclamo' }))
  })

  it('an answer by letter asks the day the letter went out', async () => {
    api.open.mockResolvedValue(opened({}, { replyBy: 'letter' }))
    api.answer.mockResolvedValue({ status: 'answered', number: '000000124-2026', answerDate: '2026-12-14', onTime: true })
    renderPage()
    fireEvent.change(await screen.findByLabelText('Respuesta por escrito'), { target: { value: 'R' } })
    fireEvent.change(screen.getByLabelText('Día en que se envió la carta'), { target: { value: '2026-12-14' } })
    fireEvent.click(screen.getByRole('button', { name: /Guardar respuesta/i }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Guardar$/i }))
    await waitFor(() => expect(api.answer).toHaveBeenCalledWith({
      number: '000000124-2026', text: 'R', version: 1, communicatedAtMs: Date.parse('2026-12-14T17:00:00Z'),
    }))
  })

  it('an answer by letter and e-mail is sent, dated the day the letter went out; no date, no sending', async () => {
    api.open.mockResolvedValue(opened({}, { replyBy: 'both' }))
    api.answer.mockResolvedValue({ status: 'answered', number: '000000124-2026', answerDate: '2026-12-14', onTime: true })
    renderPage()
    fireEvent.change(await screen.findByLabelText('Respuesta por escrito'), { target: { value: 'R' } })
    const day = screen.getByLabelText('Día en que se envió la carta')
    fireEvent.change(day, { target: { value: '' } })
    expect(screen.getByRole('button', { name: /Enviar respuesta/i }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(day, { target: { value: '2026-12-14' } })
    fireEvent.click(screen.getByRole('button', { name: /Enviar respuesta/i }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Enviar$/i }))
    await waitFor(() => expect(api.answer).toHaveBeenCalledWith({
      number: '000000124-2026', text: 'R', version: 1, communicatedAtMs: Date.parse('2026-12-14T17:00:00Z'),
    }))
  })

  it('a refused answer says why and keeps the text', async () => {
    api.open.mockResolvedValue(opened())
    api.answer.mockResolvedValue({ status: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esta hoja mientras la respondías. Vuelve a abrirla.' } })
    renderPage()
    fireEvent.change(await screen.findByLabelText('Respuesta por escrito'), { target: { value: 'Mi respuesta' } })
    fireEvent.click(screen.getByRole('button', { name: /Enviar respuesta/i }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Enviar$/i }))
    expect(await screen.findByText(/Alguien cambió esta hoja/)).toBeDefined()
    expect((screen.getByLabelText('Respuesta por escrito') as HTMLTextAreaElement).value).toBe('Mi respuesta')
  })
})

describe('the team refund from the Hoja', () => {
  it('refunds a boost of the payer, with a reason, after a confirmation', async () => {
    api.open.mockResolvedValue(opened())
    api.refund.mockResolvedValue({ status: 'refunded', number: '000000124-2026', paymentId: 'pay_1', amount: 29.9, currency: 'PEN' })
    renderPage()
    const pay = await screen.findByRole('group', { name: /Pagos de esta persona/ })
    expect(within(pay).getByText(/S\/\. 29\.90/)).toBeDefined()
    fireEvent.click(within(pay).getByRole('button', { name: /Reembolsar/i }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.change(within(dialog).getByLabelText('Motivo'), { target: { value: 'El destacado no se mostró dos días' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Reembolsar S\/\. 29\.90$/ }))
    await waitFor(() => expect(api.refund).toHaveBeenCalledWith({ number: '000000124-2026', paymentId: 'pay_1', reason: 'El destacado no se mostró dos días' }))
  })

  it('a refused refund shows the server’s words', async () => {
    api.open.mockResolvedValue(opened())
    api.refund.mockResolvedValue({ status: 'refused', refusal: { code: 'already_refunded', message: 'Ese pago ya fue reembolsado.' } })
    renderPage()
    fireEvent.click(within(await screen.findByRole('group', { name: /Pagos de esta persona/ })).getByRole('button', { name: /Reembolsar/i }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.change(within(dialog).getByLabelText('Motivo'), { target: { value: 'x' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Reembolsar/ }))
    expect(await screen.findByText('Ese pago ya fue reembolsado.')).toBeDefined()
  })

  it('without an account for that e-mail, a payment code can be typed', async () => {
    api.open.mockResolvedValue(opened({ payerFound: false, payments: [] }))
    renderPage()
    expect(await screen.findByText(/No hay una cuenta con el correo de la hoja/)).toBeDefined()
    expect(screen.getByLabelText('Código del pago')).toBeDefined()
  })
})

describe('respondida y guardada', () => {
  it('shows the answer, its date, the refund, the history, how long it is kept, and downloads its PDF', async () => {
    api.open.mockResolvedValue(answeredHoja())
    api.exportOne.mockResolvedValue({ status: 'ok', count: 1, numbers: ['000000124-2026'], filename: 'hoja-de-reclamacion-000000124-2026.pdf', pdfBase64: 'JVBERi0=' })
    renderPage()
    expect(await screen.findByText('Respondida el 18 dic, a tiempo')).toBeDefined()
    expect(screen.getByText('Respuesta enviada')).toBeDefined()
    expect(screen.getByText(/El texto está en la sección 4 de la hoja\./)).toBeDefined()
    expect(screen.getByText('Se guarda hasta el 8 de diciembre de 2028.')).toBeDefined()
    const history = screen.getByRole('list', { name: 'Historia' })
    expect(within(history).getByText(/Llegó/)).toBeDefined()
    expect(within(history).getByText(/Reembolso de S\/\. 29\.90/)).toBeDefined()
    expect(within(history).getByText(/Respuesta enviada por correo/)).toBeDefined()
    expect(screen.queryByLabelText('Respuesta por escrito')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Hoja con respuesta \(PDF\)/ }))
    await waitFor(() => expect(api.exportOne).toHaveBeenCalledWith('000000124-2026'))
    expect(download).toHaveBeenCalledWith('hoja-de-reclamacion-000000124-2026.pdf', 'JVBERi0=')
  })

  it('a late answer says so', async () => {
    const h = answeredHoja()
    h.hoja.answer!.onTime = false
    h.hoja.answer!.answerDate = '2027-01-04'
    api.open.mockResolvedValue(h)
    renderPage()
    expect(await screen.findByText('Respondida el 4 ene, fuera de plazo')).toBeDefined()
  })
})

describe('refused or missing', () => {
  it('no access: the server’s refusal, nothing of the Hoja', async () => {
    api.open.mockRejectedValue(new LibroError('permission-denied', 'No tienes acceso al Libro de Reclamaciones.'))
    renderPage()
    expect(await screen.findByText('No tienes acceso al Libro de Reclamaciones.')).toBeDefined()
    expect(screen.queryByText('Persona De Prueba Uno')).toBeNull()
  })
})
