// @vitest-environment jsdom
// IA-12 — Canales for the administradora (boards w-ch-home, w-ch-wa,
// w-ch-routing, w-ch-hours, w-ch-usage, w-ch-fail, w-ch-pause,
// w-ch-disconnect, b-ch-resp). Gate, website half: she sees 4 of 4 connected
// with each count; a listing «Sin asesor» says la asistente does not answer
// there; pausing the channel stops it for the team (AS-11's pause). Nothing
// here acts on another person's WhatsApp: only her own Desconectar.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const st = vi.hoisted(() => ({ on: true as boolean | 'loading', previews: false, access: { inmId: 'sol01', admin: true } as unknown, asesor: true }))
const svc = vi.hoisted(() => ({ readChannels: vi.fn(), pauseAll: vi.fn(), disconnectWhatsapp: vi.fn() }))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'asistente' ? st.on : n === 'channelPreviews' ? st.previews : false),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'carla' }, user: { isVerifiedRealtor: st.asesor } }),
}))
vi.mock('../teamAccess', () => ({ useTeamAccess: () => st.access, readTeamAccess: async () => st.access, forgetTeamAccess: () => {} }))
vi.mock('../canalesService', async (orig) => ({
  ...(await orig<typeof import('../canalesService')>()),
  readChannels: (...a: unknown[]) => svc.readChannels(...a),
}))
vi.mock('../teamService', async (orig) => ({
  ...(await orig<typeof import('../teamService')>()),
  pauseAll: (...a: unknown[]) => svc.pauseAll(...a),
}))
vi.mock('@/app/features/whatsapp/whatsappService', () => ({ disconnectWhatsapp: (...a: unknown[]) => svc.disconnectWhatsapp(...a) }))

import CanalesPage from '../CanalesPage'
import { parseChannels, type Channels } from '../canalesService'
import { tabScrollLeft } from '@/app/features/asistenteMine/components/AsistenteTabs'
import AsistenteTabs from '@/app/features/asistenteMine/components/AsistenteTabs'

const m = (uid: string, name: string, over: Record<string, unknown> = {}) => ({
  uid, name, photoKey: null, you: false, state: 'on',
  whatsapp: { state: 'connected', phone: '+51 900 *** 101', by: null }, messages: { count: 612, cap: 950 }, failures: 0, quietHours: null, ...over,
})
function channels(over: Record<string, unknown> = {}, members?: unknown[]): Channels {
  return parseChannels({
    status: 'ok', inmobiliaria: { name: 'Sol del Norte' }, month: { from: '2026-12-01', to: '2026-12-31' }, paused: false,
    members: members ?? [
      m('carla', 'Carla Zapata', { you: true, whatsapp: { state: 'connected', phone: '+51 900 *** 105', by: null }, messages: { count: 248, cap: 950 } }),
      m('diego', 'Diego Paz', { whatsapp: { state: 'connected', phone: '+51 900 *** 103', by: null }, messages: { count: 480, cap: 950 }, quietHours: { start: '23:00', end: '06:30' } }),
      m('jorge', 'Jorge Morales', { whatsapp: { state: 'connected', phone: '+51 900 *** 104', by: null }, messages: { count: 640, cap: 950 }, failures: 2, quietHours: { start: '22:00', end: '09:00' } }),
      m('lucia', 'Lucía Paz', { messages: { count: 612, cap: 950 }, quietHours: { start: '22:00', end: '07:00' } }),
      m('luis', 'Luis Sin', { state: 'no_plan', whatsapp: { state: 'not_connected', phone: null, by: null }, messages: null, failures: null }),
    ],
    failures: [
      { uid: 'jorge', at: '2026-12-15T14:14:00.000Z', kind: 'reply' },
      { uid: 'jorge', at: '2026-12-08T21:05:00.000Z', kind: 'unanswered' },
    ],
    listings: [
      { id: 'L1', propertyType: 'casa', place: 'Los Ejidos', operationType: 'sale', price: { amount: 340000, currency: 'PEN' }, photoKey: null, asesor: 'member', asesorUid: 'jorge', answers: true },
      { id: 'L2', propertyType: 'departamento', place: 'Club Grau', operationType: 'rent', price: { amount: 1800, currency: 'PEN' }, photoKey: null, asesor: 'none', asesorUid: null, answers: false },
      { id: 'L3', propertyType: 'terreno', place: 'Castilla', operationType: 'sale', price: { amount: 62000, currency: 'USD' }, photoKey: null, asesor: 'gone', asesorUid: null, answers: false },
      { id: 'L4', propertyType: 'casa', place: 'El Chipe', operationType: 'rent', price: { amount: 3200, currency: 'PEN' }, photoKey: null, asesor: 'member', asesorUid: 'luis', answers: false },
    ],
    truncated: false,
    listingsTruncated: false,
    ...over,
  })!
}
const ok = <T,>(value: T) => ({ ok: true, value })

