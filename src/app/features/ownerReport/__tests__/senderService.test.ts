// NEG-05, the sender's half — creating a report and switching it off go
// through the command gateway (`runCommand`, oqupa/functions/lib/gateway/
// commands/owner-report.js); the list is the one query the rules allow
// (ownerReports where accountKey == uid, newest first, behind the
// `ownerReportsRead` rules flag). The envelopes are pinned here: the gateway
// refuses anything else.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))
const calls = vi.hoisted(() => ({ constraints: [] as unknown[], path: '' }))
const getDocs = vi.hoisted(() => vi.fn())
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => { calls.path = path; return { path } },
  where: (field: string, op: string, value: unknown) => ({ type: 'where', field, op, value }),
  orderBy: (field: string, dir: string) => ({ type: 'orderBy', field, dir }),
  limit: (n: number) => ({ type: 'limit', n }),
  query: (_c: unknown, ...constraints: unknown[]) => { calls.constraints = constraints; return { constraints } },
  getDocs: (q: unknown) => getDocs(q),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import {
  CREATE_FAILED, REPORTS_PAGE_SIZE, SWITCH_FAILED, createOwnerReport, fetchMyOwnerReports, setOwnerReportEnabled,
} from '../senderService'

const KEY = 'k-1234567890abcdef'
const INCLUDE = { numbers: true, daily: true, searches: true, pricePerM2: true, places: false }

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
  getDocs.mockReset()
})

describe('createOwnerReport (ownerReport.create)', () => {
  it('sends the listing, the owner\'s name, the parts and the period, from the web, with no version', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', reportId: 'R1', path: '/informe/R1', senderKey: 'S1', version: 1 } })
    await createOwnerReport({ uid: 'me', listingId: 'L1', ownerName: 'Carlos Ruiz', include: INCLUDE, period: 30, idempotencyKey: KEY })
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'runCommand')
    expect(callable).toHaveBeenCalledWith({
      command: 'ownerReport.create',
      accountKey: 'me',
      target: { kind: 'listing', id: 'L1' },
      args: { ownerName: 'Carlos Ruiz', include: INCLUDE, period: 30 },
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
  })

  it('an empty name is not sent at all', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', reportId: 'R1', path: '/informe/R1', senderKey: 'S1' } })
    await createOwnerReport({ uid: 'me', listingId: 'L1', ownerName: '   ', include: INCLUDE, period: 7, idempotencyKey: KEY })
    expect((callable.mock.calls[0]?.[0] as { args: object }).args).toEqual({ include: INCLUDE, period: 7 })
  })

  it('applied → the report id, its path and the sender key', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', reportId: 'R1', path: '/informe/R1', senderKey: 'S1' } })
    await expect(createOwnerReport({ uid: 'me', listingId: 'L1', ownerName: null, include: INCLUDE, period: 30, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: true, reportId: 'R1', path: '/informe/R1', senderKey: 'S1' })
  })

  it('applied without a report id or path is treated as a failure', async () => {
    callable.mockResolvedValue({ data: { status: 'applied' } })
    await expect(createOwnerReport({ uid: 'me', listingId: 'L1', ownerName: null, include: INCLUDE, period: 30, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'error', message: CREATE_FAILED })
  })

  it('a refusal says the server\'s Spanish sentence; a thrown call says ours', async () => {
    callable.mockResolvedValueOnce({ data: { status: 'refused', refusal: { code: 'invalid', message: 'Elige al menos una parte para el informe.' } } })
    await expect(createOwnerReport({ uid: 'me', listingId: 'L1', ownerName: null, include: INCLUDE, period: 30, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'invalid', message: 'Elige al menos una parte para el informe.' })
    callable.mockRejectedValueOnce(new Error('internal'))
    await expect(createOwnerReport({ uid: 'me', listingId: 'L1', ownerName: null, include: INCLUDE, period: 30, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'error', message: CREATE_FAILED })
  })
})

describe('setOwnerReportEnabled (ownerReport.setEnabled)', () => {
  it('sends the report, the new value and the version on screen', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', version: 2 } })
    await expect(setOwnerReportEnabled({ uid: 'me', reportId: 'R1', enabled: false, expectedVersion: 1, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: true, version: 2 })
    expect(callable).toHaveBeenCalledWith({
      command: 'ownerReport.setEnabled',
      accountKey: 'me',
      target: { kind: 'ownerReport', id: 'R1' },
      args: { enabled: false },
      expectedVersion: 1,
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
  })

  it('a refusal (e.g. stale) keeps its code; no message → ours', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'stale' } } })
    await expect(setOwnerReportEnabled({ uid: 'me', reportId: 'R1', enabled: false, expectedVersion: 1, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'stale', message: SWITCH_FAILED })
  })
})

describe('fetchMyOwnerReports', () => {
  it('reads only the person\'s own reports, newest first', async () => {
    getDocs.mockResolvedValue({
      docs: [
        { id: 'R2', data: () => ({ listingId: 'L2', enabled: true, opens: 0, version: 1 }) },
        { id: 'bad', data: () => ({}) },
      ],
    })
    const out = await fetchMyOwnerReports('me')
    expect(calls.path).toBe('ownerReports')
    expect(calls.constraints).toEqual([
      { type: 'where', field: 'accountKey', op: '==', value: 'me' },
      { type: 'orderBy', field: 'createdAt', dir: 'desc' },
      { type: 'limit', n: REPORTS_PAGE_SIZE },
    ])
    expect(out.map((r) => r.id)).toEqual(['R2'])
  })

  it('needs the signed-in person', async () => {
    await expect(fetchMyOwnerReports('')).rejects.toThrow()
  })
})
