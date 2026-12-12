// @vitest-environment jsdom
//
// UI-03, board b-w-modal: the confirm window, toasts and page banners.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { useState } from 'react'
import ConfirmDialog from '../ConfirmDialog'
import { ToastProvider, useToast } from '../Toast'
import Banner, { OfflineBanner } from '../Banner'

afterEach(() => { cleanup(); vi.useRealTimers() })

function DialogHarness({ onConfirm = vi.fn(), saving = false, error = null as string | null, onClose = vi.fn() }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Quitar a Jorge</button>
      <ConfirmDialog
        open={open}
        title="¿Quitar a Jorge del equipo?"
        body="Sus 5 propiedades se quedan con la inmobiliaria."
        confirmLabel="Quitar"
        saving={saving}
        error={error}
        onConfirm={onConfirm}
        onCancel={() => { onClose(); setOpen(false) }}
      />
    </>
  )
}

describe('ConfirmDialog', () => {
  it('is a modal alert dialog named by its title', () => {
    render(<DialogHarness />)
    fireEvent.click(screen.getByText('Quitar a Jorge'))
    const d = screen.getByRole('alertdialog', { name: '¿Quitar a Jorge del equipo?' })
    expect(d.getAttribute('aria-modal')).toBe('true')
    expect(d.getAttribute('aria-describedby')).toBe(screen.getByText('Sus 5 propiedades se quedan con la inmobiliaria.').id)
  })

  it('focus starts on the safe button (Cancelar)', () => {
    render(<DialogHarness />)
    fireEvent.click(screen.getByText('Quitar a Jorge'))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  })

  it('Tab stays inside the window, both ways', () => {
    render(<DialogHarness />)
    fireEvent.click(screen.getByText('Quitar a Jorge'))
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    const quit = screen.getByRole('button', { name: 'Quitar' })
    quit.focus()
    fireEvent.keyDown(quit, { key: 'Tab' })
    expect(document.activeElement).toBe(cancel)
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(quit)
  })

  it('Enter never confirms the destructive action; a click does', () => {
    const onConfirm = vi.fn()
    render(<DialogHarness onConfirm={onConfirm} />)
    fireEvent.click(screen.getByText('Quitar a Jorge'))
    const quit = screen.getByRole('button', { name: 'Quitar' })
    quit.focus()
    const ev = fireEvent.keyDown(quit, { key: 'Enter' })
    expect(ev).toBe(false) // default prevented: the button is not clicked
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(quit)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('Esc closes it and focus returns to what opened it', () => {
    render(<DialogHarness />)
    const opener = screen.getByText('Quitar a Jorge')
    opener.focus()
    fireEvent.click(opener)
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('while saving, Esc and the backdrop do nothing and Cancelar is off', () => {
    const onClose = vi.fn()
    render(<DialogHarness saving onClose={onClose} />)
    fireEvent.click(screen.getByText('Quitar a Jorge'))
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    fireEvent.mouseDown(screen.getByTestId('dialog-backdrop'))
    fireEvent.click(screen.getByTestId('dialog-backdrop'))
    expect(onClose).not.toHaveBeenCalled()
    // Off, but still focusable (aria-disabled), so focus never drops out.
    expect(screen.getByRole('button', { name: 'Cancelar' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('button', { name: /^Quitar$/ }).getAttribute('aria-busy')).toBe('true')
  })

  it('a failure keeps it open and says so in the window', () => {
    render(<DialogHarness error="No se pudo quitar a Jorge." />)
    fireEvent.click(screen.getByText('Quitar a Jorge'))
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(screen.getByText('No se pudo quitar a Jorge.')).toBeTruthy()
  })
})

function ToastButtons() {
  const toast = useToast()
  return (
    <>
      <button onClick={() => toast.show({ kind: 'done', message: 'Jorge ya no está en el equipo' })}>done</button>
      <button onClick={() => toast.show({ kind: 'done', message: 'Propiedad pausada', action: { label: 'Deshacer', onClick: undoSpy } })}>undo</button>
      <button onClick={() => toast.show({ kind: 'error', message: 'No se pudo guardar', action: { label: 'Reintentar', onClick: vi.fn() } })}>fail</button>
    </>
  )
}
const undoSpy = vi.fn()

describe('Toast', () => {
  beforeEach(() => { vi.useFakeTimers() })

  it('done leaves after 4 s', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('done'))
    expect(screen.getByText('Jorge ya no está en el equipo')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(3999) })
    expect(screen.queryByText('Jorge ya no está en el equipo')).not.toBeNull()
    act(() => { vi.advanceTimersByTime(1) })
    expect(screen.queryByText('Jorge ya no está en el equipo')).toBeNull()
  })

  it('one toast at a time: a new one replaces the old', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('done'))
    fireEvent.click(screen.getByText('undo'))
    expect(screen.queryByText('Jorge ya no está en el equipo')).toBeNull()
    expect(screen.getAllByTestId('toast')).toHaveLength(1)
  })

  it('with an action it stays 6 s, and hover keeps it open', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('undo'))
    act(() => { vi.advanceTimersByTime(5000) })
    fireEvent.pointerEnter(screen.getByTestId('toast'), { pointerType: 'mouse' })
    act(() => { vi.advanceTimersByTime(10_000) })
    expect(screen.queryByText('Propiedad pausada')).not.toBeNull()
    fireEvent.pointerLeave(screen.getByTestId('toast'), { pointerType: 'mouse' })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(screen.queryByText('Propiedad pausada')).toBeNull()
  })

  it('the action runs and closes the toast', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('undo'))
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(undoSpy).toHaveBeenCalled()
    expect(screen.queryByText('Propiedad pausada')).toBeNull()
  })

  it('a failed toast stays until closed with ×', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('fail'))
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(screen.queryByText('No se pudo guardar')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByText('No se pudo guardar')).toBeNull()
  })

  it('is announced, and sits bottom left', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('done'))
    const region = screen.getByTestId('toast-region')
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.className).toMatch(/bottom-/)
    expect(region.className).toMatch(/left-/)
  })

  it('starts after the app sidebar, so it never covers it (computer widths)', () => {
    render(<ToastProvider><ToastButtons /></ToastProvider>)
    fireEvent.click(screen.getByText('done'))
    expect(screen.getByTestId('toast-region').className).toContain('var(--app-sidebar-w')
  })
})

describe('Banner', () => {
  it('a banner with something to do shows its action', () => {
    const onClick = vi.fn()
    render(<Banner tone="action" action={{ label: 'Ver asesores', onClick }}>3 asesores quieren ayudarte en Castilla</Banner>)
    fireEvent.click(screen.getByRole('button', { name: 'Ver asesores' }))
    expect(onClick).toHaveBeenCalled()
  })

  it('the offline banner appears offline and leaves by itself when back online', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<OfflineBanner />)
    expect(screen.getByText('Sin conexión. Te mostramos lo último que viste.')).toBeTruthy()
    online.mockReturnValue(true)
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(screen.queryByText('Sin conexión. Te mostramos lo último que viste.')).toBeNull()
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(screen.getByText('Sin conexión. Te mostramos lo último que viste.')).toBeTruthy()
    online.mockRestore()
  })
})
