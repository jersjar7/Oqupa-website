// @vitest-environment jsdom
//
// UI-03b opportunities (board b-w-opportunity): owners asking for an asesor,
// as an agency sees them in Negocio, and the message to the owner.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { OpportunityItem, OpportunityMessage, OPPORTUNITY_STATE } from '../Opportunity'

afterEach(cleanup)

const base = {
  photoUrl: 'h15.jpg',
  kicker: 'Quiere vender',
  price: 'US$ 96,000',
  place: 'Casa · Castilla',
}

describe('OpportunityItem', () => {
  it('shows what the owner wants, the price in ink, the place and the state', () => {
    render(<OpportunityItem {...base} state="new" onOpen={vi.fn()} />)
    const item = screen.getByRole('button', { name: /Quiere vender/ })
    expect(item.textContent).toContain('US$ 96,000')
    expect(item.textContent).toContain('Casa · Castilla')
    expect(item.textContent).toContain('Nadie ofreció todavía')
    expect(screen.getByText('US$ 96,000').className).toMatch(/\btext-ink\b/)
    expect(screen.getByText('US$ 96,000').className).not.toMatch(/text-secondary|text-primary\b/)
  })

  it('each state has its words and dot — closed is grey, never red', () => {
    expect(OPPORTUNITY_STATE.new).toEqual({ line: 'Nadie ofreció todavía', dot: 'bg-secondary' })
    expect(OPPORTUNITY_STATE.sent).toEqual({ line: 'Esperando al dueño', dot: 'bg-accent' })
    expect(OPPORTUNITY_STATE.closed).toEqual({ line: 'Eligió a otro asesor', dot: 'bg-ink-secondary' })
  })

  it('chosen names the owner, in bold', () => {
    render(<OpportunityItem {...base} state="chosen" ownerName="Carmen" onOpen={vi.fn()} />)
    const line = screen.getByText('Carmen te eligió')
    expect(line.tagName).toBe('B')
  })

  it('clicking opens it on the right; the open one is marked current with the green outline', () => {
    const onOpen = vi.fn()
    const { rerender } = render(<OpportunityItem {...base} state="new" onOpen={onOpen} />)
    fireEvent.click(screen.getByRole('button'))
    expect(onOpen).toHaveBeenCalled()
    rerender(<OpportunityItem {...base} state="new" selected onOpen={onOpen} />)
    const item = screen.getByRole('button')
    expect(item.getAttribute('aria-current')).toBe('true')
    expect(item.className).toMatch(/inset-ring-secondary/)
  })

  it('closed is quieter', () => {
    render(<OpportunityItem {...base} state="closed" onOpen={vi.fn()} />)
    expect(screen.getByRole('button').className).toMatch(/opacity-75/)
  })
})

describe('OpportunityMessage', () => {
  it('empty: Enviar is muted with "Escribe un mensaje" under it', () => {
    const onSend = vi.fn()
    render(<OpportunityMessage value="" onChange={vi.fn()} onSend={onSend} />)
    expect(screen.getByLabelText('Mensaje para el dueño').getAttribute('placeholder')).toBe('Cuéntale al dueño por qué puedes ayudar')
    const send = screen.getByRole('button', { name: 'Enviar' })
    expect(send.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Escribe un mensaje')).toBeTruthy()
    fireEvent.click(send)
    expect(onSend).not.toHaveBeenCalled()
  })

  it('only spaces still counts as empty', () => {
    render(<OpportunityMessage value="   " onChange={vi.fn()} onSend={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Enviar' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('typing hands the text over; Enviar sends it', () => {
    const onChange = vi.fn()
    const onSend = vi.fn()
    render(<OpportunityMessage value="Hola, soy Jorge" onChange={onChange} onSend={onSend} />)
    fireEvent.change(screen.getByLabelText('Mensaje para el dueño'), { target: { value: 'Hola, soy Jorge de Sol' } })
    expect(onChange).toHaveBeenCalledWith('Hola, soy Jorge de Sol')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(onSend).toHaveBeenCalled()
  })

  it('sending: the text is kept read-only and Enviar is busy', () => {
    const onSend = vi.fn()
    render(<OpportunityMessage value="Hola" onChange={vi.fn()} onSend={onSend} sending />)
    expect((screen.getByLabelText('Mensaje para el dueño') as HTMLTextAreaElement).readOnly).toBe(true)
    const send = screen.getByRole('button', { name: 'Enviar' })
    expect(send.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(send)
    expect(onSend).not.toHaveBeenCalled()
  })

  it('monthly limit: box and button muted, the reason replaces the hint, and "¿Necesitas más? Escríbenos"', () => {
    const onAskMore = vi.fn()
    render(<OpportunityMessage value="" onChange={vi.fn()} onSend={vi.fn()} limitReason="Sol del Norte usó sus 5 de este mes" onAskMore={onAskMore} />)
    expect((screen.getByLabelText('Mensaje para el dueño') as HTMLTextAreaElement).disabled).toBe(true)
    expect(screen.getByText('Sol del Norte usó sus 5 de este mes')).toBeTruthy()
    expect(screen.queryByText('Escribe un mensaje')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '¿Necesitas más? Escríbenos' }))
    expect(onAskMore).toHaveBeenCalled()
  })
})