function mount(path = '/app/asistente/canales') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/asistente/canales" element={<CanalesPage view="home" />} />
        <Route path="/app/asistente/canales/whatsapp" element={<CanalesPage view="whatsapp" />} />
        <Route path="/app/asistente/canales/chats" element={<CanalesPage view="chats" />} />
        <Route path="/app/asistente/canales/horario" element={<CanalesPage view="hours" />} />
        <Route path="/app/asistente/canales/uso" element={<CanalesPage view="usage" />} />
        <Route path="/app/asistente" element={<p>MI ASISTENTE</p>} />
        <Route path="/app/asistente/equipo" element={<p>EQUIPO</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  st.on = true
  st.previews = false
  st.access = { inmId: 'sol01', admin: true }
  st.asesor = true
  for (const f of Object.values(svc)) f.mockReset()
  svc.readChannels.mockResolvedValue(ok(channels()))
})

describe('who sees it', () => {
  it('a plain asesor: no Canales tab; the page sends him to Mi asistente and reads nothing', async () => {
    st.access = { inmId: 'sol01', admin: false }
    render(<MemoryRouter><AsistenteTabs /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: 'Canales' })).toBeNull()
    mount()
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
    expect(svc.readChannels).not.toHaveBeenCalled()
  })
  it('the admin: Canales is the last tab, after Uso', () => {
    render(<MemoryRouter><AsistenteTabs /></MemoryRouter>)
    const names = screen.getAllByRole('link').map((a) => a.textContent)
    expect(names.slice(-2)).toEqual(['Uso', 'Canales'])
  })
  it('the switch off: Mi asistente', async () => {
    st.on = false
    mount()
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
  })
  it('the server says she is no longer an admin: Mi asistente', async () => {
    svc.readChannels.mockResolvedValue({ ok: false, code: 'forbidden', message: 'x' })
    mount()
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
  })
  it('a failed read offers Reintentar, never the server\'s words', async () => {
    svc.readChannels.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tu equipo. Inténtalo de nuevo.' })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('WhatsApp Business')).toBeTruthy()
    expect(svc.readChannels).toHaveBeenCalledTimes(2)
    expect(svc.readChannels).toHaveBeenCalledWith('sol01')
  })
})

