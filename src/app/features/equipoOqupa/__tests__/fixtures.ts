import type { OpsList, OpsRow } from '../opsApi'

// Invented teammates for the tests (people.ts is mocked with these).
export const TEST_PEOPLE = [
  { name: 'Valeria Chávez', email: 'vale@test.oqupa', access: ['moderation', 'privacy'] },
  { name: 'Renzo Aguilar', email: 'renzo@test.oqupa', access: ['moderation'] },
  { name: 'Sin Áreas', email: 'nadie@test.oqupa', access: ['dev'] },
  { name: 'Solo Ventas', email: 'ventas@test.oqupa', access: ['sales'] },
  { name: 'Verónica Ruiz', email: 'vero@test.oqupa', access: ['verification'] },
  { name: 'Luis Paz', email: 'luis@test.oqupa', access: ['verification'] },
  // PUB-32
  { name: 'Sofía Supervisa', email: 'sofi@test.oqupa', access: ['supervision'] },
  { name: 'Walter Wasap', email: 'walter@test.oqupa', access: ['whatsapp'] },
]

let seq = 0
export function row(over: Partial<OpsRow> = {}): OpsRow {
  seq += 1
  return {
    caseId: `report_L${seq}`,
    kind: 'report',
    subject: { type: 'listing', id: `L${seq}` },
    openedAt: Date.now() - 3600_000,
    dueAt: Date.now() + 2 * 24 * 3600_000,
    businessDaysLeft: 2,
    holder: null,
    version: 1,
    ...over,
  }
}

export const list = (area: string, cases: OpsRow[]): OpsList => ({ status: 'ok', area, truncated: false, cases })
