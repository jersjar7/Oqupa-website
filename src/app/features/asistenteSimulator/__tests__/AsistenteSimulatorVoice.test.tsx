// @vitest-environment jsdom
// AS-07 — voice notes in the buyer simulator: the buyer sends a recorded (or
// uploaded) note and sees it as a voice note with its transcript; the asesor
// records his answer and gets its text in the answer box to check and save.
// Errors are our own Spanish lines; too-big audio never leaves the page.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))

import AsistenteSimulatorPage from '../AsistenteSimulatorPage'
import { COPY as VOICE_COPY } from '../VoiceNoteButton'
import { COPY } from '../AsistenteSimulatorPage'
import { sendBuyerVoice, transcribeVoice, readSimulation, VOICE_MAX_BYTES } from '../simulatorService'

const answer = (data: unknown) => call.mockResolvedValueOnce({ data })
const state = (over: object = {}) => ({
  messages: [], questions: [], responder: 'asistente', handoff: null, optedOut: false, pending: false, lastTurn: null, ...over,
})
const SAID = 'Soy Rosa Chunga, ¿puedo ver la casa de Santa Isabel el jueves a las cuatro y media?'

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/app/asistente-simulador']}>
      <Routes>
        <Route path="/app/asistente-simulador" element={<AsistenteSimulatorPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function startChat() {
  renderPage()
  fireEvent.change(screen.getByLabelText(COPY.listing), { target: { value: 'L1' } })
  answer({ convId: 'sim_abc', asesorFirstName: 'Jorge' })
  fireEvent.click(screen.getByRole('button', { name: COPY.start }))
  await screen.findByText(COPY.chatWith('Jorge'))
}

const audioFile = (bytes = 1000) => new File([new Uint8Array(bytes).fill(65)], 'nota.ogg', { type: 'audio/ogg' })

beforeEach(() => { call.mockReset() })
afterEach(() => { vi.unstubAllGlobals() })

describe('simulatorService — voice', () => {
  it('sendVoice and transcribe send base64 audio and read the text back', async () => {
    answer({ status: 'stored', seq: 1, text: SAID, seconds: 42.8 })
    expect(await sendBuyerVoice('sim_abc', 'v-12345678', 'T2dnUw==')).toEqual({ ok: true })
    expect(call).toHaveBeenCalledWith({ action: 'sendVoice', convId: 'sim_abc', messageId: 'v-12345678', audio: 'T2dnUw==' })
    answer({ text: SAID, seconds: 12 })
    expect(await transcribeVoice('sim_abc', 'T2dnUw==', 'n-12345678')).toEqual({ ok: true, text: SAID })
    expect(call).toHaveBeenLastCalledWith({ action: 'transcribe', convId: 'sim_abc', noteId: 'n-12345678', audio: 'T2dnUw==' })
    answer({ nothing: true })
    expect((await transcribeVoice('sim_abc', 'T2dnUw==')).ok).toBe(false)
  })

  it('voice errors are our own lines', async () => {
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/resource-exhausted' }))
    expect(await sendBuyerVoice('sim_abc', 'v-12345678', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.limit })
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/invalid-argument' }))
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.unusable })
    call.mockRejectedValueOnce(Object.assign(new Error('OpenAI said …'), { code: 'functions/unavailable' }))
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.vendor })
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/failed-precondition' }))
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.off })
  })

  it('read keeps a voice note as a voice note, with its length', async () => {
    answer(state({ messages: [{ id: 'b1', author: 'buyer', type: 'voice', text: SAID, seconds: 42.8, sendState: 'received' }] }))
    const r = await readSimulation('sim_abc')
    expect(r.ok && r.state.messages[0]).toMatchObject({ type: 'voice', text: SAID, seconds: 42.8 })
  })
})