describe('Canales (w-ch-home)', () => {
  it('WhatsApp Business: Activo, 4 de 4 asesores conectados, the month\'s messages, Administrar', async () => {
    mount()
    const card = await screen.findByRole('region', { name: 'WhatsApp Business' })
    expect(within(card).getByText('Activo')).toBeTruthy()
    expect(within(card).getByText('4 de 4 asistentes conectadas')).toBeTruthy()
    expect(within(card).getByText('1,980 mensajes este mes')).toBeTruthy()
    expect(within(card).getByText('2 fallas este mes')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'Administrar' }).getAttribute('href')).toBe('/app/asistente/canales/whatsapp')
    expect(screen.getByText('Un solo responsable por chat')).toBeTruthy()
  })
  it('paused for the team: En pausa and the paused line', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({ paused: true })))
    mount()
    const card = await screen.findByRole('region', { name: 'WhatsApp Business' })
    expect(within(card).getByText('En pausa')).toBeTruthy()
    expect(within(card).getByText(/La asistente no responde por WhatsApp/)).toBeTruthy()
  })
  it('Instagram and Facebook only while the previews switch is on', async () => {
    mount()
    await screen.findByRole('region', { name: 'WhatsApp Business' })
    expect(screen.queryByText('Instagram')).toBeNull()
    st.previews = true
    mount()
    expect((await screen.findAllByText('Instagram')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Próximamente').length).toBe(2)
  })
  it('IA-17: each «Próximamente» card offers AVÍSAME CUANDO ESTÉ and «Mira cómo será» into its preview', async () => {
    st.previews = true
    mount()
    const ig = await screen.findByRole('region', { name: 'Instagram' })
    const fb = screen.getByRole('region', { name: 'Facebook' })
    for (const card of [ig, fb]) expect(within(card).getByRole('button', { name: 'Avísame cuando esté' })).toBeTruthy()
    expect(within(ig).getByRole('link', { name: /Mira cómo será/ }).getAttribute('href')).toBe('/app/asistente/canales/instagram')
    expect(within(fb).getByRole('link', { name: /Mira cómo será/ }).getAttribute('href')).toBe('/app/asistente/canales/cuentas')
  })
})

describe('WhatsApp Business (w-ch-wa)', () => {
  it('one row per asesor: his number masked, his asistente, her count against 950, his failures', async () => {
    mount('/app/asistente/canales/whatsapp')
    const row = await screen.findByRole('row', { name: /^Jorge Morales/ })
    expect(within(row).getByText('+51 900 *** 104')).toBeTruthy()
    expect(within(row).getByText('Activa')).toBeTruthy()
    expect(within(row).getByText('640 de 950')).toBeTruthy()
    expect(within(row).getByText('2')).toBeTruthy()
    const luis = screen.getByRole('row', { name: /^Luis Sin/ })
    expect(within(luis).getByText('Sin asistente')).toBeTruthy()
  })
  it('a disconnected number says who let it go only when he did; otherwise no blame (review r1 #4)', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [
      m('carla', 'Carla Zapata', { you: true }),
      m('jorge', 'Jorge Morales', { state: 'whatsapp_off', whatsapp: { state: 'disconnected', phone: '+51 900 *** 104', by: null } }),
      m('diego', 'Diego Paz', { state: 'whatsapp_off', whatsapp: { state: 'disconnected', phone: '+51 900 *** 103', by: 'asesor' } }),
    ])))
    mount('/app/asistente/canales/whatsapp')
    expect(within(await screen.findByRole('row', { name: /^Jorge Morales/ })).getByText('Hay que conectarlo de nuevo')).toBeTruthy()
    expect(screen.queryAllByText(/Meta/)).toHaveLength(0)
    expect(within(screen.getByRole('row', { name: /^Diego Paz/ })).getByText('Lo desconectó desde su cuenta')).toBeTruthy()
  })
  it('Pausar canal asks first, then pauses the whole team through AS-11\'s pause', async () => {
    svc.pauseAll.mockResolvedValue(ok('paused'))
    mount('/app/asistente/canales/whatsapp')
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar canal' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('¿Pausar WhatsApp Business?')).toBeTruthy()
    expect(within(dialog).getByText(/Los mensajes siguen llegando al WhatsApp de cada asesor/)).toBeTruthy()
    expect(svc.pauseAll).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar canal' }))
    await waitFor(() => expect(svc.pauseAll).toHaveBeenCalledWith('sol01', true))
    expect(await screen.findByText('Pausamos WhatsApp Business para el equipo.')).toBeTruthy()
  })
  it('paused: the banner and Reanudar canal, which resumes without asking', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({ paused: true })))
    svc.pauseAll.mockResolvedValue(ok('resumed'))
    mount('/app/asistente/canales/whatsapp')
    expect(await screen.findByText('WhatsApp Business está en pausa')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pausar canal' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar canal' }))
    await waitFor(() => expect(svc.pauseAll).toHaveBeenCalledWith('sol01', false))
  })
  it('a refused pause shows our words in the question and keeps it open', async () => {
    svc.pauseAll.mockResolvedValue({ ok: false, code: 'error', message: 'No se pudo guardar. Inténtalo de nuevo.' })
    mount('/app/asistente/canales/whatsapp')
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar canal' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Pausar canal' }))
    expect(await within(screen.getByRole('alertdialog')).findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
  })
  it('only her own number can be disconnected here: asked first, then her own callable; nobody else\'s row offers it', async () => {
    svc.disconnectWhatsapp.mockResolvedValue('disconnected')
    mount('/app/asistente/canales/whatsapp')
    await screen.findByRole('row', { name: /^Jorge Morales/ })
    expect(screen.getAllByRole('button', { name: /Desconectar/ })).toHaveLength(1)
    for (const name of ['Jorge Morales', 'Diego Paz', 'Lucía Paz']) {
      expect(within(screen.getByRole('row', { name: new RegExp(`^${name}`) })).queryByRole('button')).toBeNull()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar mi WhatsApp' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('¿Desconectar tu WhatsApp?')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desconectar' }))
    await waitFor(() => expect(svc.disconnectWhatsapp).toHaveBeenCalledWith())
    expect(await screen.findByText('Desconectaste tu WhatsApp Business.')).toBeTruthy()
    await waitFor(() => expect(svc.readChannels).toHaveBeenCalledTimes(2))
  })
  it('not connected herself (or not on the team\'s rows): no Desconectar at all', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [m('carla', 'Carla Zapata', { you: true, whatsapp: { state: 'not_connected', phone: null, by: null } }), m('jorge', 'Jorge Morales')])))
    mount('/app/asistente/canales/whatsapp')
    await screen.findByRole('row', { name: /^Jorge Morales/ })
    expect(screen.queryByRole('button', { name: /Desconectar/ })).toBeNull()
    expect(screen.getByText('Cada asesor conecta y desconecta su propio WhatsApp Business.')).toBeTruthy()
  })
  it('links to the three pages of the channel', async () => {
    mount('/app/asistente/canales/whatsapp')
    await screen.findByRole('row', { name: /^Jorge Morales/ })
    expect(screen.getByRole('link', { name: /A quién le llega cada chat/ }).getAttribute('href')).toBe('/app/asistente/canales/chats')
    expect(screen.getByRole('link', { name: /Horario y traspaso/ }).getAttribute('href')).toBe('/app/asistente/canales/horario')
    expect(screen.getByRole('link', { name: /Uso y fallas/ }).getAttribute('href')).toBe('/app/asistente/canales/uso')
  })
})

