// @vitest-environment jsdom
// AS-01 — the buyer simulator page (platform spec 06 §11.9): hidden unless the
// switch is on, starts a chat for a listing, sends the buyer's words with a
// one-time id, shows her answers, the hand-off and the questions for the agent,
// and only ever shows our own Spanish error lines.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const call = vi.hoisted(() => vi.fn())
const switchState = vi.hoisted(() => ({ value: true as boolean | 'loading' }))
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => switchState.value }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))

import AsistenteSimulatorPage, { COPY } from '../AsistenteSimulatorPage'
import { readSimulation, sendBuyerMessage, startSimulation, newMessageId, GENERIC_ERROR } from '../simulatorService'

const answer = (data: unknown) => call.mockResolvedValueOnce({ data })
const state = (over: object = {}) => ({
  messages: [], questions: [], responder: 'asistente', handoff: null, optedOut: false, pending: false, lastTurn: null, ...over,
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/app/asistente-simulador']}>
      <Routes>
        <Route path="/app/asistente-simulador" element={<AsistenteSimulatorPage />} />
        <Route path="/app" element={<p>inicio</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  call.mockReset()
  switchState.value = true
})

describe('simulatorService', () => {
  it('start trims the code and sends no empty name', async () => {
    answer({ convId: 'sim_abc', asesorFirstName: 'Jorge' })
    expect(await startSimulation('  L1 ', '  ')).toEqual({ ok: true, convId: 'sim_abc', asesorFirstName: 'Jorge' })
    expect(call).toHaveBeenCalledWith({ action: 'start', listingId: 'L1', buyerName: undefined })
  })

  it('errors are our own Spanish lines, never the server\'s text', async () => {
    call.mockRejectedValueOnce(Object.assign(new Error('Internal stack trace'), { code: 'functions/permission-denied' }))
    expect(await startSimulation('L1', '')).toEqual({ ok: false, message: 'El simulador es solo para el equipo.' })
    call.mockRejectedValueOnce(new Error('boom'))
    expect(await sendBuyerMessage('sim_abc', 'm-1234567', 'hola')).toEqual({ ok: false, message: GENERIC_ERROR })
  })

  it('message ids fit the server\'s pattern', () => {
    for (let i = 0; i < 20; i += 1) expect(newMessageId()).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
  })

  it('read drops photo links that are not https and malformed answers', async () => {
    answer(state({ messages: [{ id: 'a', author: 'asistente', type: 'image', photoUrls: ['javascript:alert(1)', 'https://images-staging.oqupa.com/x'], sendState: 'sent' }] }))
    const r = await readSimulation('sim_abc')
    expect(r.ok && r.state.messages[0]!.photoUrls).toEqual(['https://images-staging.oqupa.com/x'])
    answer('nonsense')
    expect(await readSimulation('sim_abc')).toEqual({ ok: false, message: GENERIC_ERROR })
  })
})

describe('AsistenteSimulatorPage', () => {
  it('switch off: back to the app home', () => {
    switchState.value = false
    renderPage()
    expect(screen.getByText('inicio')).toBeTruthy()
  })

  it('a chat: start, write as the buyer, see her answer, the hand-off and the question', async () => {
    renderPage()
    fireEvent.change(screen.getByLabelText(COPY.listing), { target: { value: 'L1' } })
    answer({ convId: 'sim_abc', asesorFirstName: 'Jorge' })
    fireEvent.click(screen.getByRole('button', { name: COPY.start }))
    await screen.findByText(COPY.chatWith('Jorge'))

    fireEvent.change(screen.getByLabelText(COPY.message), { target: { value: '¿Me hace un descuento?' } })
    answer({ status: 'stored', seq: 1 })
    answer(state({
      messages: [
        { id: 'b1', author: 'buyer', type: 'text', text: '¿Me hace un descuento?', sendState: 'received' },
        { id: 'a1', author: 'asistente', type: 'text', text: 'Hola, soy la asistente virtual de Jorge Morales.', sendState: 'sent' },
        { id: 'a2', author: 'asistente', type: 'text', text: 'Eso lo ve directamente Jorge; ya le aviso para que le escriba.', sendState: 'sent' },
      ],
      responder: 'asesor',
      handoff: { reason: 'price_negotiation' },
      questions: [{ question: '¿Tiene cochera?', auto: false }],
      lastTurn: {
        outcome: 'handoff', fallback: false, failures: [], tools: ['handoff_to_agent'], costMicros: 1200,
        usage: { in: 900, cacheRead: 18000, cacheWrite: 0, out: 120, calls: 1, judgeCalls: 1 },
      },
    }))
    fireEvent.click(screen.getByRole('button', { name: COPY.send }))

    await screen.findByText('Eso lo ve directamente Jorge; ya le aviso para que le escriba.')
    expect(screen.getByText(COPY.handoff('Jorge'))).toBeTruthy()
    expect(screen.getByText(COPY.questions('Jorge'))).toBeTruthy()
    expect(screen.getByText(/Pasó el chat · handoff_to_agent · US\$ 0,0012 · 2 llamadas · tokens: 900 nuevos, 18000 de caché, 0 a caché, 120 de salida/)).toBeTruthy()
    const send = call.mock.calls.find((c) => c[0].action === 'send')![0]
    expect(send).toMatchObject({ action: 'send', convId: 'sim_abc', text: '¿Me hace un descuento?' })
    expect(send.messageId).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
  })

  it('a refused start shows the reason and stays on the form', async () => {
    renderPage()
    fireEvent.change(screen.getByLabelText(COPY.listing), { target: { value: 'NOPE' } })
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/not-found' }))
    fireEvent.click(screen.getByRole('button', { name: COPY.start }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No encontramos esa publicación o conversación.'))
  })
})

describe('retries', () => {
  it('a failed send retried with the same words keeps its message id (stored once)', async () => {
    renderPage()
    fireEvent.change(screen.getByLabelText(COPY.listing), { target: { value: 'L1' } })
    answer({ convId: 'sim_abc', asesorFirstName: 'Jorge' })
    fireEvent.click(screen.getByRole('button', { name: COPY.start }))
    await screen.findByText(COPY.chatWith('Jorge'))
    fireEvent.change(screen.getByLabelText(COPY.message), { target: { value: 'Hola' } })
    call.mockRejectedValueOnce(new Error('network'))
    fireEvent.click(screen.getByRole('button', { name: COPY.send }))
    await screen.findByRole('alert')
    answer({ status: 'stored', seq: 1 })
    answer(state())
    fireEvent.click(screen.getByRole('button', { name: COPY.send }))
    await waitFor(() => expect(call.mock.calls.filter((c) => c[0].action === 'send')).toHaveLength(2))
    const [a, b] = call.mock.calls.filter((c) => c[0].action === 'send').map((c) => c[0].messageId)
    expect(a).toBe(b)
  })
})

// AS-02 — memory (platform spec 06 §12.7): come back as the same buyer, close
// the day, answer her question as the asesor, and see where each fact came from.
describe('memory', () => {
  const memoryState = () => state({
    messages: [{ id: 'b1', author: 'buyer', type: 'text', text: 'Buenos días, ¿qué tiene dentro de mi presupuesto?', sendState: 'received' }],
    questions: [
      { id: 'q1_0', question: '¿Acepta mascotas?', auto: false, status: 'open', answer: null },
      { id: 'q2_0', question: '¿Tiene título?', auto: false, status: 'answered', answer: 'Sí, inscrito' },
    ],
    lastTurn: {
      outcome: 'answered', fallback: false, failures: [], tools: [], costMicros: 900, usage: null,
      memory: { facts: 1, summaries: 1, verbatim: 0, recorded: 0 },
    },
    memory: {
      facts: [
        {
          id: 'f2', kind: 'budget', fact: 'Presupuesto: hasta US$ 130,000', atMs: Date.parse('2026-12-13T16:05:00-05:00'), extractedBy: 'rules', current: true, drift: null,
          source: { kind: 'buyer_message', messageId: 'b_x', text: 'mi presupuesto es de 130 mil dólares', atMs: Date.parse('2026-12-13T16:05:00-05:00') },
        },
        {
          id: 'f1', kind: 'budget', fact: 'Presupuesto: hasta US$ 70,000', atMs: 1, extractedBy: 'summary', current: false, drift: null,
          source: { kind: 'buyer_message', messageId: 'b_y', text: 'tengo 70 mil', atMs: 1 },
        },
        {
          id: 'f3', kind: 'asesor_answer', fact: 'El asesor respondió: «Sí, inscrito» (a la pregunta «¿Tiene título?»)', atMs: 2, extractedBy: 'asesor', current: true, drift: null,
          source: { kind: 'asesor_answer', questionId: 'q2_0', question: '¿Tiene título?' },
        },
        { id: 'f4', kind: 'zone', fact: 'Zona que prefiere: Castilla', atMs: 3, extractedBy: 'rules', current: false, drift: 'source_mismatch', source: { kind: 'buyer_message', messageId: 'b_z', text: null, atMs: null } },
        { id: 'f5', kind: 'nope', fact: 42, source: null },
      ],
      summaries: [{
        id: 's1', bullets: ['El comprador dio su presupuesto.'], firstAtMs: Date.parse('2026-12-13T16:05:00-05:00'), toAtMs: Date.parse('2026-12-13T16:06:00-05:00'), messageCount: 2, source: 'on_demand', costMicros: 150, drift: null,
      }],
      summarizedThroughAtMs: 5,
    },
  })

  async function openChat() {
    renderPage()
    fireEvent.change(screen.getByLabelText(COPY.listing), { target: { value: 'L1' } })
    answer({ convId: 'sim_abc', asesorFirstName: 'Jorge' })
    fireEvent.click(screen.getByRole('button', { name: COPY.start }))
    await screen.findByText(COPY.chatWith('Jorge'))
  }

  it('lists the earlier chats and comes back to one as the same buyer', async () => {
    renderPage()
    answer({ conversations: [{ convId: 'sim_old', buyerName: 'Rosa', asesorFirstName: 'Jorge', listingIds: ['L1'], lastMessageAtMs: Date.parse('2026-12-12T18:00:00-05:00') }] })
    fireEvent.click(screen.getByRole('button', { name: COPY.showEarlier }))
    answer(memoryState())
    const back = await screen.findByRole('button', { name: COPY.resume('Rosa') })
    fireEvent.click(back)
    await screen.findByText(COPY.chatWith('Jorge'))
    expect(call).toHaveBeenCalledWith({ action: 'list' })
    await waitFor(() => expect(call).toHaveBeenCalledWith({ action: 'read', convId: 'sim_old' }))
  })

  it('the debug view says where each fact came from, marks replaced and hidden ones, and lists the summaries', async () => {
    await openChat()
    answer(memoryState())
    fireEvent.click(screen.getByRole('button', { name: COPY.refresh }))
    await screen.findByText('Presupuesto: hasta US$ 130,000')
    expect(screen.getByText(/Lo dijo el comprador el 13 dic\.?,? 16:05: «mi presupuesto es de 130 mil dólares»/)).toBeTruthy()
    expect(screen.getByText(/Respuesta de Jorge a «¿Tiene título\?»/)).toBeTruthy()
    expect(screen.getByText(COPY.replaced)).toBeTruthy()
    expect(screen.getByText(COPY.hidden)).toBeTruthy()
    expect(screen.getByText(/El comprador dio su presupuesto\./)).toBeTruthy()
    expect(screen.getByText(/memoria: 1 dato, 1 resumen, 0 mensajes completos/)).toBeTruthy()
  })

  it('closes the day and says what happened', async () => {
    await openChat()
    answer({ status: 'stored' })
    answer(memoryState())
    fireEvent.click(screen.getByRole('button', { name: COPY.nextDay }))
    await screen.findByText(COPY.nextDayDone.stored)
    expect(call).toHaveBeenCalledWith({ action: 'nextDay', convId: 'sim_abc' })
  })

  it('answers an open question as the asesor', async () => {
    await openChat()
    answer(memoryState())
    fireEvent.click(screen.getByRole('button', { name: COPY.refresh }))
    await screen.findByText('¿Acepta mascotas?')
    expect(screen.getByText(COPY.answered('Sí, inscrito'))).toBeTruthy()
    fireEvent.change(screen.getByLabelText(COPY.answerLabel('Jorge', '¿Acepta mascotas?')), { target: { value: 'Sí, pequeñas' } })
    answer({ status: 'recorded' })
    answer(memoryState())
    fireEvent.click(screen.getByRole('button', { name: COPY.saveAnswer }))
    await waitFor(() => expect(call).toHaveBeenCalledWith({ action: 'answer', convId: 'sim_abc', questionId: 'q1_0', answer: 'Sí, pequeñas' }))
  })

  it('the service drops malformed memory entries', async () => {
    answer(memoryState())
    const r = await readSimulation('sim_abc')
    expect(r.ok && r.state.memory.facts.map((f) => f.id)).toEqual(['f2', 'f1', 'f3', 'f4'])
  })
})