describe('the page — voice', () => {
  it('the buyer uploads a voice note: it is sent once and shows as a voice note with its words', async () => {
    await startChat()
    answer({ status: 'stored', seq: 1, text: SAID, seconds: 42.8 })
    answer(state({ pending: false, messages: [{ id: 'b1', author: 'buyer', type: 'voice', text: SAID, seconds: 42.8, sendState: 'received' }] }))
    fireEvent.change(screen.getByLabelText(VOICE_COPY.upload(COPY.buyerVoice)), { target: { files: [audioFile()] } })
    await screen.findByText(SAID)
    expect(screen.getByText(VOICE_COPY.badge(42.8))).toBeTruthy()
    const sent = call.mock.calls.find(([d]) => d.action === 'sendVoice')![0]
    expect(sent.convId).toBe('sim_abc')
    expect(sent.messageId).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(sent.audio).toBe(btoa('A'.repeat(1000)))
  })

  it('too big a file never leaves the page', async () => {
    await startChat()
    fireEvent.change(screen.getByLabelText(VOICE_COPY.upload(COPY.buyerVoice)), { target: { files: [audioFile(VOICE_MAX_BYTES + 1)] } })
    expect(await screen.findByText(VOICE_COPY.errors.tooBig)).toBeTruthy()
    expect(call.mock.calls.some(([d]) => d.action === 'sendVoice')).toBe(false)
  })

  it('records with the microphone, stops by itself at two minutes, and sends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const stopTrack = vi.fn()
    const created: { state: string }[] = []
    class FakeRecorder {
      static isTypeSupported = (t: string) => t.startsWith('audio/webm')
      state = 'inactive'
      mimeType: string
      ondataavailable?: (e: { data: Blob }) => void
      onstop?: () => void
      constructor(_s: unknown, opts: { mimeType: string }) { this.mimeType = opts.mimeType; created.push(this) }
      start() { this.state = 'recording' }
      stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob([new Uint8Array(10).fill(66)]) }); this.onstop?.() }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] })) },
    })
    await startChat()
    answer({ status: 'stored', seq: 1, text: SAID, seconds: 120 })
    answer(state({ messages: [{ id: 'b1', author: 'buyer', type: 'voice', text: SAID, seconds: 120, sendState: 'received' }] }))
    fireEvent.click(screen.getByRole('button', { name: VOICE_COPY.record(COPY.buyerVoice) }))
    await screen.findByRole('button', { name: VOICE_COPY.stop })
    expect(created[0]!.state).toBe('recording')
    await act(async () => { vi.advanceTimersByTime(120_500) })
    await screen.findByText(SAID)
    expect(stopTrack).toHaveBeenCalled()
    expect(call.mock.calls.find(([d]) => d.action === 'sendVoice')![0].audio).toBe(btoa('B'.repeat(10)))
    vi.useRealTimers()
  })

  it('the asesor answers her question by voice: the words land in the answer box, he saves them', async () => {
    await startChat()
    answer({ status: 'stored', seq: 1 })
    answer(state({ questions: [{ id: 'q1_0', question: '¿Acepta mascotas?', status: 'open' }] }))
    fireEvent.change(screen.getByLabelText(COPY.message), { target: { value: '¿Acepta mascotas?' } })
    fireEvent.click(screen.getByRole('button', { name: COPY.send }))
    await screen.findByText('¿Acepta mascotas?', { selector: 'li' })
    answer({ text: 'Sí, acepta un perro pequeño.', seconds: 4 })
    fireEvent.change(screen.getByLabelText(VOICE_COPY.upload(COPY.asesorVoice)), { target: { files: [audioFile()] } })
    const box = screen.getByLabelText(COPY.answerLabel('Jorge', '¿Acepta mascotas?')) as HTMLTextAreaElement
    await waitFor(() => expect(box.value).toBe('Sí, acepta un perro pequeño.'))
    expect(call.mock.calls.some(([d]) => d.action === 'answer')).toBe(false)
  })
})

describe('AS-08 — his voice in his chat with her', () => {
  it('"sigue tú con Rosa" by voice lands in his chat box and goes to her as his message, never as an echo', async () => {
    await startChat()
    answer({ text: 'Sigue tú con Rosa.', seconds: 2 })
    fireEvent.change(screen.getByLabelText(VOICE_COPY.upload(COPY.asesorChatVoice)), { target: { files: [audioFile()] } })
    const box = screen.getByLabelText(COPY.asesorChatInput) as HTMLInputElement
    await waitFor(() => expect(box.value).toBe('Sigue tú con Rosa.'))
    expect(call.mock.calls.find(([d]) => d.action === 'transcribe')![0]).toMatchObject({ action: 'transcribe', convId: 'sim_abc' })
    answer({ status: 'awaiting', reply: '¿Quieres que siga yo con Rosa? Le respondo desde su último mensaje. Responde SÍ para confirmar.' })
    answer(state({ asesorChat: [] }))
    fireEvent.click(screen.getByRole('button', { name: COPY.asesorChatSend }))
    await waitFor(() => expect(call.mock.calls.some(([d]) => d.action === 'asesorChat')).toBe(true))
    expect(call.mock.calls.find(([d]) => d.action === 'asesorChat')![0]).toMatchObject({ action: 'asesorChat', text: 'Sigue tú con Rosa.' })
    expect(call.mock.calls.some(([d]) => d.action === 'echo')).toBe(false)
  })
})

describe('review round 1', () => {
  it('the server\'s reason picks our line: too long, silent, chat limit, already sending', async () => {
    const reject = (code: string, reason: string) =>
      call.mockRejectedValueOnce(Object.assign(new Error('server text'), { code: `functions/${code}`, details: { reason } }))
    reject('invalid-argument', 'too_long')
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.tooLong })
    reject('invalid-argument', 'empty')
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.silent })
    reject('resource-exhausted', 'conversation_limit')
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.chatLimit })
    reject('aborted', 'duplicate')
    expect(await sendBuyerVoice('sim_abc', 'v-12345678', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.inFlight })
  })

  it('after a failed send, REINTENTAR sends the same audio with the same id (stored once)', async () => {
    await startChat()
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/unavailable' }))
    fireEvent.change(screen.getByLabelText(VOICE_COPY.upload(COPY.buyerVoice)), { target: { files: [audioFile()] } })
    await screen.findByText(VOICE_COPY.errors.vendor)
    answer({ status: 'stored', seq: 1, text: SAID, seconds: 3 })
    answer(state({ messages: [{ id: 'b1', author: 'buyer', type: 'voice', text: SAID, seconds: 3, sendState: 'received' }] }))
    fireEvent.click(screen.getByRole('button', { name: VOICE_COPY.retry }))
    await screen.findByText(SAID)
    const sends = call.mock.calls.filter(([d]) => d.action === 'sendVoice').map(([d]) => d)
    expect(sends).toHaveLength(2)
    expect(sends[1].messageId).toBe(sends[0].messageId)
    expect(sends[1].audio).toBe(sends[0].audio)
  })
})