describe('A quién le llega cada chat (w-ch-routing)', () => {
  it('each listing\'s asesor, «Sin asesor», someone gone; whether la asistente answers', async () => {
    mount('/app/asistente/canales/chats')
    const l1 = await screen.findByRole('row', { name: /S\/\. 340,000/ })
    expect(within(l1).getByText('Casa · Los Ejidos')).toBeTruthy()
    expect(within(l1).getByText('Jorge Morales')).toBeTruthy()
    expect(within(l1).getByText('Sí')).toBeTruthy()
    const l2 = screen.getByRole('row', { name: /S\/\. 1,800 al mes/ })
    expect(within(l2).getByText('Sin asesor')).toBeTruthy()
    expect(within(l2).getByText('No')).toBeTruthy()
    expect(within(screen.getByRole('row', { name: /US\$ 62,000/ })).getByText('Ya no está en tu equipo')).toBeTruthy()
    const l4 = screen.getByRole('row', { name: /S\/\. 3,200 al mes/ })
    expect(within(l4).getByText('Luis Sin')).toBeTruthy()
    expect(within(l4).getByText('No')).toBeTruthy()
    expect(screen.getByText(/no recibe contactos nuevos y la asistente no responde/)).toBeTruthy()
  })
  it('no listings yet', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({ listings: [] })))
    mount('/app/asistente/canales/chats')
    expect(await screen.findByText('Tu inmobiliaria todavía no tiene propiedades publicadas.')).toBeTruthy()
  })
})

