// @vitest-environment jsdom
// FIX-Q-w-pub (concept m-w-pub3-districtpick, L123): on a phone the district
// window is a bottom sheet with its grab bar; from sm up it stays the dialog (D23).
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/lib/map/nationalDistricts', () => ({
  useNationalDistrictsState: () => ({ names: null, failed: false, retry: () => {} }),
}))
vi.mock('@/app/features/inmobiliaria/components/NationalDistrictPicker', () => ({ LoadFailed: () => null }))

import DistrictNearDialog from '../DistrictNearDialog'

describe('DistrictNearDialog on a phone', () => {
  it('is a bottom sheet with the grab bar', () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
    render(<DistrictNearDialog isOpen latitude={-5} longitude={-80} onPick={() => {}} onClose={() => {}} />)
    const dialog = document.querySelector('dialog, [role=dialog]') as HTMLElement
    expect(dialog.className).toContain('mt-auto')
    expect(screen.getByText('¿En qué distrito está?')).toBeTruthy()
    expect(document.querySelector('[data-grabber]')).toBeTruthy()
  })
})
