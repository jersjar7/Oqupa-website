// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { TaskAttachment, TeamTask } from '@/types/teamTask'

/**
 * Files on Equipo board tasks (Jerson, 2026-12-12): when Claude adds a task
 * for him ("sign the LLC move papers"), the papers are on the task and he
 * opens them from his phone. Private: only the assignee, the creator and
 * admin@ can open them (storage.rules); everyone else sees the name only.
 */

const service = {
  setDone: vi.fn(async () => {}),
  assign: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  rename: vi.fn(async () => {}),
  create: vi.fn(async () => {}),
  setPriority: vi.fn(async () => {}),
  setDescription: vi.fn(async () => {}),
  addAttachment: vi.fn(async (..._args: unknown[]) => ({})),
  fetchAttachment: vi.fn(async (..._args: unknown[]) => new Blob(['%PDF'], { type: 'application/pdf' })),
}
vi.mock('@/services/teamTaskService', () => ({ teamTaskService: service }))

let tasks: TeamTask[] = []
vi.mock('@/hooks/useTeamTasks', async () => {
  const { splitTodo, sortForColumn } = await import('../taskOrder')
  return {
    useTeamTasks: () => {
      const todo = tasks.filter((t) => !t.assigneeEmail)
      const byAssignee: Record<string, TeamTask[]> = {}
      for (const t of tasks.filter((x) => x.assigneeEmail)) (byAssignee[t.assigneeEmail!.toLowerCase()] ??= []).push(t)
      for (const k of Object.keys(byAssignee)) byAssignee[k] = sortForColumn(byAssignee[k]!)
      return { todo, ...splitTodo(todo), byAssignee, isLoading: false, error: null }
    },
  }
})
let signedInAs = 'admin@oqupa.com'
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: { user: { email: string } }) => unknown) => sel({ user: { email: signedInAs } }),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/app/components/ui', () => ({ Spinner: () => null }))
const toastError = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }))

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver

const { default: TeamBoardPage } = await import('../pages/TeamBoardPage')

function att(name: string, contentType = 'application/pdf', size = 1_250_000): TaskAttachment {
  return {
    name, contentType, size,
    path: `teamTaskFiles/t1/1765500000000-${name.replace(/[^A-Za-z0-9._-]/g, '_')}`,
    addedAt: new Date(2026, 11, 12), addedByEmail: 'admin@oqupa.com',
  }
}

function task(opts: Partial<TeamTask>): TeamTask {
  return {
    id: 't1', title: 'Firmar los papeles de la LLC', team: 'dev', assigneeEmail: 'admin@oqupa.com',
    createdAt: new Date(2026, 11, 12), claimedAt: new Date(2026, 11, 12), doneAt: null,
    createdByEmail: 'admin@oqupa.com', attachments: [],
    ...opts,
  }
}

function card() {
  return screen.getByText('Firmar los papeles de la LLC').closest('.group, li') as HTMLElement
}

let openedWindow: { location: { href: string }; close: ReturnType<typeof vi.fn> }

