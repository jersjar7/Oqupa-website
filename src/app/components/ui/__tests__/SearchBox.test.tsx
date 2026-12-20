// @vitest-environment jsdom
//
// UI-03, board b-w-search: the top-bar search for zones, agencies and asesores.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import SearchBox, { type SearchResult } from '../SearchBox'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const recents: SearchResult[] = [
  { id: 'r1', kind: 'zone', title: 'Los Ejidos', subtitle: 'Piura' },
  { id: 'r2', kind: 'agency', title: 'Sol del Norte', subtitle: 'Inmobiliaria' },
]
const results: SearchResult[] = [
  { id: 'z1', kind: 'zone', title: 'Los Ejidos', subtitle: 'Piura · 34 propiedades' },
  { id: 'z2', kind: 'zone', title: 'Los Ejidos del Norte', subtitle: 'Piura · 12 propiedades' },
]
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

function setup(over: Partial<React.ComponentProps<typeof SearchBox>> = {}) {
  const search = vi.fn(async (_q: string) => results)
  const onOpen = vi.fn()
  const onOpenAll = vi.fn()
  render(<SearchBox recents={recents} search={search} onOpen={onOpen} onOpenAll={onOpenAll} {...over} />)
  const input = screen.getByRole('combobox', { name: 'Buscar' }) as HTMLInputElement
  return { input, search, onOpen, onOpenAll }
}

describe('SearchBox', () => {
  it('says what it finds', () => {
    const { input } = setup()
    expect(input.getAttribute('placeholder')).toBe('Zona, inmobiliaria o asesor')
  })

  it('a subtitle may take two lines, so a count is never cut off (PE-04 design r1 #1)', () => {
    const { input } = setup()
    fireEvent.focus(input)
    const sub = screen.getByText('Inmobiliaria')
    expect(sub.className).toContain('line-clamp-2')
    expect(sub.className).not.toContain('truncate')
  })

  it('on focus shows the recents', () => {
    const { input } = setup()
    fireEvent.focus(input)
    expect(screen.getByText('Recientes')).toBeTruthy()
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(input.getAttribute('aria-expanded')).toBe('true')
  })

  it('asks for suggestions 200 ms after the last key, not on every key', async () => {
    const { input, search } = setup()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'los' } })
    await advance(100)
    fireEvent.change(input, { target: { value: 'los ej' } })
    await advance(199)
    expect(search).not.toHaveBeenCalled()
    await advance(1)
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenCalledWith('los ej')
  })

  it('bolds the matching letters', async () => {
    const { input } = setup()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'los ej' } })
    await advance(200)
    const bold = screen.getAllByRole('option')[0]!.querySelector('b')!
    expect(bold.textContent).toBe('Los Ej')
  })

  it('↓ moves the highlight, Enter opens the highlighted row', async () => {
    const { input, onOpen } = setup()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'los ej' } })
    await advance(200)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const opts = screen.getAllByRole('option')
    expect(opts[1]!.getAttribute('aria-selected')).toBe('true')
    expect(input.getAttribute('aria-activedescendant')).toBe(opts[1]!.id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onOpen).toHaveBeenCalledWith(results[1])
  })

  it('Enter with nothing highlighted opens all the matches', async () => {
    const { input, onOpenAll } = setup()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'los ej' } })
    await advance(200)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onOpenAll).toHaveBeenCalledWith('los ej')
  })

  it('Esc closes and keeps the text', async () => {
    const { input } = setup()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'los ej' } })
    await advance(200)
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(input.value).toBe('los ej')
  })

  it('a click outside closes the panel', () => {
    const { input } = setup()
    fireEvent.focus(input)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('grey rows appear only after 300 ms of waiting — never a spinner', async () => {
    let resolve: (r: SearchResult[]) => void = () => {}
    const search = vi.fn(() => new Promise<SearchResult[]>((r) => { resolve = r }))
    const { input } = setup({ search })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'chulu' } })
    await advance(200)
    expect(document.querySelector('[data-skeleton]')).toBeNull()
    await advance(300)
    expect(document.querySelector('[data-skeleton]')).not.toBeNull()
    expect(document.querySelector('[data-spinner]')).toBeNull()
    await act(async () => { resolve([]) })
  })

  it('no match: one title and one line of help', async () => {
    const { input } = setup({ search: vi.fn(async () => []) })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'lima' } })
    await advance(200)
    expect(screen.getByText('Sin resultados para «lima»')).toBeTruthy()
    expect(screen.getByText('Busca por el nombre del distrito o de la urbanización.')).toBeTruthy()
  })

  it('offline: says so and shows the recents', () => {
    const { input } = setup({ offline: true })
    fireEvent.focus(input)
    expect(screen.getByText('Sin conexión. Estos son tus recientes.')).toBeTruthy()
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })

  it('ignores an old answer that arrives after a newer one', async () => {
    const resolvers: Record<string, (r: SearchResult[]) => void> = {}
    const search = vi.fn((q: string) => new Promise<SearchResult[]>((r) => { resolvers[q] = r }))
    const { input } = setup({ search })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'los' } })
    await advance(200)
    fireEvent.change(input, { target: { value: 'los ej' } })
    await advance(200)
    await act(async () => { resolvers['los ej']!([results[0]!]) })
    await act(async () => { resolvers['los']!(results) })
    expect(screen.getAllByRole('option')).toHaveLength(1)
  })
})

describe('SearchBox — DISC-31 (w-search)', () => {
  const grouped: SearchResult[] = [
    { id: 'z1', kind: 'zone', title: 'Urb. Miraflores', subtitle: 'Castilla, Piura', group: 'Zonas' },
    { id: 'z2', kind: 'zone', title: 'Miraflores', subtitle: 'Distrito · Lima, Lima', group: 'Zonas' },
    { id: 'a1', kind: 'agency', title: 'Sol del Norte', subtitle: 'Inmobiliaria', group: 'Inmobiliarias y asesores' },
  ]
  it('puts a heading over each group, once', async () => {
    const { input } = setup({ search: async () => grouped, keyHint: true })
    fireEvent.focus(input); fireEvent.change(input, { target: { value: 'miraf' } })
    await advance(250)
    expect(screen.getAllByText('Zonas')).toHaveLength(1)
    expect(screen.getAllByText('Inmobiliarias y asesores')).toHaveLength(1)
  })
  it('highlights the first row with «Enter ↵» and Enter opens it; arrows move to the person', async () => {
    const { input, onOpen } = setup({ search: async () => grouped, keyHint: true })
    fireEvent.focus(input); fireEvent.change(input, { target: { value: 'miraf' } })
    await advance(250)
    expect(screen.getByText('Enter ↵')).toBeTruthy()
    fireEvent.keyDown(input, { key: 'ArrowDown' }); fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onOpen).toHaveBeenCalledWith(grouped[2])
  })
  it('without keyHint nothing is highlighted until an arrow', async () => {
    const { input } = setup({ search: async () => grouped })
    fireEvent.focus(input); fireEvent.change(input, { target: { value: 'miraf' } })
    await advance(250)
    expect(screen.queryByText('Enter ↵')).toBeNull()
  })
})