describe('Horario y traspaso (w-ch-hours), read-only', () => {
  it('answers at any hour; each asesor\'s quiet hours; the four hand-over cases; nothing to switch', async () => {
    mount('/app/asistente/canales/horario')
    expect(await screen.findByText('A cualquier hora, también de noche.')).toBeTruthy()
    expect(screen.getByText('No le avisamos de 23:00 a 6:30')).toBeTruthy()
    expect(screen.getByText('No le avisamos de 22:00 a 9:00')).toBeTruthy()
    expect(screen.getByText('Le avisamos a cualquier hora')).toBeTruthy()
    // Luis has no asistente: no line for him.
    expect(screen.queryByText('Luis Sin')).toBeNull()
    for (const t of ['El comprador pide hablar con una persona', 'Pregunta algo que no dice la publicación', 'Quiere negociar el precio', 'Tiene una queja']) {
      expect(screen.getByText(t)).toBeTruthy()
    }
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})

describe('Uso y fallas (w-ch-usage, w-ch-fail)', () => {
  it('the month\'s messages and failures; each asesor against 950; each failure in plain words, never a buyer', async () => {
    mount('/app/asistente/canales/uso')
    expect(await screen.findByText('1,980')).toBeTruthy()
    expect(screen.getByText('Mensajes por WhatsApp este mes')).toBeTruthy()
    const fails = screen.getByRole('region', { name: 'Fallas de este mes' })
    const rows = within(fails).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText(/No se pudo enviar a un comprador: pasaron más de 24 horas/)).toBeTruthy()
    expect(within(rows[0]!).getByText('Jorge Morales')).toBeTruthy()
    expect(within(rows[1]!).getByText(/Un comprador escribió y pasaron más de 24 horas/)).toBeTruthy()
    expect(within(rows[1]!).getByText('WhatsApp · 8 dic 16:05')).toBeTruthy()
    expect(screen.getByText('Las fallas no muestran el contenido de las conversaciones.')).toBeTruthy()
  })
  it('no failures: «Ninguna falla este mes»; unreadable ones are never shown as zero', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({ failures: [] }, [m('carla', 'Carla Zapata', { you: true }), m('jorge', 'Jorge Morales', { failures: null })])))
    mount('/app/asistente/canales/uso')
    expect(await screen.findByText('No pudimos leer las fallas de Jorge.')).toBeTruthy()
    expect(screen.queryByText('Ninguna falla este mes.')).toBeNull()
    expect(within(screen.getByRole('row', { name: /^Jorge Morales/ })).getByText('—')).toBeTruthy()
    expect(screen.getByText('Fallas este mes').previousElementSibling?.textContent).toBe('—')
    svc.readChannels.mockResolvedValue(ok(channels({ failures: [] }, [m('carla', 'Carla Zapata', { you: true })])))
    mount('/app/asistente/canales/uso')
    expect(await screen.findByText('Ninguna falla este mes.')).toBeTruthy()
  })
})

