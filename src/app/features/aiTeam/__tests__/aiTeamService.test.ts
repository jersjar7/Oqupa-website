import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  call: h.call, newIdempotencyKey: () => 'key-1', FAILED: 'No pudimos completar esto. Vuelve a intentarlo.',
}))
import { changeTeamConnection, readTeamConnections, saveAiPolicy } from '../aiTeamService'

beforeEach(() => h.call.mockReset())

describe('aiTeamService', () => {
  it('reads the team in the company account, targeting the inmobiliaria', async () => {
    h.call.mockResolvedValue({ ok: true, data: { connections: [], policy: { maxMode: 'ver', groups: null }, inmobiliaria: { name: 'Sol' } } })
    const r = await readTeamConnections('inm1')
    expect(h.call).toHaveBeenCalledWith({ command: 'aiConnection.team', accountKey: 'inm_inm1', target: { kind: 'inmobiliaria', id: 'inm1' }, args: {}, idempotencyKey: 'key-1' })
    expect(r).toMatchObject({ ok: true, value: { policy: { maxMode: 'ver' }, inmName: 'Sol' } })
  })
  it.each([['teamPause'], ['teamResume'], ['teamRevoke']] as const)('%s names the connection and nothing else', async (c) => {
    h.call.mockResolvedValue({ ok: true, data: { changed: true } })
    expect(await changeTeamConnection('inm1', 'c1', c)).toEqual({ ok: true, value: { changed: true } })
    expect(h.call.mock.calls[0]![0]).toMatchObject({ command: `aiConnection.${c}`, args: { connectionId: 'c1' }, accountKey: 'inm_inm1' })
  })
  it('a bad id is never sent', async () => {
    expect((await changeTeamConnection('inm1', '../x', 'teamRevoke')).ok).toBe(false)
    expect((await readTeamConnections('a/b')).ok).toBe(false)
    expect((await saveAiPolicy('', { maxMode: 'ver', groups: [] })).ok).toBe(false)
    expect(h.call).not.toHaveBeenCalled()
  })
  it('a refusal is the server\'s own Spanish line', async () => {
    h.call.mockResolvedValue({ ok: false, code: 'not_found', reason: null, message: 'No encontramos eso.', extra: {} })
    expect(await changeTeamConnection('inm1', 'c1', 'teamPause')).toEqual({ ok: false, code: 'not_found', message: 'No encontramos eso.' })
  })
  it('saves the ceiling and the groups kept', async () => {
    h.call.mockResolvedValue({ ok: true, data: { changed: true } })
    await saveAiPolicy('inm1', { maxMode: 'ver', groups: ['publicaciones'] })
    expect(h.call.mock.calls[0]![0]).toMatchObject({ command: 'inmobiliaria.setAiPolicy', target: { kind: 'inmobiliaria', id: 'inm1' }, args: { maxMode: 'ver', groups: ['publicaciones'] } })
  })
})
