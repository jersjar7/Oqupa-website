// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Files attached to Equipo board tasks (Jerson, 2026-12-12): private papers
 * that live in Firebase Storage at teamTaskFiles/{taskId}/…, never on the
 * public image CDN. The task document lists them in `attachments`.
 */

const {
  updateDocMock, docMock, arrayUnionMock, onSnapshotMock,
  refMock, uploadBytesMock, getBlobMock,
} = vi.hoisted(() => ({
  updateDocMock: vi.fn().mockResolvedValue(undefined),
  docMock: vi.fn((...args: unknown[]) => ({ path: `${args[1]}/${args[2]}` })),
  arrayUnionMock: vi.fn((...items: unknown[]) => ({ __arrayUnion: items })),
  onSnapshotMock: vi.fn((..._args: unknown[]) => vi.fn()),
  refMock: vi.fn((_storage: unknown, path: string) => ({ fullPath: path })),
  uploadBytesMock: vi.fn().mockResolvedValue({}),
  getBlobMock: vi.fn().mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' })),
}))

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  arrayUnion: (...args: unknown[]) => arrayUnionMock(...args),
  collection: vi.fn(() => ({})),
  deleteDoc: vi.fn(),
  doc: (...args: unknown[]) => docMock(...args),
  onSnapshot: (...args: unknown[]) => onSnapshotMock(...args),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(() => ({ _server: true })),
  Timestamp: { fromDate: (d: Date) => ({ __ts: d.toISOString(), toDate: () => d }) },
  updateDoc: (...args: unknown[]) => updateDocMock(...args),
  where: vi.fn(),
}))

vi.mock('firebase/storage', () => ({
  ref: (...args: [unknown, string]) => refMock(...args),
  uploadBytes: (...args: unknown[]) => uploadBytesMock(...args),
  getBlob: (...args: unknown[]) => getBlobMock(...args),
}))

vi.mock('@/lib/firebase', () => ({ db: { __db: true }, storage: { __storage: true }, auth: { currentUser: { uid: 'U1' } } }))

import {
  teamTaskService,
  attachmentProblem,
  attachmentContentType,
  attachmentStorageName,
  canOpenAttachments,
  AttachmentError,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
} from '../teamTaskService'