describe('IA-14: the channel\'s health (b-ch-card)', () => {
  const quiet = () => channels({}, [
    m('carla', 'Carla Zapata', { you: true }),
    m('diego', 'Diego Paz', { whatsapp: { state: 'connected', phone: '+51 900 *** 103', by: null, idleDays: 12 } }),
    m('jorge', 'Jorge Morales', { state: 'whatsapp_off', whatsapp: { state: 'disconnected', phone: '+51 900 *** 104', by: null } }),
  ])

  it('Canales: the card names who needs the WhatsApp linked again and who has gone quiet, then sends her to the asesores', async () => {
    svc.readChannels.mockResolvedValue(ok(quiet()))
    mount()
    const card = await screen.findByRole('region', { name: 'WhatsApp Business' })
    expect(within(card).getByText('ACTIVO', { exact: false })).toBeTruthy()
    expect(within(card).getByText('Jorge necesita conectar su WhatsApp de nuevo.')).toBeTruthy()
    expect(within(card).getByText('Diego lleva 12 días sin escribir desde WhatsApp Business.')).toBeTruthy()
    expect(within(card).getByRole('link', { name: /ver asesores/i }).getAttribute('href')).toBe('/app/asistente/canales/whatsapp')
  })

  it('more than one of each: counted, not named', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [
      m('a', 'Ana Uno', { whatsapp: { state: 'disconnected', phone: null, by: 'asesor' } }),
      m('b', 'Beto Dos', { whatsapp: { state: 'disconnected', phone: null, by: null } }),
      m('c', 'Ceci Tres', { whatsapp: { state: 'connected', phone: null, by: null, idleDays: 10 } }),
      m('d', 'Dani Cuatro', { whatsapp: { state: 'connected', phone: null, by: null, idleDays: 11 } }),
    ])))
    mount()
    expect(await screen.findByText('2 asesores necesitan conectar su WhatsApp de nuevo.')).toBeTruthy()
    expect(screen.getByText('2 asesores llevan 10 días o más sin escribir desde WhatsApp Business.')).toBeTruthy()
  })

  it('her own: in her words', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [
      m('carla', 'Carla Zapata', { you: true, whatsapp: { state: 'connected', phone: null, by: null, idleDays: 11 } }),
    ])))
    mount()
    expect(await screen.findByText('Llevas 11 días sin escribir desde WhatsApp Business.')).toBeTruthy()
  })

  it('all healthy: no health notice', async () => {
    mount()
    await screen.findByRole('region', { name: 'WhatsApp Business' })
    expect(screen.queryByText(/ver asesores/i)).toBeNull()
    expect(screen.queryByText(/sin escribir/)).toBeNull()
  })

  it('nobody connected, someone disconnected: the badge reads Desconectado (neutral), not «Sin conectar»', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [
      m('jorge', 'Jorge Morales', { whatsapp: { state: 'disconnected', phone: null, by: null } }),
      m('ana', 'Ana Ruiz', { state: 'not_set_up', whatsapp: { state: 'not_connected', phone: null, by: null } }),
    ])))
    mount()
    const card = await screen.findByRole('region', { name: 'WhatsApp Business' })
    expect(within(card).getByText('Desconectado')).toBeTruthy()
  })

  it('WhatsApp Business: the quiet row says the days; the steps to link it again, and Avisarle on Equipo', async () => {
    svc.readChannels.mockResolvedValue(ok(quiet()))
    mount('/app/asistente/canales/whatsapp')
    const row = (await screen.findAllByRole('row', { name: 'Diego Paz' }))[0]!
    expect(within(row).getByText('12 días sin escribir')).toBeTruthy()
    const help = screen.getByRole('region', { name: 'Para conectarlo de nuevo' })
    expect(within(help).getByText('En su celular, el asesor abre WhatsApp Business y lo actualiza si se lo pide.')).toBeTruthy()
    expect(within(help).getByText('En la app de Oqupa entra a Ajustes de su asistente › Canales y toca AUTORIZAR DE NUEVO (o CONECTAR DE NUEVO).')).toBeTruthy()
    expect(within(help).getByText('Elige su mismo número y lo confirma en WhatsApp Business.')).toBeTruthy()
    expect(within(help).getByText('También puede hacerlo desde oqupa.com/app/whatsapp.')).toBeTruthy()
    expect(within(help).queryByRole('link', { name: 'Equipo' })).toBeNull()
    const keep = screen.getByRole('region', { name: 'Para que siga conectado' })
    expect(within(keep).getByRole('link', { name: 'Equipo' }).getAttribute('href')).toBe('/app/asistente/equipo')
    // Two asesores need her: «a cada uno», said once (UI r2 #2).
    expect(screen.getAllByText(/Puedes avisar a cada uno por correo/)).toHaveLength(1)
    expect(screen.queryByText(/Puedes avisarle por correo/)).toBeNull()
    expect(within(keep).getByText(/WhatsApp lo desconecta/)).toBeTruthy()
    // Never Meta's reason, never blame.
    expect(screen.queryByText(/Meta/)).toBeNull()
  })

  it('only a quiet asesor: what keeps it linked, not the steps to link it again (UI r1 #12)', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [
      m('carla', 'Carla Zapata', { you: true }),
      m('diego', 'Diego Paz', { whatsapp: { state: 'connected', phone: '+51 900 *** 103', by: null, idleDays: 12 } }),
    ])))
    mount('/app/asistente/canales/whatsapp')
    expect(await screen.findByRole('region', { name: 'Para que siga conectado' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Para conectarlo de nuevo' })).toBeNull()
  })

  it('only a disconnected asesor: the steps, and nothing about days without use (UI r1 #11)', async () => {
    svc.readChannels.mockResolvedValue(ok(channels({}, [
      m('carla', 'Carla Zapata', { you: true }),
      m('jorge', 'Jorge Morales', { state: 'whatsapp_off', whatsapp: { state: 'disconnected', phone: '+51 900 *** 104', by: null } }),
    ])))
    mount('/app/asistente/canales/whatsapp')
    expect(await screen.findByRole('region', { name: 'Para conectarlo de nuevo' })).toBeTruthy()
    expect(screen.queryByText(/14 días/)).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Para conectarlo de nuevo' })).getByRole('link', { name: 'Equipo' })).toBeTruthy()
  })

  it('WhatsApp Business, all healthy: no steps', async () => {
    mount('/app/asistente/canales/whatsapp')
    await screen.findAllByRole('row', { name: 'Diego Paz' })
    expect(screen.queryByRole('region', { name: 'Para conectarlo de nuevo' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Para que siga conectado' })).toBeNull()
  })

  it('parse: idle days only as a whole number from 10 on; otherwise none', () => {
    const c = channels({}, [
      m('a', 'A', { whatsapp: { state: 'connected', phone: null, by: null, idleDays: 12 } }),
      m('b', 'B', { whatsapp: { state: 'connected', phone: null, by: null, idleDays: 3 } }),
      m('c', 'C', { whatsapp: { state: 'connected', phone: null, by: null, idleDays: '12' } }),
      m('d', 'D', { whatsapp: { state: 'disconnected', phone: null, by: null, idleDays: 12 } }),
    ])
    expect(c.members.map((x) => x.whatsapp.idleDays)).toEqual([12, null, null, null])
  })
})

describe('parseChannels', () => {
  it('drops what it does not know; a former member\'s uid never survives', () => {
    const c = parseChannels({
      status: 'ok', month: { from: '2026-12-01', to: '2026-12-31' }, members: [{ uid: 'a', state: 'weird', whatsapp: { state: 'x', by: 'admin' } }, { name: 'no uid' }],
      failures: [{ uid: 'a', at: 'nope', kind: 'reply' }, { uid: 'a', at: '2026-12-02T00:00:00Z', kind: 'follow_up' }],
      listings: [{ id: 'L', asesor: 'gone', asesorUid: 'ex', answers: true }],
    })!
    expect(c.members).toHaveLength(1)
    expect(c.members[0]).toMatchObject({ state: 'no_plan', whatsapp: { state: 'not_connected', by: null }, failures: null, messages: null })
    expect(c.failures).toEqual([])
    expect(c.listings[0]).toMatchObject({ asesor: 'gone', asesorUid: null, answers: false })
    expect(parseChannels({ status: 'refused' })).toBeNull()
  })
})

describe('the tab row on a narrow screen (UI fix: «Uso» clipped by 2 px at 500 px)', () => {
  it('scrolls so the open tab\'s end and a margin are inside the row, from where it is now', () => {
    // Row 0–468 on screen, already scrolled 10; the open tab ends at 470 on screen.
    expect(tabScrollLeft({ left: 0, right: 468, scrollLeft: 10 }, { left: 400, right: 470 }, 12)).toBe(24)
    // Already inside: unchanged.
    expect(tabScrollLeft({ left: 0, right: 468, scrollLeft: 0 }, { left: 100, right: 200 }, 12)).toBe(0)
    // Cut at the start: brought in from the left.
    expect(tabScrollLeft({ left: 16, right: 484, scrollLeft: 80 }, { left: 6, right: 90 }, 12)).toBe(58)
  })
})
