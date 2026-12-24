// IA-22 — the commands the website sends: the right command, account and target, and every answer read carefully.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn(), send: vi.fn() }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  call: h.call, newIdempotencyKey: () => 'key-1', FAILED: 'No pudimos completar esto. Vuelve a intentarlo.',
}))
vi.mock('@/app/features/help/supportService', () => ({ sendSupportMessage: h.send, newRequestId: () => 'req-1' }))

import { changeConnection, listConnections, readGrant, updateGrant } from '../aiConnectionsService'
import { reportMessage, sendReport } from '../reportService'

beforeEach(() => { h.call.mockReset(); h.send.mockReset() })

describe('commands', () => {
  it('the list is asked of herself in her own account', async () => {
    h.call.mockResolvedValue({ ok: true, data: { connections: [{ connectionId: 'c1', provider: 'claude', status: 'active', account: 'personal' }] } })
    const r = await listConnections('me')
    expect(h.call).toHaveBeenCalledWith({ command: 'aiConnection.list', accountKey: 'me', target: { kind: 'user', id: 'me' }, args: {}, idempotencyKey: 'key-1' })
    expect(r.ok && r.value).toHaveLength(1)
  })

  it('a refusal comes back as its Spanish message', async () => {
    h.call.mockResolvedValue({ ok: false, thrown: false, code: 'wrong_account', reason: null, message: 'Esto es solo de tu cuenta personal.', extra: {} })
    expect(await listConnections('me')).toEqual({ ok: false, code: 'wrong_account', message: 'Esto es solo de tu cuenta personal.' })
  })

  it('an id that is not an id is never sent', async () => {
    expect((await readGrant('me', '../x')).ok).toBe(false)
    expect((await changeConnection('me', 'a b', 'pause')).ok).toBe(false)
    expect(h.call).not.toHaveBeenCalled()
  })

  it('pause, resume and disconnect are the three commands on the connection', async () => {
    h.call.mockResolvedValue({ ok: true, data: { status: 'applied', changed: true } })
    for (const c of ['pause', 'resume', 'revoke'] as const) await changeConnection('me', 'c1', c)
    expect(h.call.mock.calls.map((x) => [x[0].command, x[0].target, x[0].accountKey])).toEqual([
      ['aiConnection.pause', { kind: 'aiConnection', id: 'c1' }, 'me'],
      ['aiConnection.resume', { kind: 'aiConnection', id: 'c1' }, 'me'],
      ['aiConnection.revoke', { kind: 'aiConnection', id: 'c1' }, 'me'],
    ])
  })

  it('the grant is read and the new one is sent with the version she saw', async () => {
    h.call.mockResolvedValueOnce({ ok: true, data: { grant: { groups: { explorar: 'ver' }, resources: { scope: 'all' } }, grantVersion: 3 } })
    const g = await readGrant('me', 'c1')
    expect(g.ok && g.value.grantVersion).toBe(3)
    h.call.mockResolvedValueOnce({ ok: true, data: { status: 'applied', changed: true, grantVersion: 4, needsReconsent: true } })
    const grant = { groups: { explorar: 'ver' as const }, resources: { scope: 'all' as const, listingIds: [], groupIds: [] } }
    const u = await updateGrant('me', 'c1', grant, 3)
    expect(h.call.mock.calls[1]![0]).toMatchObject({ command: 'aiConnection.updateGrant', args: { grant, expectedGrantVersion: 3 } })
    expect(u).toEqual({ ok: true, value: { changed: true, needsReconsent: true, grantVersion: 4 } })
  })

  it('a grant answer without a grant is a failure, not an empty screen', async () => {
    h.call.mockResolvedValue({ ok: true, data: {} })
    expect((await readGrant('me', 'c1')).ok).toBe(false)
  })

  it('a version that is not a version is never sent', async () => {
    expect((await updateGrant('me', 'c1', { groups: {}, resources: { scope: 'all', listingIds: [], groupIds: [] } }, 0)).ok).toBe(false)
    expect(h.call).not.toHaveBeenCalled()
  })
})

describe('Reportar un problema', () => {
  it('names the connection, the reason in words and what she wrote', () => {
    const m = reportMessage({ connectionLabel: 'Claude · Sol del Norte', connectionId: 'c1', reason: 'vio', text: '  Vi un número.  ' })
    expect(m).toBe('Conexión de IA — Claude · Sol del Norte (c1)\nQué pasó: Vi mi información donde no debía\n\nVi un número.')
  })
  it('about no connection in particular, and a long text is cut', () => {
    const m = reportMessage({ connectionLabel: null, connectionId: null, reason: 'otro', text: 'x'.repeat(5000) })
    expect(m.startsWith('Conexión de IA — Sin una conexión en particular')).toBe(true)
    expect(m.length).toBeLessThan(1100)
  })
  it('goes through Escríbenos\' door as «Algo no funciona», with no photos', async () => {
    h.send.mockResolvedValue({ status: 'sent' })
    await sendReport({ connectionLabel: 'Claude', connectionId: 'c1', reason: 'hizo', text: 'hola', requestId: 'r9' })
    expect(h.send).toHaveBeenCalledWith({ topic: 'problema', message: expect.stringContaining('Hizo algo que no pedí'), attachments: [], requestId: 'r9' })
  })
})
