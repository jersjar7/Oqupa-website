// @vitest-environment jsdom
// VAR-60 (m-w-stats) — Analítica on a phone: the period as one «30 días ▾»
// choice, the tabs as chips without Comparar, and «Mapa de calor, Comparar y
// descargas · En la computadora.»
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import AnalyticsTabs, { PHONE_TABS } from '../components/AnalyticsTabs'
import { PeriodSelect, OnComputerNote } from '../components/PhoneAnalitica'

afterEach(cleanup)

describe('PeriodSelect', () => {
  it('shows the period and changes it', () => {
    const on = vi.fn()
    render(<PeriodSelect value="30" onChange={on} />)
    const select = screen.getByRole('combobox', { name: 'Periodo' }) as HTMLSelectElement
    expect(select.value).toBe('30')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['7 días', '30 días', '90 días'])
    fireEvent.change(select, { target: { value: '90' } })
    expect(on).toHaveBeenCalledWith('90')
  })
})

describe('OnComputerNote', () => {
  it('says what waits on the computer', () => {
    render(<OnComputerNote />)
    expect(screen.getByText('Mapa de calor, Comparar y descargas')).toBeTruthy()
    expect(screen.getByText('En la computadora.')).toBeTruthy()
  })
})

describe('AnalyticsTabs on a phone', () => {
  it('chips without Comparar', () => {
    render(<AnalyticsTabs value="general" onChange={() => {}} phone />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['General', 'Mapa', 'Propiedad', 'Mercado'])
    expect(PHONE_TABS.some((t) => t.value === 'comparar')).toBe(false)
  })
  it('not a phone: all five, as before', () => {
    render(<AnalyticsTabs value="general" onChange={() => {}} />)
    expect(screen.getAllByRole('tab')).toHaveLength(5)
  })
})
