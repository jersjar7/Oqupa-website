// ACC-05 — oqupa.com/invitacion/<token>, the link an inmobiliaria's admin
// sends from her own WhatsApp (concept agentjoin A-H9, invitelink A-H10).
// One link, every situation answered: signed out, not yet verified, another
// phone, already a member, closed or expired, and the open invitation with
// ACEPTAR. Accepting makes her a member at once — the invitation was the
// inmobiliaria's yes. The server decides each state; this only shows it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { setReturnUrl } from '@/lib/utils'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import Button from '@/app/components/ui/Button'
import Card from '@/app/components/ui/Card'
import { Spinner } from '@/app/components/ui'
import Avatar from '@/app/components/ui/Avatar'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
import { profilePhoto } from '@/lib/imageUrl'
import {
  Ban, Building2, CalendarX, Check, CircleCheck, CircleX, Handshake, House, IdCard, Link2Off, LogOut, MailOpen,
  MessageCircle, Phone, ShieldCheck, Sparkles, Star, Users, type LucideIcon,
} from 'lucide-react'
import { useMembershipJoinState } from '../inmobiliariaSwitches'
import {
  FAILED, acceptInvitation, dayMonth, newIdempotencyKey, readInvitation, type Invitation,
} from '../services/membershipService'
import { inviteLines } from '../lib/inviteWords'

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

type View =
  | { kind: 'loading' }
  | { kind: 'message'; title: string; text: string; icon: StateIcon }
  | { kind: 'ready'; inv: Invitation; error: string | null; sending: boolean }
  | { kind: 'joined'; name: string }
  | { kind: 'reverify' }

function roleWords(inv: Pick<Invitation, 'role' | 'attends'>): string {
  if (inv.role === 'asesor') return 'asesor'
  return inv.attends ? 'administrador que atiende' : 'administrador'
}

type StateIcon = 'phone' | 'expired' | 'used' | 'closed' | 'member' | 'building' | 'people' | 'missing' | 'verify' | 'error'

/** Each case's drawn icon (w-invite-states). */
const STATE_ICONS: Record<StateIcon, LucideIcon> = {
  phone: Phone, expired: CalendarX, used: CircleCheck, closed: Ban, member: CircleCheck,
  building: Building2, people: Users, missing: Link2Off, verify: ShieldCheck, error: CircleX,
}

/** What the viewer sees instead of ACEPTAR, per the server's answer. */
function blocked(inv: Invitation): { title: string; text: string; icon: StateIcon } | null {
  if (inv.state === 'used') return { icon: 'used', title: 'Esta invitación ya se usó', text: 'Si eres tú, ya eres parte de la inmobiliaria.' }
  if (inv.state === 'cancelled') return { icon: 'closed', title: 'Esta invitación ya no está abierta', text: `Pide una nueva a ${inv.inmName || 'la inmobiliaria'}.` }
  if (inv.state === 'expired') return { icon: 'expired', title: 'Esta invitación venció', text: 'Pide una nueva a quien te invitó.' }
  switch (inv.viewer) {
    case 'wrong_phone':
      return {
        icon: 'phone',
        title: 'Esta invitación es para otro celular',
        text: `Es para el número ${inv.maskedPhone}. Entra con la cuenta de ese número, o pide una invitación para el tuyo.`,
      }
    case 'member_here':
      return { icon: 'member', title: `Ya eres parte de ${inv.inmName}`, text: 'No tienes que hacer nada más.' }
    case 'member_elsewhere':
      return {
        icon: 'building',
        title: 'Ya eres parte de otra inmobiliaria',
        text: `Eres parte de ${inv.memberOf || 'otra inmobiliaria'}. Para unirte a ${inv.inmName}, primero sal de la tuya.`,
      }
    case 'not_joinable':
    case 'plan_paused':
      return { icon: 'people', title: `${inv.inmName} no puede sumar personas por ahora`, text: 'Avísale a quien te invitó.' }
    default:
      return null
  }
}

const LINE_ICONS: Record<string, LucideIcon> = {
  profile: IdCard, star: Star, chat: MessageCircle, house: House, exit: LogOut, handshake: Handshake, boost: Sparkles, cancel: CircleX,
}

