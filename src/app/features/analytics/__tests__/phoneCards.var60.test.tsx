// @vitest-environment jsdom
// VAR-60 (m-w-resumen, m-w-stats) — the four numbers on a phone: serif digits
// without «veces», the change as a percent («+12% vs. mes anterior» on Resumen,
// «+12%» on Analítica), in the drawn order.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, within, cleanup } from '@testing-library/react'
import { TotalsCards } from '../components/ListingNumbers'
import { percentLine } from '../numbers'

afterEach(cleanup)

const block = {
  from: '2026-11-07', to: '2026-12-06',
  totals: { shown: 6200, seen: 420, saved: 58, whatsapp: 31, contacts: 0 },
  previous: { shown: 5536, seen: 359, saved: 52, whatsapp: 28, contacts: 0 },
}
const props = { block, period: '30' as const, countingSince: '2026-01-01', whatsappSince: '2026-01-01', publishedDay: null, isAll: false, many: true }
const labels = () => screen.getAllByTestId('numbers-totals')[0]!.querySelectorAll('[data-label]')

describe('percentLine', () => {
  it('rounds to a whole percent and signs it', () => {
    expect(percentLine(6200, 5536)).toEqual({ text: '+12%', up: true })
    expect(percentLine(90, 100)).toEqual({ text: '−10%', up: false })
    expect(percentLine(5, 5)).toEqual({ text: '0%', up: null })
  })
  it('says nothing without a before to compare with', () => {
    expect(percentLine(5, 0)).toBeNull()
    expect(percentLine(5, null)).toBeNull()
    expect(percentLine(null, 5)).toBeNull()
  })
})

describe('TotalsCards on a phone', () => {
  it('Resumen: Se mostraron, Las abrieron, Tocaron WhatsApp, Las guardaron; percent with «vs. mes anterior»; no «veces»', () => {
    render(<TotalsCards {...props} phone="resumen" />)
    expect([...labels()].map((l) => l.textContent)).toEqual(['Se mostraron', 'Las abrieron', 'Tocaron WhatsApp', 'Las guardaron'])
    const list = screen.getByTestId('numbers-totals')
    expect(within(list).getAllByText('+12% vs. mes anterior').length).toBeGreaterThan(0)
    expect(list.textContent).not.toContain('veces')
    expect(list.textContent).toContain('6,200')
  })
  it('Analítica: shown, seen, saved, WhatsApp; the bare percent', () => {
    render(<TotalsCards {...props} phone="analitica" />)
    expect([...labels()].map((l) => l.textContent)).toEqual(['Se mostraron', 'Las abrieron', 'Las guardaron', 'Tocaron WhatsApp'])
    expect(within(screen.getByTestId('numbers-totals')).getAllByText('+12%').length).toBeGreaterThan(0)
  })
  it('without phone, as before: «veces» and the counted difference', () => {
    render(<TotalsCards {...props} />)
    expect(screen.getByTestId('numbers-totals').textContent).toContain('veces')
    expect(screen.getByTestId('numbers-totals').textContent).toContain('+664 vs. mes anterior')
  })
})