describe('review round 2', () => {
  it('records Opus only (the server refuses MP4): a browser that can only make MP4 offers upload, not record', () => {
    class Mp4Only { static isTypeSupported = (t: string) => t === 'audio/mp4' }
    vi.stubGlobal('MediaRecorder', Mp4Only)
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } })
    return startChat().then(() => {
      expect(screen.queryByRole('button', { name: VOICE_COPY.record(COPY.buyerVoice) })).toBeNull()
      expect(screen.getByLabelText(VOICE_COPY.upload(COPY.buyerVoice))).toBeTruthy()
    })
  })
})

describe('review round 4', () => {
  it('stops at 118 s even when the clock tick never runs (a throttled background tab)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const created: { state: string }[] = []
    class FakeRecorder {
      static isTypeSupported = (t: string) => t.startsWith('audio/webm')
      state = 'inactive'
      mimeType: string
      ondataavailable?: (e: { data: Blob }) => void
      onstop?: () => void
      constructor(_s: unknown, opts: { mimeType: string }) { this.mimeType = opts.mimeType; created.push(this) }
      start() { this.state = 'recording' }
      stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob([new Uint8Array(10).fill(66)]) }); this.onstop?.() }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) },
    })
    await startChat()
    const tick = vi.spyOn(window, 'setInterval').mockImplementation(() => 0 as unknown as ReturnType<typeof setInterval>)
    answer({ status: 'stored', seq: 1, text: SAID, seconds: 118 })
    answer(state({ messages: [] }))
    fireEvent.click(screen.getByRole('button', { name: VOICE_COPY.record(COPY.buyerVoice) }))
    await screen.findByRole('button', { name: VOICE_COPY.stop })
    await act(async () => { vi.advanceTimersByTime(117_000) })
    expect(created[0]!.state).toBe('recording')
    await act(async () => { vi.advanceTimersByTime(1_500) })
    expect(created[0]!.state).toBe('inactive')
    tick.mockRestore()
    vi.useRealTimers()
  })
})

describe('with the AS-04 message counter', () => {
  it('the page keeps both: the counter controls and the voice controls', async () => {
    await startChat()
    expect(screen.getByRole('region', { name: COPY.counterTitle })).toBeTruthy()
    expect(screen.getByLabelText(VOICE_COPY.upload(COPY.buyerVoice))).toBeTruthy()
  })
})

// AS-07b: an AAC .m4a was refused and the page said "hasta 2 minutos, y que se
// escuche una voz" — neither was the reason.
describe('AS-07b — the line matches the real reason', () => {
  it('a file the server cannot read says which files work; too heavy says 2 MB; neither blames length or voice', async () => {
    const reject = (reason: string) =>
      call.mockRejectedValueOnce(Object.assign(new Error('server text'), { code: 'functions/invalid-argument', details: { reason } }))
    reject('unsupported')
    const unreadable = await transcribeVoice('sim_abc', 'AA==')
    expect(unreadable).toEqual({ ok: false, message: VOICE_COPY.errors.unreadable })
    expect(VOICE_COPY.errors.unreadable).toMatch(/M4A/)
    reject('too_large')
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.tooBig })
    expect(VOICE_COPY.errors.tooBig).toMatch(/2 MB/)
    for (const line of [VOICE_COPY.errors.unreadable, VOICE_COPY.errors.tooBig, VOICE_COPY.errors.unusable]) {
      expect(line).not.toMatch(/2 minutos|se escuche una voz/)
    }
  })

  it('an m4a while M4A is switched off says so, and what works meanwhile', async () => {
    call.mockRejectedValueOnce(Object.assign(new Error('server text'), { code: 'functions/invalid-argument', details: { reason: 'format_off' } }))
    expect(await transcribeVoice('sim_abc', 'AA==')).toEqual({ ok: false, message: VOICE_COPY.errors.m4aOff })
    expect(VOICE_COPY.errors.m4aOff).toMatch(/M4A/)
    expect(VOICE_COPY.errors.m4aOff).toMatch(/OGG o WebM/)
  })

  it('the upload offers .m4a beside Ogg and WebM', async () => {
    await startChat()
    const input = screen.getByLabelText(VOICE_COPY.upload(COPY.buyerVoice)) as HTMLInputElement
    expect(input.accept).toMatch(/\.m4a/)
    expect(input.accept).toMatch(/audio\/mp4/)
    expect(input.accept).toMatch(/\.ogg/)
  })
})
