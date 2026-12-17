// PRO-13 — Soy asesor for an approved asesor (concept C74–C76; asesorStates.ts
// says which). One white card in the middle of the page, as drawn: a round
// icon, the serif title, one line, and the buttons.
//   C74 «Ya eres asesor en Oqupa»: his profile's address, VER MI PERFIL, IR A NEGOCIO.
//   C75 «{inmobiliaria} aún no tiene un lugar libre»: open until a day; LISTO and
//       «Retirar mi pedido» (membership.withdraw).
//   C76 «{inmobiliaria} no puede sumarte por ahora»: IR A NEGOCIO, BUSCAR OTRA
//       INMOBILIARIA.
// Left out on purpose:
//   - the email line «Te enviamos los detalles por correo» waits on Jerson's
//     question 6 (the server sends no such email yet);
//   - C75's card «Le avisamos a Raúl Chiroque · Él decide si te suma»:
//     membership.mine does not return the administrator's name or the logo.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Building2, Hourglass, UserCheck } from 'lucide-react'
import { Spinner } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import {
  dayMonth, newIdempotencyKey, readMine, withdrawRequest, type Mine,
} from '@/app/features/inmobiliaria/services/membershipService'
import { asesorPath, siteOrigin } from '@/app/features/companyPages/lib/publicPages'
import { DIRECTORY_AGENCIES } from '@/app/features/companyPages/components/ProfileStates'
import { asesorScreen, type AsesorScreen } from '../asesorStates'

const NEGOCIO = '/app'
const LOAD_TIMEOUT_MS = 10_000

const BTN = `inline-flex h-[52px] w-full items-center justify-center rounded-full px-[22px] font-sans text-sm font-bold uppercase tracking-[1px] transition-colors sm:w-auto ${FOCUS_RING}`
const MAIN = `${BTN} bg-secondary text-white hover:bg-green-d`
const OUTLINE = `${BTN} bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft`

interface Props {
  uid: string
  /** What the page shows for a state this screen does not draw (the page as before). */
  fallback: ReactNode
}

type Load = { state: 'loading' } | { state: 'ready'; mine: Mine | null; slug: string | null }

