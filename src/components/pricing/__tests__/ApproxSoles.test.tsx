// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'

const getDoc = vi.fn()
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: (ref: unknown) => getDoc(ref),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { ApproxSoles } from '../ApproxSoles'
import { __resetFxRateForTests } from '@/lib/fxRate'

beforeEach(() => {
  cleanup()
  getDoc.mockReset()
  __resetFxRateForTests()
})

describe('ApproxSoles', () => {
  it('shows "· aprox. S/. 18.70" beside US$ 4.99 from the stored rate', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ usdToPen: 3.75, rateDate: new Date().toISOString().slice(0, 10) }) })
    render(<ApproxSoles usdCents={499} />)
    expect(await screen.findByText('· aprox. S/. 18.70')).toBeTruthy()
  })

  it('shows nothing while there is no rate', async () => {
    getDoc.mockResolvedValue({ exists: () => false, data: () => undefined })
    const { container } = render(<ApproxSoles usdCents={499} />)
    await waitFor(() => expect(getDoc).toHaveBeenCalled())
    expect(container.textContent).toBe('')
  })

  it('VAR-15 (L59): stacked under the dollars on a phone, the dot is the only part hidden there', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ usdToPen: 3.75, rateDate: new Date().toISOString().slice(0, 10) }) })
    const { container } = render(<ApproxSoles usdCents={499} stackOnPhone />)
    expect(await screen.findByText(/aprox\. S\/\. 18\.70/)).toBeTruthy()
    expect(container.textContent).toBe('· aprox. S/. 18.70')
    expect(container.querySelector('.max-sm\\:hidden')?.textContent).toBe('· ')
  })
})
