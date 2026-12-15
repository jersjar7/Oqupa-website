// @vitest-environment jsdom
// DISC-10 — the Libro de Reclamaciones page: no account, the minor's tick
// brings the parent's fields, a server refusal marks its field, and the done
// page shows the number and the answer date.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ on: true as boolean | 'loading', calls: [] as unknown[], answer: null as unknown }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: () => state.on,
  useCapabilitySwitch: () => state.on === true,
}))
vi.mock('@/app/features/libro/libroService', () => ({
  newRequestId: () => 'req-123456789',
  readProvider: async () => ({ legalName: 'Oqupa LLC', ruc: null, address: '4915 NE 57th Court, Vancouver, WA 98661, Estados Unidos', code: null }),
  fileReclamo: async (hoja: unknown, requestId: string) => { state.calls.push({ hoja, requestId }); return state.answer },
}))

import LibroPage from '../LibroPage'

const page = () => render(<MemoryRouter><LibroPage /></MemoryRouter>)
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const fillMinimum = () => {
  type('Nombre completo', 'Prueba Libro Web')
  type('Número', '12345678')
  type(/Correo electrónico/, 'prueba@example.com')
  type('Detalle', 'Pagué y no apareció destacada.')
}

beforeEach(() => {
  state.on = true
  state.calls = []
  state.answer = { status: 'filed', number: '000000018-2026', filedDate: '2026-12-14', filedAt: '2026-12-14T10:00:00-05:00', dueDate: '2027-01-07' }
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
})

describe('LibroPage', () => {
  it('shows the provider, the notices and asks for no account', async () => {
    page()
    expect(screen.getByRole('heading', { name: 'Libro de Reclamaciones' })).toBeTruthy()
    expect(screen.getByText(/RUC en trámite/)).toBeTruthy()
    // The promise adds how the answer reaches you; the law's text follows it.
    expect(screen.getByText('Te respondemos por escrito a tu correo, o por carta si nos das solo tu domicilio.')).toBeTruthy()
    expect(screen.queryByText('Te respondemos por escrito en un máximo de 15 días hábiles.')).toBeNull()
    expect(screen.getByText('Si eres menor, te pediremos los datos de tu padre, madre o apoderado.')).toBeTruthy()
    expect(screen.getByText('reclamos@oqupa.com')).toBeTruthy()
    expect(screen.getByText(/ni es requisito previo para interponer una denuncia ante el INDECOPI\./)).toBeTruthy()
    expect(screen.getByText(/plazo no mayor a quince \(15\) días hábiles, el cual es improrrogable\./)).toBeTruthy()
    expect(screen.queryByText(/Entrar|Inicia sesión/)).toBeNull()
  })

  it('the minor\'s tick brings the parent\'s fields', () => {
    page()
    expect(screen.queryByText('Tu padre, madre o apoderado', { selector: 'p' })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Soy menor de edad' }))
    expect(screen.getByText('Tu padre, madre o apoderado', { selector: 'p' })).toBeTruthy()
    expect(screen.getAllByLabelText(/Correo electrónico/).length).toBe(2)
  })

  it('"Prefiero dar mi domicilio" opens the address', () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'Prefiero dar mi domicilio' }))
    expect(screen.getByLabelText('Domicilio')).toBeTruthy()
  })

  it('sends nothing until the minimum is there', async () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: /Enviar reclamo/ }))
    expect(await screen.findByText('Escribe tu nombre completo.')).toBeTruthy()
    expect(screen.getByText('Cuéntanos qué pasó.')).toBeTruthy()
    expect(state.calls).toEqual([])
  })

  it('files the sheet and shows the number and the answer date', async () => {
    page()
    fillMinimum()
    fireEvent.click(screen.getByRole('button', { name: /Enviar reclamo/ }))
    expect(await screen.findByRole('heading', { name: 'Recibimos tu reclamo' })).toBeTruthy()
    expect(screen.getAllByText('000000018-2026').length).toBeGreaterThan(0)
    expect(screen.getByText('7 de enero de 2027')).toBeTruthy()
    expect(screen.getByText(/Te enviamos una copia a/)).toBeTruthy()
    // The address on a line of its own, so it never splits mid-word with the sentence.
    expect(screen.getByText('prueba@example.com', { selector: 'span' }).tagName).toBe('SPAN')
    expect(screen.getByText('prueba@example.com', { selector: 'span' }).className).toMatch(/block/)
    expect(screen.getByRole('link', { name: 'Ir al mapa' }).getAttribute('href')).toBe('/explorar')
    expect(screen.getByRole('button', { name: /Descargar o imprimir/ })).toBeTruthy()
    expect(state.calls).toEqual([expect.objectContaining({ requestId: 'req-123456789' })])
  })

  it('a refusal shows the server\'s message on its field, and a retry reuses the request id', async () => {
    state.answer = { status: 'refused', code: 'invalid', field: 'consumer.email', message: 'Revisa tu correo electrónico.' }
    page()
    fillMinimum()
    fireEvent.click(screen.getByRole('button', { name: /Enviar reclamo/ }))
    expect(await screen.findByText('Revisa tu correo electrónico.')).toBeTruthy()
    state.answer = { status: 'refused', code: 'internal', message: 'No pudimos registrar tu reclamo. Vuelve a intentarlo o escríbenos a reclamos@oqupa.com.' }
    fireEvent.click(screen.getByRole('button', { name: /Enviar reclamo/ }))
    expect(await screen.findByText(/No pudimos registrar tu reclamo/)).toBeTruthy()
    await waitFor(() => expect(state.calls.length).toBe(2))
    expect((state.calls as { requestId: string }[]).every((c) => c.requestId === 'req-123456789')).toBe(true)
  })

  it('switched off, it says so and shows no form', () => {
    state.on = false
    page()
    expect(screen.getByText(/no está disponible en este momento/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Enviar/ })).toBeNull()
  })
})