function file(name: string, type: string, size = 2048): File {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

beforeEach(() => {
  vi.clearAllMocks()
  updateDocMock.mockResolvedValue(undefined)
  uploadBytesMock.mockResolvedValue({})
})

describe('which files may be attached', () => {
  it('accepts PDFs, photos and Word documents', () => {
    expect(attachmentProblem(file('a.pdf', 'application/pdf'), 0)).toBeNull()
    expect(attachmentProblem(file('a.jpg', 'image/jpeg'), 0)).toBeNull()
    expect(attachmentProblem(file('a.png', 'image/png'), 0)).toBeNull()
    expect(attachmentProblem(file('IMG_1.HEIC', 'image/heic'), 0)).toBeNull()
    expect(attachmentProblem(file('a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 0)).toBeNull()
    expect(attachmentProblem(file('a.doc', 'application/msword'), 0)).toBeNull()
  })

  it('refuses web pages, SVGs and anything else', () => {
    expect(attachmentProblem(file('a.html', 'text/html'), 0)).toBe('wrong-type')
    expect(attachmentProblem(file('a.svg', 'image/svg+xml'), 0)).toBe('wrong-type')
    expect(attachmentProblem(file('a.zip', 'application/zip'), 0)).toBe('wrong-type')
  })

  it('refuses files over 20 MB and empty files', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(20 * 1024 * 1024)
    expect(attachmentProblem(file('a.pdf', 'application/pdf', MAX_ATTACHMENT_BYTES), 0)).toBeNull()
    expect(attachmentProblem(file('a.pdf', 'application/pdf', MAX_ATTACHMENT_BYTES + 1), 0)).toBe('too-big')
    expect(attachmentProblem(file('a.pdf', 'application/pdf', 0), 0)).toBe('empty')
  })

  it('refuses an eleventh file', () => {
    expect(MAX_ATTACHMENTS).toBe(10)
    expect(attachmentProblem(file('a.pdf', 'application/pdf'), 9)).toBeNull()
    expect(attachmentProblem(file('a.pdf', 'application/pdf'), 10)).toBe('full')
  })

  it('works out the type from the name when the browser gives none (some phones)', () => {
    expect(attachmentContentType(file('Contrato.PDF', ''))).toBe('application/pdf')
    expect(attachmentContentType(file('foto.jpeg', ''))).toBe('image/jpeg')
    expect(attachmentContentType(file('foto.heic', ''))).toBe('image/heic')
    expect(attachmentContentType(file('carta.docx', ''))).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    expect(attachmentContentType(file('raro.xyz', ''))).toBeNull()
  })
})

describe('the stored file name', () => {
  it('is time-stamped and reduced to safe characters, so two uploads never collide', () => {
    expect(attachmentStorageName('Papeles de la LLC (firmar).pdf', 1765500000000)).toBe(
      '1765500000000-Papeles_de_la_LLC__firmar_.pdf',
    )
  })

  it('drops accents and path tricks', () => {
    expect(attachmentStorageName('Constitución ñ.pdf', 1)).toBe('1-Constitucion_n.pdf')
    expect(attachmentStorageName('../../secreto.pdf', 1)).toBe('1-____secreto.pdf')
  })

  it('starts with the uploader\'s uid when given (the rules let only that uid upload there)', () => {
    expect(attachmentStorageName('a.pdf', 5, 'AbC123')).toBe('AbC123-5-a.pdf')
    const long = attachmentStorageName(`${'a'.repeat(300)}.pdf`, 1765500000000, 'x'.repeat(28))
    expect(long.length).toBeLessThanOrEqual(140)
    expect(long.endsWith('.pdf')).toBe(true)
  })

  it('stays within the 140-character limit the storage rules enforce', () => {
    const name = attachmentStorageName(`${'a'.repeat(300)}.pdf`, 1765500000000)
    expect(name.length).toBeLessThanOrEqual(140)
    expect(name.endsWith('.pdf')).toBe(true)
    expect(name).toMatch(/^[A-Za-z0-9._-]+$/)
  })
})

describe('addAttachment', () => {
  it('uploads to the task folder in Firebase Storage, then appends one entry to the task', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1765500000000)
    const f = file('Papeles LLC.pdf', 'application/pdf', 4096)

    const entry = await teamTaskService.addAttachment('task1', f, 'admin@oqupa.com', 0)

    expect(refMock).toHaveBeenCalledWith({ __storage: true }, 'teamTaskFiles/task1/U1-1765500000000-Papeles_LLC.pdf')
    expect(uploadBytesMock).toHaveBeenCalledWith(
      { fullPath: 'teamTaskFiles/task1/U1-1765500000000-Papeles_LLC.pdf' },
      f,
      { contentType: 'application/pdf' },
    )
    expect(entry).toMatchObject({
      name: 'Papeles LLC.pdf',
      path: 'teamTaskFiles/task1/U1-1765500000000-Papeles_LLC.pdf',
      size: 4096,
      contentType: 'application/pdf',
      addedByEmail: 'admin@oqupa.com',
    })
    // Entry first, upload second: the task is locked (rules) before the file
    // exists, so nobody can take the task over while a file sits on it.
    expect(updateDocMock.mock.invocationCallOrder[0]!).toBeLessThan(uploadBytesMock.mock.invocationCallOrder[0]!)
    const [ref, patch] = updateDocMock.mock.calls[0]!
    expect(ref).toEqual({ path: 'teamTasks/task1' })
    expect(Object.keys(patch as object)).toEqual(['attachments'])
    expect(arrayUnionMock).toHaveBeenCalledTimes(1)
    expect(arrayUnionMock.mock.calls[0]).toHaveLength(1)
    vi.restoreAllMocks()
  })

  it('never uploads a file the rules would refuse', async () => {
    await expect(
      teamTaskService.addAttachment('task1', file('a.html', 'text/html'), 'admin@oqupa.com', 0),
    ).rejects.toEqual(new AttachmentError('wrong-type'))
    await expect(
      teamTaskService.addAttachment('task1', file('a.pdf', 'application/pdf'), 'admin@oqupa.com', 10),
    ).rejects.toEqual(new AttachmentError('full'))
    expect(uploadBytesMock).not.toHaveBeenCalled()
    expect(updateDocMock).not.toHaveBeenCalled()
  })

  it('never uploads when the task refuses the entry (e.g. it already has 10 files)', async () => {
    updateDocMock.mockRejectedValueOnce(new Error('permission-denied'))
    await expect(
      teamTaskService.addAttachment('task1', file('a.pdf', 'application/pdf'), 'admin@oqupa.com', 0),
    ).rejects.toThrow('permission-denied')
    expect(uploadBytesMock).not.toHaveBeenCalled()
  })

  it('reports a failed upload after the entry was written', async () => {
    uploadBytesMock.mockRejectedValueOnce(new Error('storage/unauthorized'))
    await expect(
      teamTaskService.addAttachment('task1', file('a.pdf', 'application/pdf'), 'admin@oqupa.com', 0),
    ).rejects.toThrow('storage/unauthorized')
    expect(updateDocMock).toHaveBeenCalledTimes(1)
  })
})

describe('fetchAttachment', () => {
  it('downloads through the signed-in SDK (rules-checked), not a public link', async () => {
    const blob = await teamTaskService.fetchAttachment('task1', {
      name: 'a.pdf', path: 'teamTaskFiles/task1/1-a.pdf', size: 4, contentType: 'application/pdf',
      addedAt: new Date(), addedByEmail: 'admin@oqupa.com',
    })
    expect(getBlobMock).toHaveBeenCalledWith({ fullPath: 'teamTaskFiles/task1/1-a.pdf' })
    expect(blob).toBeInstanceOf(Blob)
  })

  it('refuses an entry that points outside this task’s folder', async () => {
    await expect(
      teamTaskService.fetchAttachment('task1', {
        name: 'a.pdf', path: 'teamTaskFiles/other/1-a.pdf', size: 4, contentType: 'application/pdf',
        addedAt: new Date(), addedByEmail: 'x@y.z',
      }),
    ).rejects.toBeInstanceOf(AttachmentError)
    expect(getBlobMock).not.toHaveBeenCalled()
  })
})

describe('reading attachments from the task document', () => {
  it('maps entries and drops malformed ones', () => {
    const onChange = vi.fn()
    teamTaskService.subscribe('dev', onChange, vi.fn())
    const cb = onSnapshotMock.mock.calls[onSnapshotMock.mock.calls.length - 1]![1] as (s: unknown) => void
    const when = new Date('2026-12-12T15:00:00Z')
    cb({
      docs: [{
        id: 't1',
        data: () => ({
          title: 'Firmar', team: 'dev', assigneeEmail: 'admin@oqupa.com', createdByEmail: 'admin@oqupa.com',
          attachments: [
            { name: 'a.pdf', path: 'teamTaskFiles/t1/1-a.pdf', size: 10, contentType: 'application/pdf',
              addedAt: { toDate: () => when }, addedByEmail: 'admin@oqupa.com' },
            { name: 42 },
            null,
          ],
        }),
      }],
    })
    const [task] = onChange.mock.calls[0]![0]
    expect(task.attachments).toEqual([{
      name: 'a.pdf', path: 'teamTaskFiles/t1/1-a.pdf', size: 10, contentType: 'application/pdf',
      addedAt: when, addedByEmail: 'admin@oqupa.com',
    }])
  })

  it('a task without the field has an empty list', () => {
    const onChange = vi.fn()
    teamTaskService.subscribe('dev', onChange, vi.fn())
    const cb = onSnapshotMock.mock.calls[onSnapshotMock.mock.calls.length - 1]![1] as (s: unknown) => void
    cb({ docs: [{ id: 't1', data: () => ({ title: 'x', team: 'dev' }) }] })
    expect(onChange.mock.calls[0]![0][0].attachments).toEqual([])
  })
})

describe('who may open a task’s files (mirrors storage.rules)', () => {
  const task = { assigneeEmail: 'sarahwalkerdev@gmail.com', createdByEmail: 'kennethtquintana@gmail.com' }
  it('the assignee, the creator and admin@', () => {
    expect(canOpenAttachments(task, 'sarahwalkerdev@gmail.com')).toBe(true)
    expect(canOpenAttachments(task, 'kennethtquintana@gmail.com')).toBe(true)
    expect(canOpenAttachments(task, 'admin@oqupa.com')).toBe(true)
  })
  it('nobody else', () => {
    expect(canOpenAttachments(task, 'samuelsotointernational@gmail.com')).toBe(false)
    expect(canOpenAttachments(task, null)).toBe(false)
    expect(canOpenAttachments({ assigneeEmail: null, createdByEmail: '' }, '')).toBe(false)
  })
})