const TITLE = 'font-serif text-[28px] font-normal leading-9 text-ink'
const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

/** A state's icon, in green, at the top of the card. */
function TopIcon({ icon }: { icon: StateIcon | 'envelope' }) {
  const Icon = icon === 'envelope' ? MailOpen : STATE_ICONS[icon]
  return <Icon data-icon={icon} aria-hidden="true" className="h-7 w-7 text-secondary" strokeWidth={1.75} />
}

export default function InvitacionPage() {
  const { token = '' } = useParams()
  // The address is a key: Google Analytics and Meta stay off for the rest of
  // this page load, also when she arrived here from another page of the site
  // (hostile review r3). One way, as on the owner report.
  useLayoutEffect(() => { setPrivatePage(true) }, [])
  const navigate = useNavigate()
  const on = useMembershipJoinState()
  const { firebaseUser, user, isLoading, isInitialized } = useAuthStore()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const acceptKey = useRef<string | null>(null)
  const here = `/invitacion/${token}`
  const valid = TOKEN_RE.test(token)
  const ready = isInitialized && !isLoading
  const uid = firebaseUser?.uid ?? null
  const needsPipeline = !!firebaseUser && (!firebaseUser.emailVerified || !user?.name || !user?.isPhoneVerified)

  useEffect(() => {
    if (on !== true || !ready || !uid || needsPipeline || !valid) return
    let live = true
    void readInvitation(uid, token).then((out) => {
      if (!live) return
      if (out.ok && out.invitation.viewer === 'phone_required' && out.invitation.state === 'open') {
        // Her sign-in carries no phone (the profile can say otherwise): the
        // server reads the sign-in, so she verifies it again (review r2 #3).
        setView({ kind: 'reverify' })
      } else if (out.ok) setView({ kind: 'ready', inv: out.invitation, error: null, sending: false })
      else if (out.reason === 'phone_required') setView({ kind: 'reverify' })
      else if (out.code === 'not_found' || out.reason === 'invitation_missing') {
        setView({ kind: 'message', icon: 'missing', title: 'Esta invitación no existe', text: 'Revisa el enlace, o pide uno nuevo a quien te invitó.' })
      } else setView({ kind: 'message', icon: 'error', title: 'No pudimos abrir la invitación', text: out.message })
    })
    return () => { live = false }
  }, [on, ready, uid, needsPipeline, valid, token])

  if (on === 'loading' || !ready) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }
  if (on === false) return <Navigate to="/" replace />

  if (valid && firebaseUser && needsPipeline) {
    setReturnUrl(here)
    return <Navigate to="/app/verify" replace />
  }

  async function accept(inv: Invitation) {
    if (!uid) return
    setView({ kind: 'ready', inv, error: null, sending: true })
    acceptKey.current ??= newIdempotencyKey()
    const out = await acceptInvitation(uid, token, acceptKey.current)
    if (out.ok) {
      acceptKey.current = null
      setView({ kind: 'joined', name: out.name || inv.inmName })
      return
    }
    if (!out.thrown) acceptKey.current = null
    if (!out.thrown && out.reason === 'phone_required') return setView({ kind: 'reverify' })
    setView({ kind: 'ready', inv, error: out.message || FAILED, sending: false })
  }

  let content: React.ReactNode
  if (!valid) {
    content = (
      <>
        <TopIcon icon="missing" />
        <h1 className={TITLE}>Este enlace no es válido</h1>
        <p className="text-base text-ink">Revisa que lo copiaste completo, o pide uno nuevo a quien te invitó.</p>
      </>
    )
  } else if (!firebaseUser) {
    const go = (to: string) => {
      setReturnUrl(here)
      navigate(to)
    }
    content = (
      <>
        <TopIcon icon="envelope" />
        <div className="mt-6 flex flex-col gap-2">
          <p className={LABEL}>Invitación</p>
          <h1 className={TITLE}>Te invitaron a una inmobiliaria en Oqupa</h1>
        </div>
        <p className="text-base text-ink-secondary">
          Entra con la cuenta del celular al que llegó la invitación. Si aún no tienes cuenta, créala con ese número.
        </p>
        <div className="mt-1 flex flex-col gap-3">
          <Button variant="main" className="w-full" onClick={() => go('/app/login')}>Iniciar sesión</Button>
          <Button variant="outline" className="w-full" onClick={() => go('/app/register')}>Crear cuenta</Button>
        </div>
      </>
    )
  } else if (view.kind === 'loading') {
    content = <div className="flex justify-center py-6"><Spinner size="lg" /></div>
  } else if (view.kind === 'message') {
    content = (
      <>
        <TopIcon icon={view.icon} />
        <h1 className={TITLE}>{view.title}</h1>
        <p className="text-base text-ink">{view.text}</p>
      </>
    )
  } else if (view.kind === 'reverify') {
    content = (
      <>
        <TopIcon icon="verify" />
        <div className="flex flex-col gap-2">
          <p className={LABEL}>Invitación</p>
          <h1 className={TITLE}>Verifica tu celular</h1>
        </div>
        <p className="text-base text-ink">Para aceptar, confirma el número de tu cuenta con un código por SMS.</p>
        <Button
          variant="main"
          className="w-full"
          onClick={() => { setReturnUrl(here); navigate('/app/verify?reverify=phone') }}
        >
          Verificar mi celular
        </Button>
      </>
    )
  } else if (view.kind === 'joined') {
    content = (
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="flex h-[74px] w-[74px] items-center justify-center rounded-full bg-secondary">
          <Check data-icon="done" aria-hidden="true" className="h-9 w-9 text-white" strokeWidth={2.5} />
        </span>
        <div className="flex flex-col gap-2">
          <p className={LABEL}>Listo</p>
          <h1 className={`${TITLE} text-balance`}>Ya eres parte de {view.name}</h1>
        </div>
        <p className="text-base text-balance text-ink-secondary">Desde ahora tu perfil dice que trabajas en {view.name}.</p>
        <Button variant="main" className="w-full" onClick={() => navigate('/app/profile')}>Ir a mi perfil</Button>
      </div>
    )
  } else {
    const { inv } = view
    const stop = blocked(inv)
    content = stop ? (
      <>
        <TopIcon icon={stop.icon} />
        <h1 className={TITLE}>{stop.title}</h1>
        <p className="text-base text-ink">{stop.text}</p>
        <Button variant="outline" className="w-full" onClick={() => navigate('/app/profile')}>Ir a mi perfil</Button>
      </>
    ) : (
      <>
        <div className="flex items-center gap-3">
          <Avatar name={initialsName(inv.inmName)} photoUrl={inv.logoKey ? profilePhoto(inv.logoKey) : undefined} size={52} square className="font-serif! font-normal!" />
          <p className={LABEL}>Invitación</p>
        </div>
        <div className="flex flex-col gap-1">
          <h1 className={TITLE}>Únete a {inv.inmName}</h1>
          <p className="text-base text-ink">
            {inv.invitedBy ? `${inv.invitedBy} te invita` : 'Te invitan'} como {roleWords(inv)}.
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {inviteLines(inv).map(({ icon, text }) => {
            const Icon = LINE_ICONS[icon]!
            return (
              <li key={text} className="flex items-start gap-3 text-base text-ink">
                <Icon data-icon={icon} aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-secondary" strokeWidth={1.75} />
                <span>{text}</span>
              </li>
            )
          })}
        </ul>
        {inv.expiresAt !== null && (
          <p className="text-[15px] text-ink-secondary">La invitación vence el {dayMonth(inv.expiresAt)}.</p>
        )}
        {view.error && <p role="alert" className="text-base text-error-strong">{view.error}</p>}
        <Button variant="main" className="w-full" isLoading={view.sending} disabled={view.sending} onClick={() => void accept(inv)}>
          Aceptar
        </Button>
      </>
    )
  }

  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10">
      <Card className="flex w-full max-w-[460px] flex-col gap-4 sm:p-8">{content}</Card>
    </div>
  )
}
