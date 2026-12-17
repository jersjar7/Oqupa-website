// PUB-35: the words of Reportes y retiros — reasons named, tabs, outcomes, and
// opening a case from a listing's link.
import { describe, it, expect } from 'vitest'
import { caseIdFromListing, outcomeLine, reasonLabel, reportsLine, tabOf, topReasonTitle } from '../reports/reportWords'
import { row } from './fixtures'

describe('reportWords', () => {
  it('names every server reason code, and an unknown one as «Otro» — never the raw code', () => {
    expect(reasonLabel('misleading_price')).toBe('Precio engañoso')
    expect(reasonLabel('not_authorised')).toBe('Sin autorización del dueño')
    expect(reasonLabel('weird_code')).toBe('Otro')
    expect(reasonLabel(undefined)).toBe('Otro')
  })

  it('sorts a row into its tab: owner takedowns, reopened rounds, the rest to review', () => {
    expect(tabOf(row({ kind: 'takedown' }))).toBe('owner')
    expect(tabOf(row({ report: { exists: true, label: 'x', price: null, round: 2, held: false, total: 1, accounts: 1, guests: 0, reasons: ['spam'], more: false } }))).toBe('reopened')
    expect(tabOf(row())).toBe('review')
  })

  it('counts reports in plain words, never who', () => {
    expect(reportsLine({ total: 1, accounts: 1, guests: 0 })).toBe('1 reporte')
    expect(reportsLine({ total: 3, accounts: 2, guests: 1 })).toBe('3 reportes · 2 con cuenta · 1 sin cuenta')
    expect(reportsLine({ total: 4, accounts: 1, guests: 0, more: true })).toBe('Más de 4 reportes · 1 con cuenta')
  })

  it('titles a case by its most-reported reason; a takedown is «Esta es mi propiedad»', () => {
    expect(topReasonTitle('report', { misleading_price: 1, spam: 3 })).toBe('Spam o publicidad')
    expect(topReasonTitle('takedown', { not_authorised: 1 })).toBe('Esta es mi propiedad')
    expect(topReasonTitle('report', {})).toBe('Reporte')
  })

  it('opens a case from a listing code or its link, and refuses anything else', () => {
    expect(caseIdFromListing('L1stingCastilla00001')).toBe('report_L1stingCastilla00001')
    expect(caseIdFromListing(' https://oqupa.com/property/AbC_12-x?ref=mail ')).toBe('report_AbC_12-x')
    expect(caseIdFromListing('https://oqupa-staging.web.app/property/Zz9')).toBe('report_Zz9')
    expect(caseIdFromListing('../secret')).toBeNull()
    expect(caseIdFromListing('__x__')).toBeNull()
    expect(caseIdFromListing('')).toBeNull()
  })

  it('says each decision\'s outcome in Spanish', () => {
    expect(outcomeLine({ status: 'hidden', mailQueued: 2 })).toEqual({ kind: 'done', message: 'Retiraste la publicación y avisamos por correo.' })
    expect(outcomeLine({ status: 'kept', mailQueued: 0 }).message).toBe('Cerraste el caso. La publicación sigue en Oqupa.')
    expect(outcomeLine({ status: 'restored', mailQueued: 1 }).message).toBe('Quitaste el retiro. Avisamos a quien la publicó.')
    expect(outcomeLine({ status: 'restored', mailQueued: 0 }).message).toBe('Quitaste el retiro.')
    expect(outcomeLine({ status: 'restored', mailQueued: 0 }, { otherHold: true }).message).toBe('Quitaste este retiro. Otro caso aún la retiene.')
    expect(outcomeLine({ status: 'hidden', mailQueued: 0 }).message).toBe('Retiraste la publicación. Nadie tenía un correo verificado para avisarle.')
    expect(outcomeLine({ status: 'stale' }).kind).toBe('error')
    expect(outcomeLine({ status: 'void' }).message).toBe('Quien la publicó la borró. Cerramos el caso sin cambios.')
    expect(outcomeLine({ status: 'not-holder' }).message).toBe('Ya no tienes este caso. Tómalo para decidir.')
  })
})
