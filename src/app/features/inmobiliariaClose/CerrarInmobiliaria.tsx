// PLN-03 — «Cerrar Tangarará» under «Tu lugar en Tangarará» (Mi perfil), for
// the inmobiliaria's titular. Concept F69 w-close-confirm (the last member:
// what closing does), F70 w-close-others (others in the team: no close, IR A
// EQUIPO). Behind `commandGateway` + `inmobiliarias` + `inmobiliariaClose`.
//
// What the window shows is read when it opens (the team, its listings, its
// page address); the server decides again (PLN-00) and its «others in the
// team» refusal turns the window into F70. On success Mis propiedades opens
// with F71 (CerradaDialog), from the server's own answer.
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { House, IdCard, Link2Off, RotateCcw, type LucideIcon } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { useAuthStore } from '@/stores/authStore'
import { listCompanyListings } from '@/app/features/negocio/services/negocioService'
import { newIdempotencyKey, readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { closeInmobiliaria, readPageSlug } from './closeService'
import { CLOSED_STATE_KEY, useCloseOn } from './closeSwitches'
import { listingsBackLine, othersLine, pageLine, profileLine, reopenDayWords, reopenLine, reopenUntilOf } from './closeWords'

interface Props {
  inmId: string
  inmName: string
  titular: boolean
}

type View =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'others'; people: number | null }
  | { kind: 'confirm'; listings: number | null; slug: string | null }

export default function CerrarInmobiliaria(props: Props) {
  const on = useCloseOn()
  if (!on || !props.titular) return null
  return <Cerrar {...props} />
}

function Cerrar({ inmId, inmName }: Props) {
  const navigate = useNavigate()
  const verified = useAuthStore((s: { user: { isVerifiedRealtor?: boolean } | null }) => !!s.user?.isVerifiedRealtor)
  const [view, setView] = useState<View>({ kind: 'none' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Kept until answered: a retry after a lost answer is the same command.
  const key = useRef<string | null>(null)
  const lost = useRef(false)

  async function open() {
    setError(null)
    setView({ kind: 'loading' })
    const team = await readTeam(inmId)
    if (team.ok && team.team.members.length > 1) {
      setView({ kind: 'others', people: team.team.members.length })
      return
    }
    const [listed, slug] = await Promise.all([listCompanyListings(inmId), readPageSlug(inmId)])
    const listings = listed.ok && !listed.truncated ? listed.listings.length : null
    setView({ kind: 'confirm', listings, slug })
  }

  function cancel() {
    setView({ kind: 'none' })
    setError(null)
    // A lost answer may have closed it: read everything again.
    if (lost.current) window.location.assign('/app/profile')
  }

  async function close() {
    if (saving) return
    setSaving(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await closeInmobiliaria(inmId, key.current)
    setSaving(false)
    if (out.ok) {
      key.current = null
      lost.current = false
      navigate('/app/listings', {
        state: { [CLOSED_STATE_KEY]: { inmId, name: out.name || inmName, returned: out.returned, reopenUntilWords: out.reopenUntilWords } },
      })
      return
    }
    if (!out.thrown) key.current = null
    lost.current = out.thrown
    if (out.reason === 'not_last') {
      setView({ kind: 'others', people: null })
      return
    }
    setError(out.message)
  }

  const title = `Cerrar ${inmName}`
  const back = view.kind === 'confirm' ? listingsBackLine(view.listings) : null
  const lines: { icon: LucideIcon; text: ReactNode; key: string; quiet?: boolean }[] = view.kind === 'confirm' ? [
    ...(back ? [{ icon: House, key: 'house', text: <>{back.lead}<b className="font-medium">{back.count}</b>{back.rest}</> }] : []),
    { icon: Link2Off, key: 'page', text: pageLine(view.slug, inmName), quiet: true },
    { icon: IdCard, key: 'profile', text: profileLine(verified) },
    { icon: RotateCcw, key: 'reopen', text: reopenLine(reopenDayWords(reopenUntilOf(Date.now()))) },
  ] : []

  return (
    <>
      <Button variant="destructive" size="sm" className="mt-2" onClick={() => void open()} isLoading={view.kind === 'loading'}>
        {title}
      </Button>
      {view.kind === 'confirm' && (
        <ConfirmDialog
          open
          even
          title={title}
          subtitle={`Eres la única persona de ${inmName}`}
          confirmLabel={title}
          saving={saving}
          error={error}
          onCancel={cancel}
          onConfirm={() => void close()}
          extra={(
            <ul className="mt-1 flex flex-col gap-3">
              {lines.map(({ icon: Icon, text, key: k, quiet }) => (
                <li key={k} className="flex items-start gap-3">
                  <Icon aria-hidden="true" className={`mt-0.5 h-5 w-5 flex-none ${quiet ? 'text-ink-secondary' : 'text-secondary'}`} strokeWidth={2} />
                  <p className="text-[15.5px] leading-[22px] text-ink">{text}</p>
                </li>
              ))}
            </ul>
          )}
        />
      )}
      {view.kind === 'others' && (
        <ConfirmDialog
          open
          even
          tone="main"
          title={title}
          extra={(
            <div className="flex flex-col gap-2">
              <p className="text-base text-ink">{`Para cerrar ${inmName}, primero deben salir los demás del equipo.`}</p>
              <p className="text-[15px] leading-5 text-ink-secondary">{othersLine(view.people)}</p>
            </div>
          )}
          cancelLabel="Volver"
          confirmLabel="Ir a Equipo"
          onCancel={cancel}
          onConfirm={() => navigate('/app/inmobiliaria/equipo')}
        />
      )}
    </>
  )
}