export default function AsesorHome({ uid, fallback }: Props) {
  const joinOn = useMembershipJoinOn()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A retry after a lost answer is the same command.
  const withdrawKey = useRef<string | null>(null)
  useSetPageMeta({ title: 'Soy asesor' })

  useEffect(() => {
    let alive = true
    setLoad({ state: 'loading' })
    const mineP = joinOn
      ? readMine(uid).then((out) => (out.ok ? out.mine : null)).catch(() => null)
      : Promise.resolve(null)
    // Loaded on demand: the profile read pulls in Firestore, which the page
    // does not need otherwise.
    const slugP = import('@/app/features/companyPages/services/publicPagesService')
      .then(({ publicPagesService }) => publicPagesService.getProfile(uid))
      .then((p) => p?.slug ?? null)
      .catch(() => null)
    // A read that hangs (offline) gives up after 10 s: «Ya eres asesor», no address.
    const timeout = new Promise<[null, null]>((resolve) => { setTimeout(() => resolve([null, null]), LOAD_TIMEOUT_MS) })
    void Promise.race([Promise.all([mineP, slugP]), timeout]).then(([mine, slug]) => {
      if (alive) setLoad({ state: 'ready', mine, slug })
    })
    return () => { alive = false }
  }, [uid, joinOn])

  if (load.state === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  const screen = asesorScreen(load.mine)
  if (screen.kind === 'legacy') return <>{fallback}</>

  async function withdraw() {
    if (busy) return
    setBusy(true)
    setError(null)
    withdrawKey.current ??= newIdempotencyKey()
    const out = await withdrawRequest(uid, withdrawKey.current)
    setBusy(false)
    if (out.ok || (!out.thrown && out.reason === 'not_requested')) {
      withdrawKey.current = null
      setLoad((l) => (l.state === 'ready' ? { ...l, mine: { member: null, request: null, closed: null } } : l))
    } else {
      if (!out.thrown) withdrawKey.current = null
      setError(out.message)
    }
  }

  return <AsesorScreenView screen={screen} slug={load.slug} busy={busy} error={error} onWithdraw={() => void withdraw()} />
}

/** One drawn screen, from its data only (the page above loads it). */
export function AsesorScreenView({ screen, slug, busy, error, onWithdraw }: {
  screen: Exclude<AsesorScreen, { kind: 'legacy' }>
  slug: string | null
  busy: boolean
  error: string | null
  onWithdraw: () => void
}) {
  if (screen.kind === 'noplace') {
    const until = screen.until !== null ? `Tu pedido sigue abierto hasta el ${dayMonth(screen.until)}.` : 'Tu pedido sigue abierto.'
    return (
      <Center
        icon={<Hourglass className="h-[38px] w-[38px]" strokeWidth={1.8} />}
        bubble="bg-yellow-soft text-ink"
        title={`${screen.inmName} aún no tiene un lugar libre`}
        line={`${until} Mientras tanto sigues como asesor independiente, y tus casas siguen a tu nombre.`}
      >
        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-left font-sans text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-error" />
            <span>{error}</span>
          </p>
        )}
        <Buttons>
          <Link to={NEGOCIO} className={MAIN}>Listo</Link>
          <button
            type="button"
            onClick={onWithdraw}
            disabled={busy}
            aria-busy={busy || undefined}
            className={`inline-flex h-[52px] w-full items-center justify-center rounded-full px-4 font-sans text-base font-medium text-error-strong transition-colors hover:bg-red-soft disabled:opacity-60 sm:w-auto ${FOCUS_RING}`}
          >
            Retirar mi pedido
          </button>
        </Buttons>
      </Center>
    )
  }

  if (screen.kind === 'closed') {
    return (
      <Center
        icon={<Building2 className="h-[38px] w-[38px]" strokeWidth={1.8} />}
        bubble="bg-surface-muted text-ink"
        title={`${screen.inmName} no puede sumarte por ahora`}
        line={`Tu pedido se cerró el ${dayMonth(screen.closedAt)}. Sigues como asesor independiente, con tu perfil, tus casas y tus calificaciones.`}
      >
        <Buttons>
          <Link to={NEGOCIO} className={MAIN}>Ir a Negocio</Link>
          <Link to={DIRECTORY_AGENCIES} className={OUTLINE}>Buscar otra inmobiliaria</Link>
        </Buttons>
      </Center>
    )
  }

  const address = slug ? `${siteOrigin().replace(/^https?:\/\//, '')}${asesorPath(slug)}` : null
  return (
    <Center
      icon={<UserCheck className="h-10 w-10" strokeWidth={2} />}
      bubble="bg-secondary text-white"
      title="Ya eres asesor en Oqupa"
      // Only a public profile (a slug; a review account's never parses) is «en el mapa».
      line={address ? `Tu perfil de asesor ya está en el mapa de Piura: ${address}.` : null}
    >
      <Buttons>
        <Link to={slug ? asesorPath(slug) : '/app/profile'} className={MAIN}>Ver mi perfil</Link>
        <Link to={NEGOCIO} className={OUTLINE}>Ir a Negocio</Link>
      </Buttons>
    </Center>
  )
}

function Center({ icon, bubble, title, line, children }: {
  icon: ReactNode
  bubble: string
  title: string
  line: string | null
  children: ReactNode
}) {
  return (
    <div className="flex justify-center px-4 pt-10 pb-16 sm:px-6 md:min-h-[70vh] md:items-center md:pt-8">
      <div className="flex w-full max-w-[620px] flex-col items-center gap-3 rounded-card bg-white px-6 py-9 text-center shadow-card sm:px-12 sm:py-11">
        <span aria-hidden="true" className={`mb-1 flex size-[84px] items-center justify-center rounded-full ${bubble}`}>
          {icon}
        </span>
        <h1 className="font-serif text-[26px] font-normal leading-8 text-ink break-words [text-wrap:balance] sm:text-[30px] sm:leading-9">{title}</h1>
        {line && <p className="break-words font-sans text-base leading-6 text-ink-secondary [text-wrap:pretty]">{line}</p>}
        {children}
      </div>
    </div>
  )
}

function Buttons({ children }: { children: ReactNode }) {
  return <div className="mt-3 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:justify-center">{children}</div>
}