beforeEach(() => {
  Object.values(service).forEach((f) => f.mockClear())
  toastError.mockClear()
  signedInAs = 'admin@oqupa.com'
  try { localStorage.clear() } catch { /* jsdom */ }
  openedWindow = { location: { href: '' }, close: vi.fn() }
  vi.spyOn(window, 'open').mockImplementation(() => openedWindow as unknown as Window)
  URL.createObjectURL = vi.fn(() => 'blob:https://oqupa.com/abc')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('a task with files', () => {
  beforeEach(() => {
    tasks = [task({ attachments: [att('Papeles LLC.pdf'), att('Carta.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 48_000)] })]
  })

  it('says how many files it has before you open Detalles', () => {
    render(<TeamBoardPage />)
    expect(within(card()).getByRole('button', { name: /Detalles/ }).textContent).toContain('2 archivos')
  })

  it('lists every file by name and size inside Detalles', () => {
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    expect(within(card()).getByRole('button', { name: /Abrir Papeles LLC\.pdf/ })).toBeTruthy()
    expect(within(card()).getByText(/1,2 MB/)).toBeTruthy()
    expect(within(card()).getByText(/47 KB/)).toBeTruthy()
  })

  it('opens a PDF in a new tab from a private, short-lived link', async () => {
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    fireEvent.click(within(card()).getByRole('button', { name: /Abrir Papeles LLC\.pdf/ }))
    // The tab opens on the tap itself (phones block a tab opened after a wait).
    expect(window.open).toHaveBeenCalledWith('', '_blank')
    await waitFor(() => expect(openedWindow.location.href).toBe('blob:https://oqupa.com/abc'))
    expect(service.fetchAttachment).toHaveBeenCalledWith('t1', expect.objectContaining({ name: 'Papeles LLC.pdf' }))
  })

  it('downloads a Word document under its own name instead of opening a blank tab', async () => {
    service.fetchAttachment.mockResolvedValueOnce(new Blob(['PK'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
    const clicks: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicks.push(this) })
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    fireEvent.click(within(card()).getByRole('button', { name: /Abrir Carta\.docx/ }))
    await waitFor(() => expect(clicks).toHaveLength(1))
    expect(clicks[0]!.download).toBe('Carta.docx')
    expect(window.open).not.toHaveBeenCalled()
  })

  it('a teammate who is neither assignee nor creator sees the names marked Privado, with nothing to open', () => {
    signedInAs = 'samuelsotointernational@gmail.com'
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    expect(within(card()).getByText('Papeles LLC.pdf')).toBeTruthy()
    expect(within(card()).getAllByText(/Privado/)).toHaveLength(2)
    // The reason is on screen, not in a tooltip a phone never shows.
    expect(within(card()).getByText('Solo los abren la persona asignada, quien creó la tarea y Jerson.')).toBeTruthy()
    expect(within(card()).queryByRole('button', { name: /Abrir/ })).toBeNull()
    // Nor an upload they could not open afterwards.
    expect(within(card()).queryByRole('button', { name: 'Adjuntar archivo' })).toBeNull()
  })

  it('shows who added each file, so a planted copy cannot pass for the original', () => {
    tasks = [task({ attachments: [att('Papeles LLC.pdf'), { ...att('Papeles LLC.pdf'), path: 'teamTaskFiles/t1/2-x.pdf', addedByEmail: 'kennethtquintana@gmail.com' }] })]
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    expect(within(card()).getByText(/Añadido por Jerson/)).toBeTruthy()
    expect(within(card()).getByText(/Añadido por Kenny/)).toBeTruthy()
  })

  it('a task with files cannot be deleted; it says to mark it done instead', () => {
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: 'Eliminar tarea' }))
    expect(service.remove).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith('Una tarea con archivos no se puede eliminar. Márcala como terminada.')
  })

  it('says so in Spanish when the file cannot be opened, and closes the empty tab', async () => {
    service.fetchAttachment.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'storage/unauthorized' }))
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    fireEvent.click(within(card()).getByRole('button', { name: /Abrir Papeles LLC\.pdf/ }))
    await waitFor(() => expect(toastError).toHaveBeenCalled())
    expect(openedWindow.close).toHaveBeenCalled()
    expect(String(toastError.mock.calls[0]![0])).toMatch(/No tienes permiso para abrir este archivo/)
  })
})

describe('attaching a file', () => {
  function pick(container: HTMLElement, f: File) {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [f] } })
  }
  function pdf(size = 1000) {
    const f = new File(['%PDF'], 'Contrato.pdf', { type: 'application/pdf' })
    Object.defineProperty(f, 'size', { value: size })
    return f
  }

  it('a task with no details offers Adjuntar archivo next to Añadir detalles', () => {
    tasks = [task({})]
    render(<TeamBoardPage />)
    expect(within(card()).getByRole('button', { name: 'Añadir detalles' })).toBeTruthy()
    expect(within(card()).getByRole('button', { name: 'Adjuntar archivo' })).toBeTruthy()
  })

  it('the file picker only offers PDFs, photos and Word documents', () => {
    tasks = [task({})]
    render(<TeamBoardPage />)
    const input = card().querySelector('input[type="file"]') as HTMLInputElement
    expect(input.accept).toContain('application/pdf')
    expect(input.accept).toContain('image/*')
    expect(input.accept).toContain('.docx')
    expect(input.multiple).toBe(false)
  })

  it('uploads the chosen file as the signed-in teammate', async () => {
    tasks = [task({ attachments: [att('Uno.pdf')] })]
    render(<TeamBoardPage />)
    const f = pdf()
    pick(card(), f)
    await waitFor(() => expect(service.addAttachment).toHaveBeenCalledWith('t1', f, 'admin@oqupa.com', 1))
  })

  it('shows Subiendo… while the upload runs', async () => {
    tasks = [task({})]
    let finish: () => void = () => {}
    service.addAttachment.mockImplementationOnce(() => new Promise((r) => { finish = () => r({}) }))
    render(<TeamBoardPage />)
    pick(card(), pdf())
    expect(await within(card()).findByText('Subiendo…')).toBeTruthy()
    finish()
    await waitFor(() => expect(within(card()).queryByText('Subiendo…')).toBeNull())
  })

  it('refuses a file over 20 MB before uploading, in Spanish', async () => {
    tasks = [task({})]
    render(<TeamBoardPage />)
    pick(card(), pdf(20 * 1024 * 1024 + 1))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('El archivo pesa más de 20 MB.'))
    expect(service.addAttachment).not.toHaveBeenCalled()
  })

  it('refuses an eleventh file', async () => {
    tasks = [task({ attachments: Array.from({ length: 10 }, (_, i) => att(`f${i}.pdf`)) })]
    render(<TeamBoardPage />)
    fireEvent.click(within(card()).getByRole('button', { name: /Detalles/ }))
    expect(within(card()).queryByRole('button', { name: 'Adjuntar archivo' })).toBeNull()
    expect(within(card()).getByText('Máximo 10 archivos por tarea.')).toBeTruthy()
  })

  it('reports a failed upload in Spanish', async () => {
    tasks = [task({})]
    service.addAttachment.mockRejectedValueOnce(new Error('network'))
    render(<TeamBoardPage />)
    pick(card(), pdf())
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('No se pudo adjuntar el archivo.'))
  })

  it('works on the shared Por hacer list too', async () => {
    tasks = [task({ assigneeEmail: null, claimedAt: null })]
    render(<TeamBoardPage />)
    const f = pdf()
    pick(card(), f)
    await waitFor(() => expect(service.addAttachment).toHaveBeenCalledWith('t1', f, 'admin@oqupa.com', 0))
  })
})
