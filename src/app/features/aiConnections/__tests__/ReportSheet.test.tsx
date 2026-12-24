// @vitest-environment jsdom
// IA-22 — Reportar un problema (w-ia-report): which connection, what happened, a few words; it reaches support.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('../reportService', async (orig) => ({ ...(await orig<typeof import('../reportService')>()), sendReport: h.send, newReportId: () => 'rid' }))

import ReportProblemSheet from '../ReportProblemSheet'

const rows = [
  { connectionId: 'c1', provider: 'claude', providerName: 'Claude', status: 'active', account: 'company', inmId: 'i1', statusReason: null },
  { connectionId: null, provider: 'chatgpt', providerName: 'ChatGPT', status: 'denied', account: 'personal', inmId: null, statusReason: null },
  { connectionId: 'c2', provider: 'chatgpt', providerName: 'ChatGPT', status: 'paused', account: 'personal', inmId: null, statusReason: null },
] as never
const facts = { member: { inmId: 'i1', inmName: 'Sol del Norte', role: 'admin' as const } }
const open = () => render(<ReportProblemSheet open onClose={vi.fn()} rows={rows} facts={facts} />)

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  h.send.mockReset().mockResolvedValue({ status: 'sent' })
})
afterEach(cleanup)

describe('Reportar un problema', () => {
  it('offers the connections that exist (not a refused consent), the four reasons, and a few words', async () => {
    open()
    const sel = await screen.findByLabelText('CONEXIÓN') as HTMLSelectElement
    expect([...sel.options].map((o) => o.textContent)).toEqual(['Claude · Sol del Norte', 'ChatGPT · Cuenta personal'])
    expect(screen.getAllByRole('radio').map((r) => r.parentElement!.textContent)).toEqual([
      'Hizo algo que no pedí', 'Vi mi información donde no debía', 'No puedo pausar ni desconectar', 'Otro',
    ])
    expect(screen.getByPlaceholderText('Cuéntanos en pocas palabras')).toBeTruthy()
    expect((screen.getByRole('radio', { name: 'Hizo algo que no pedí' }) as HTMLInputElement).checked).toBe(true)
  })

  it('ENVIAR sends the chosen connection, reason and words once, then says it arrived', async () => {
    open()
    fireEvent.change(await screen.findByLabelText('CONEXIÓN'), { target: { value: 'c2' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Vi mi información donde no debía' }))
    fireEvent.change(screen.getByPlaceholderText('Cuéntanos en pocas palabras'), { target: { value: 'Vio un contacto' } })
    fireEvent.click(screen.getByRole('button', { name: 'ENVIAR' }))
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1))
    expect(h.send).toHaveBeenCalledWith({ connectionLabel: 'ChatGPT · Cuenta personal', connectionId: 'c2', reason: 'vio', text: 'Vio un contacto', requestId: 'rid' })
    expect(await screen.findByText('Lo recibimos. Te respondemos al correo.')).toBeTruthy()
  })

  it('«Otro» with no words asks for a few; nothing is sent', async () => {
    open()
    fireEvent.click(await screen.findByRole('radio', { name: 'Otro' }))
    fireEvent.click(screen.getByRole('button', { name: 'ENVIAR' }))
    expect(await screen.findByText('Cuéntanos un poco más.')).toBeTruthy()
    expect(h.send).not.toHaveBeenCalled()
  })

  it('a refusal shows the door\'s own sentence and keeps what she wrote', async () => {
    h.send.mockResolvedValue({ status: 'refused', code: 'off', message: 'Este formulario todavía no está disponible. Escríbenos a admin@oqupa.com.' })
    open()
    fireEvent.change(await screen.findByPlaceholderText('Cuéntanos en pocas palabras'), { target: { value: 'hola' } })
    fireEvent.click(screen.getByRole('button', { name: 'ENVIAR' }))
    expect(await screen.findByText(/Escríbenos a admin@oqupa.com/)).toBeTruthy()
    expect((screen.getByPlaceholderText('Cuéntanos en pocas palabras') as HTMLTextAreaElement).value).toBe('hola')
  })
})
