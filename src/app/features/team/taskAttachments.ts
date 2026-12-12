/**
 * Rules for files attached to Equipo board tasks (Jerson, 2026-12-12).
 *
 * Every limit here is ALSO enforced by the server: storage.rules
 * (teamTaskFiles/) and firestore.rules (teamTaskAttachmentValid) in
 * Oqupa-Platform. These copies exist so the board refuses a file in Spanish
 * before uploading it, instead of failing with a permissions error. Change
 * both sides together; Oqupa-Platform/scripts/team-task-with-files.mjs keeps a
 * third copy for Claude's uploads.
 */
import type { TaskAttachment, TeamTask } from '@/types/teamTask'

export const MAX_ATTACHMENTS = 10
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
export const MAX_ATTACHMENT_NAME = 200
/** Storage rules accept file names of 1–140 safe characters. */
const MAX_STORAGE_NAME = 140

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** Extension → type. Also the allowlist: nothing outside it can be attached. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  gif: 'image/gif',
  doc: 'application/msword',
  docx: DOCX,
}

export const ATTACHMENT_TYPES: readonly string[] = [...new Set(Object.values(TYPE_BY_EXTENSION))]

/** What the file picker offers. image/* lets an iPhone choose from Photos. */
export const ATTACHMENT_ACCEPT = [
  'application/pdf', 'image/*', 'application/msword', DOCX, '.pdf', '.doc', '.docx', '.heic',
].join(',')

/**
 * Types a browser may show in a tab. Everything else (Word, HEIC, which most
 * browsers can't show) is downloaded under its own name instead. SVG and HTML
 * are never here: opened from our own address they could run script.
 */
export const INLINE_TYPES: readonly string[] = [
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif',
]

export type AttachmentProblem = 'too-big' | 'wrong-type' | 'full' | 'empty'

/** The type to store, from the browser's answer or else the file name. Null if not allowed. */
export function attachmentContentType(file: Pick<File, 'name' | 'type'>): string | null {
  if (file.type && ATTACHMENT_TYPES.includes(file.type)) return file.type
  if (file.type && file.type !== 'application/octet-stream') return null
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return TYPE_BY_EXTENSION[ext] ?? null
}

/** Why a file can't be attached, or null when it can. */
export function attachmentProblem(file: Pick<File, 'name' | 'type' | 'size'>, existingCount: number): AttachmentProblem | null {
  if (existingCount >= MAX_ATTACHMENTS) return 'full'
  if (!attachmentContentType(file)) return 'wrong-type'
  if (file.size <= 0) return 'empty'
  if (file.size > MAX_ATTACHMENT_BYTES) return 'too-big'
  return null
}

export const ATTACHMENT_PROBLEM_TEXT: Record<AttachmentProblem, string> = {
  'too-big': 'El archivo pesa más de 20 MB.',
  'wrong-type': 'Solo se pueden adjuntar PDF, fotos o documentos de Word.',
  full: 'Máximo 10 archivos por tarea.',
  empty: 'El archivo está vacío.',
}

/**
 * The object name in Storage: the uploader's uid, a timestamp (two uploads
 * never collide, and an existing file can never be overwritten — the rules
 * refuse that anyway) and the chosen name reduced to safe characters. The uid
 * comes first because the rules let only that uid put bytes at the name, so
 * nobody can fill another person's entry with their own file. The real name
 * is kept in the task document for display.
 */
export function attachmentStorageName(name: string, now: number, uid = ''): string {
  const safe = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
  const prefix = uid ? `${uid}-${now}-` : `${now}-`
  const room = MAX_STORAGE_NAME - prefix.length
  if (safe.length <= room) return prefix + (safe || 'archivo')
  const dot = safe.lastIndexOf('.')
  const ext = dot > 0 && safe.length - dot <= 10 ? safe.slice(dot) : ''
  return prefix + safe.slice(0, room - ext.length) + ext
}

/** Mirrors storage.rules: the assignee, the creator and admin@ may open a task's files. */
export function canOpenAttachments(
  task: Pick<TeamTask, 'assigneeEmail' | 'createdByEmail'>,
  email: string | null | undefined,
): boolean {
  if (!email) return false
  const me = email.toLowerCase()
  return me === 'admin@oqupa.com' || me === task.assigneeEmail || me === task.createdByEmail
}

/** "850 KB", "1,2 MB" — Spanish decimal comma. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** "1 archivo" / "3 archivos". */
export function filesLabel(count: number): string {
  return count === 1 ? '1 archivo' : `${count} archivos`
}

/** Keeps only well-formed entries from a task document. */
export function parseAttachments(raw: unknown): TaskAttachment[] {
  if (!Array.isArray(raw)) return []
  const out: TaskAttachment[] = []
  for (const a of raw) {
    if (!a || typeof a !== 'object') continue
    const r = a as Record<string, unknown>
    if (typeof r['name'] !== 'string' || typeof r['path'] !== 'string') continue
    const at = r['addedAt']
    out.push({
      name: r['name'],
      path: r['path'],
      size: typeof r['size'] === 'number' ? r['size'] : 0,
      contentType: typeof r['contentType'] === 'string' ? r['contentType'] : '',
      addedAt: at && typeof at === 'object' && 'toDate' in at ? (at as { toDate: () => Date }).toDate() : new Date(0),
      addedByEmail: typeof r['addedByEmail'] === 'string' ? r['addedByEmail'] : '',
    })
  }
  return out
}
