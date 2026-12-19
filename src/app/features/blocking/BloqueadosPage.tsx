// BLK-01 (ADR-099 #4) — Ajustes · Usuarios bloqueados: C66 w-x-blocked and
// C67 w-x-blocked-empty. The same list as the app's (users/{uid}/blockedOwners);
// DESBLOQUEAR brings that person's listings back on the website and the app.
//
// Behind `accountBlocks` (and `webAccount`, which owns Ajustes): off, this
// address goes back to Ajustes.
import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Ban } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import EmptyState from '@/app/components/ui/EmptyState'
import { profilePhoto } from '@/lib/imageUrl'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useWebAccountState } from '@/app/features/entrar/webAccount'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import { ACCOUNT_BLOCKS_SWITCH, useBlockedOwners, type BlockedOwner } from './blockedOwnersStore'
import { blockedOwnersService } from './blockedOwnersService'

export const BLOQUEADOS_PATH = '/ajustes/bloqueados'

/** The words, as drawn (C66, C67) and approved (Jerson, 2026-12-19). */
export const BLOQUEADOS_WORDS = {
  line: 'No ves sus propiedades en oqupa.com ni en la app.',
  unnamed: 'Anunciante',
  unblock: 'DESBLOQUEAR',
  unblocked: 'Usuario desbloqueado',
  unblockFailed: 'No pudimos desbloquear a este usuario. Vuelve a intentarlo.',
  emptyTitle: 'No has bloqueado a nadie',
  emptyLine: 'Si bloqueas a alguien desde una propiedad, aquí puedes desbloquearlo.',
  failed: 'Sin conexión. Revisa tu internet y vuelve a intentarlo.',
} as const

const W = BLOQUEADOS_WORDS

function nameOf(o: BlockedOwner): string {
  return o.name?.trim() || W.unnamed
}

export default function BloqueadosPage() {
  const web = useWebAccountState()
  const on = useCapabilitySwitchState(ACCOUNT_BLOCKS_SWITCH)
  const { firebaseUser, user, isInitialized, isLoading } = useAuthStore()
  const location = useLocation()
  const blocks = useBlockedOwners()
  const [working, setWorking] = useState<string | null>(null)

  if (web === false) return <Navigate to="/app/profile" replace />
  if (on === false) return <Navigate to="/ajustes" replace />
  if (web === 'loading' || on === 'loading' || !isInitialized || isLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  if (!user) return <Navigate to="/app/verify" replace />
  if (!firebaseUser.emailVerified || !user.name?.trim()) return <Navigate to="/app/verify" replace />

  const uid = firebaseUser.uid

  async function unblock(o: BlockedOwner) {
    if (working) return
    setWorking(o.ownerId)
    try {
      await blockedOwnersService.unblock(uid, o.ownerId)
      toast.success(W.unblocked)
    } catch {
      toast.error(W.unblockFailed)
    } finally {
      setWorking(null)
    }
  }

  const mine = blocks.uid === uid
  const owners = mine ? [...blocks.owners].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'es')) : []

  let body
  if (mine && blocks.failed) {
    body = (
      <div className="w-full max-w-[640px] rounded-2xl bg-white px-6 py-16 shadow-card">
        <EmptyState icon="offline" tone="muted" title={W.failed} />
      </div>
    )
  } else if (!mine || !blocks.ready) {
    body = <div className="flex min-h-[30vh] items-center justify-center"><Spinner size="lg" /></div>
  } else if (owners.length === 0) {
    body = (
      <div className="w-full max-w-[640px] rounded-2xl bg-white px-6 py-16 shadow-card">
        <EmptyState icon={<Ban className="h-[26px] w-[26px]" strokeWidth={2} />} title={W.emptyTitle} line={W.emptyLine} />
      </div>
    )
  } else {
    body = (
      <>
        <p className="font-sans text-sm text-ink-secondary">{W.line}</p>
        <ul className="mt-3 w-full max-w-[640px] divide-y divide-border rounded-2xl bg-white shadow-card">
          {owners.map((o) => {
            const name = nameOf(o)
            return (
              <li key={o.ownerId} className="flex min-h-[64px] items-center gap-3 px-4 py-3 sm:px-5">
                <Avatar name={name} photoUrl={o.photoKey ? profilePhoto(o.photoKey) : undefined} size={40} />
                <span className="line-clamp-2 min-w-0 flex-1 break-words font-sans text-[15px] font-medium text-ink">{name}</span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Desbloquear a ${name}`}
                  disabled={working !== null && working !== o.ownerId}
                  isLoading={working === o.ownerId}
                  onClick={() => void unblock(o)}
                  className="shrink-0"
                >
                  {W.unblock}
                </Button>
              </li>
            )
          })}
        </ul>
      </>
    )
  }

  return <AjustesShell activeTo={BLOQUEADOS_PATH}>{body}</AjustesShell>
}
