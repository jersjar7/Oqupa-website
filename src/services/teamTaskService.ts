import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  arrayUnion,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore'
import { ref, uploadBytes, getBlob } from 'firebase/storage'
import { auth, db, storage } from '@/lib/firebase'
import type { TaskAttachment, TaskPriority, TeamTask } from '@/types/teamTask'
import type { TeamId } from '@/app/features/team/teamRoster'
import {
  MAX_ATTACHMENT_NAME,
  attachmentContentType,
  attachmentProblem,
  attachmentStorageName,
  parseAttachments,
  type AttachmentProblem,
} from '@/app/features/team/taskAttachments'

export {
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  attachmentContentType,
  attachmentProblem,
  attachmentStorageName,
  canOpenAttachments,
} from '@/app/features/team/taskAttachments'

/** A file refused before upload, or an entry that points somewhere it shouldn't. */
export class AttachmentError extends Error {
  constructor(public readonly problem: AttachmentProblem | 'bad-path') {
    super(problem)
    this.name = 'AttachmentError'
  }
}

/** Private files for Equipo tasks. Never the public R2 image CDN. */
const FILES_ROOT = 'teamTaskFiles'

const COLLECTION = 'teamTasks'

function tasksCol() {
  return collection(db, COLLECTION)
}

function taskRef(taskId: string) {
  return doc(db, COLLECTION, taskId)
}

/** Firestore Timestamp | null → Date | null, tolerant of pending server writes. */
function toDate(raw: unknown): Date | null {
  if (raw && typeof raw === 'object' && 'toDate' in raw) {
    return (raw as { toDate: () => Date }).toDate()
  }
  return null
}

function docToTask(id: string, data: Record<string, unknown>): TeamTask {
  return {
    id,
    title: String(data['title'] ?? ''),
    team: (data['team'] as TeamId) ?? 'dev',
    assigneeEmail: (data['assigneeEmail'] as string | null) ?? null,
    // An optimistic local snapshot fires before the server stamps createdAt.
    // Fall back to "now" so a just-added task still sorts to the top instead of
    // jumping position a moment later.
    createdAt: toDate(data['createdAt']) ?? new Date(),
    claimedAt: toDate(data['claimedAt']),
    doneAt: toDate(data['doneAt']),
    createdByEmail: String(data['createdByEmail'] ?? ''),
    priority: (data['priority'] as TaskPriority | undefined) ?? undefined,
    description: typeof data['description'] === 'string' ? data['description'] : undefined,
    attachments: parseAttachments(data['attachments']),
  }
}

export const teamTaskService = {
  /**
   * Live subscription to one board. Realtime rather than a one-shot read so
   * teammates see each other claim and finish work without refreshing.
   */
  subscribe(
    team: TeamId,
    onChange: (tasks: TeamTask[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe {
    const q = query(
      tasksCol(),
      where('team', '==', team),
      orderBy('createdAt', 'desc'),
    )
    return onSnapshot(
      q,
      (snap) => onChange(snap.docs.map((d) => docToTask(d.id, d.data()))),
      onError,
    )
  },

  /**
   * Create a task. Passing `assigneeEmail` drops it straight into that
   * person's column (for work that was never on the shared list); passing null
   * adds it to the shared TO DO container.
   */
  async create(params: {
    title: string
    team: TeamId
    assigneeEmail: string | null
    createdByEmail: string
    priority?: TaskPriority
  }): Promise<void> {
    await addDoc(tasksCol(), {
      title: params.title,
      team: params.team,
      assigneeEmail: params.assigneeEmail,
      createdAt: serverTimestamp(),
      claimedAt: params.assigneeEmail ? serverTimestamp() : null,
      doneAt: null,
      createdByEmail: params.createdByEmail,
      ...(params.priority ? { priority: params.priority } : {}),
    })
  },

  /** Move a task into someone's column (or back to TO DO with null). */
  async assign(taskId: string, assigneeEmail: string | null): Promise<void> {
    await updateDoc(taskRef(taskId), {
      assigneeEmail,
      claimedAt: assigneeEmail ? serverTimestamp() : null,
      // Sending an item back to the shared list also reopens it — an unclaimed
      // task that still carried a done stamp would render as finished work
      // owned by nobody.
      ...(assigneeEmail ? {} : { doneAt: null }),
    })
  },

  /** Mark finished (stamps doneAt) or reopen (clears it). */
  async setDone(taskId: string, done: boolean): Promise<void> {
    await updateDoc(taskRef(taskId), {
      doneAt: done ? serverTimestamp() : null,
    })
  },

  async rename(taskId: string, title: string): Promise<void> {
    await updateDoc(taskRef(taskId), { title })
  },

  async setPriority(taskId: string, priority: TaskPriority): Promise<void> {
    await updateDoc(taskRef(taskId), { priority })
  },

  /** The longer explanation under a title; empty clears it. */
  async setDescription(taskId: string, description: string): Promise<void> {
    await updateDoc(taskRef(taskId), { description })
  },

  async remove(taskId: string): Promise<void> {
    await deleteDoc(taskRef(taskId))
  },

  /**
   * Attach one file: append its entry to the task, THEN upload it to
   * teamTaskFiles/{taskId}/ in Firebase Storage. Entry first on purpose
   * (security review 2026-12-12): the moment a task lists a file, the rules
   * lock who may reassign or delete it, so a file never sits in Storage on a
   * task that anyone could take over. If the upload then fails, the entry is
   * left pointing at nothing and opening it says "El archivo ya no existe".
   * The rules allow exactly one new entry per write and never a removal.
   */
  async addAttachment(
    taskId: string,
    file: File,
    addedByEmail: string,
    existingCount: number,
  ): Promise<TaskAttachment> {
    const problem = attachmentProblem(file, existingCount)
    if (problem) throw new AttachmentError(problem)
    const contentType = attachmentContentType(file)!
    const uid = auth.currentUser?.uid
    if (!uid) throw new Error('not signed in')
    const path = `${FILES_ROOT}/${taskId}/${attachmentStorageName(file.name, Date.now(), uid)}`

    const addedAt = new Date()
    const entry = {
      name: file.name.slice(0, MAX_ATTACHMENT_NAME),
      path,
      size: file.size,
      contentType,
      addedAt: Timestamp.fromDate(addedAt),
      addedByEmail,
    }
    await updateDoc(taskRef(taskId), { attachments: arrayUnion(entry) })
    await uploadBytes(ref(storage, path), file, { contentType })
    return { ...entry, addedAt }
  },

  /**
   * Download one file through the signed-in SDK. Storage checks the rules on
   * every call (assignee, creator or admin@ only), and nothing public or
   * long-lived is created: the caller turns the bytes into a link that exists
   * only in this browser tab.
   */
  async fetchAttachment(taskId: string, attachment: TaskAttachment): Promise<Blob> {
    if (!attachment.path.startsWith(`${FILES_ROOT}/${taskId}/`) || attachment.path.includes('..')) {
      throw new AttachmentError('bad-path')
    }
    return getBlob(ref(storage, attachment.path))
  },
}
