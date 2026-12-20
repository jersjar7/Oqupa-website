// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ConfirmIdentitySheet, OwnerQuestion, OwnerQuestionFooter } from '../OwnerQuestion'
import { ConfirmWithDniButton, StillReservedCard, WaitingDniChip, WaitingDniLines, WholeHouseReservedLines } from '../OwnerRowParts'
import type { HouseMatch } from '@/app/features/publicar/sharedHouse/houseMatch'

const match: HouseMatch = {
  houseId: 'h1', leadPhoto: null, distrito: 'Los Ejidos', reasons: ['fotos', 'lugar', 'metros'],
  offers: { venta: { onPinCount: 2, minPrice: { amount: 182000, currency: 'USD' } }, alquiler: null }, yours: false,
}

beforeAll(() => {
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open') }
})

describe('PUB-41 owner screens', () => {
  it('D12 asks the question with the designer\'s words and answers by button', async () => {
    const onYes = vi.fn(); const onOther = vi.fn(); const onBack = vi.fn()
    render(<>
      <OwnerQuestion match={match} view={null} typeWord="Casa" deal="venta" why="Coinciden 3 fotos, el lugar y los metros" asesoresCount={2} />
      <OwnerQuestionFooter onOther={onOther} onBack={onBack} onYes={onYes} />
    </>)
    expect(screen.getByRole('heading', { name: '¿Eres el dueño de esta casa?' })).toBeTruthy()
    expect(screen.getByText('Ya la ofrecen 2 asesores en Oqupa.')).toBeTruthy()
    expect(screen.getByText('No se publica hasta que confirmes tu DNI.')).toBeTruthy()
    expect(screen.queryByText(/agente/i)).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Sí, soy el dueño' })[0]!)
    fireEvent.click(screen.getAllByRole('button', { name: /No, es otra casa/ })[0]!)
    expect(onYes).toHaveBeenCalledTimes(1)
    expect(onOther).toHaveBeenCalledTimes(1)
  })

  it('D13 says what is asked, that photos are deleted, and lets her wait', async () => {
    const onClose = vi.fn(); const onContinue = vi.fn()
    render(<ConfirmIdentitySheet open onClose={onClose} onContinue={onContinue} />)
    expect(await screen.findByText('1. Foto del frente de tu DNI')).toBeTruthy()
    expect(screen.getByText('2. Una selfie en vivo')).toBeTruthy()
    expect(screen.getByText(/Borramos tus fotos cuando termina la verificación/)).toBeTruthy()
    expect(screen.getByText(/Sin confirmar en 7 días, se desactiva\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(onContinue).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('E22 shows the waiting state and its button', async () => {
    const onClick = vi.fn()
    render(<><WaitingDniChip /><WaitingDniLines deadline="Si no confirmas antes del 23 de diciembre, se desactiva." /><ConfirmWithDniButton onClick={onClick} /></>)
    expect(screen.getByText('Esperando tu DNI')).toBeTruthy()
    expect(screen.getByText('No se ve en el mapa hasta que confirmes que eres el dueño.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar con mi DNI' }))
    expect(onClick).toHaveBeenCalled()
  })

  it('E22 leaves the deadline out when it is unknown', () => {
    render(<WaitingDniLines deadline={null} />)
    expect(screen.queryByText(/Si no confirmas/)).toBeNull()
  })

  it('E20 names the whole house', () => {
    render(<WholeHouseReservedLines line="Todo el departamento: nadie recibe contactos nuevos" askAgain="Te preguntamos de nuevo el 30 de diciembre" />)
    expect(screen.getByText('Todo el departamento: nadie recibe contactos nuevos')).toBeTruthy()
    expect(screen.getByText('Te preguntamos de nuevo el 30 de diciembre')).toBeTruthy()
  })

  it('E21 asks «¿Sigue reservado?» with three answers', async () => {
    const a = vi.fn(); const c = vi.fn(); const s = vi.fn()
    render(<StillReservedCard photo={null} summary="Departamento en Castilla · S/ 950 al mes" body="Vale para todo el departamento." rental saving={false} onAvailable={a} onClosed={c} onStill={s} />)
    expect(screen.getByRole('heading', { name: '¿Sigue reservado?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ya está disponible' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ya se alquiló' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sigue reservado' }))
    expect([a, c, s].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  })

  it('E21 says Ya se vendió for a sale', () => {
    render(<StillReservedCard photo={null} summary="x" body="y" rental={false} saving onAvailable={() => {}} onClosed={() => {}} onStill={() => {}} />)
    expect(screen.getByRole('button', { name: 'Ya se vendió' })).toHaveProperty('ariaDisabled', 'true')
  })
})
