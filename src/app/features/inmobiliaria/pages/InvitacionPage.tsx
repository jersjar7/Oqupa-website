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
import { useMembershipJoinState } from '../inmobiliariaSwitches'
import {
  FAILED, acceptInvitation, dayMonth, newIdempotencyKey, readInvitation, type Invitation,
} from '../services/membershipService'

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

type View =
  | { kind: 'loading' }
  | { kind: 'message'; title: string; text: string }
  | { kind: 'ready'; inv: Invitation; error: string | null; sending: boolean }
  | { kind: 'joined'; name: string }
  | { kind: 'reverify' }

function roleWords(inv: Pick<Invitation, 'role' | 'attends'>): string {
  if (inv.role === 'asesor') return 'asesor'
  return inv.attends ? 'administrador que atiende' : 'administrador'
}

/** What the viewer sees instead of ACEPTAR, per the server's answer. */
function blocked(inv: Invitation): { title: string; text: string } | null {
  if (inv.state === 'used') return { title: 'Esta invitación ya se usó', text: 'Si eres tú, ya eres parte de la inmobiliaria.' }
  if (inv.state === 'cancelled') return { title: 'Esta invitación ya no está abierta', text: `Pide una nueva a ${inv.inmName || 'la inmobiliaria'}.` }
  if (inv.state === 'expired') return { title: 'Esta invitación venció', text: 'Pide una nueva a quien te invitó.' }
  switch (inv.viewer) {
    case 'wrong_phone':
      return {
        title: 'Esta invitación es para otro celular',
        text: `Es para el número ${inv.maskedPhone}. Entra con la cuenta de ese número, o pide una invitación para el tuyo.`,
      }
    case 'member_here':
      return { title: `Ya eres parte de ${inv.inmName}`, text: 'No tienes que hacer nada más.' }
    case 'member_elsewhere':
      return {
        title: 'Ya eres parte de otra inmobiliaria',
        text: `Eres parte de ${inv.memberOf || 'otra inmobiliaria'}. Para unirte a ${inv.inmName}, primero sal de la tuya.`,
      }
    case 'not_joinable':
    case 'plan_paused':
      return { title: `${inv.inmName} no puede sumar personas por ahora`, text: 'Avísale a quien te invitó.' }
    default:
      return null
  }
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
        setView({ kind: 'message', title: 'Esta invitación no existe', text: 'Revisa el enlace, o pide uno nuevo a quien te invitó.' })
      } else setView({ kind: 'message', title: 'No pudimos abrir la invitación', text: out.message })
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
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">Este enlace no es válido</h1>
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
        <p className="font-sans text-sm font-medium uppercase text-ink">Invitación</p>
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">Te invitaron a una inmobiliaria en Oqupa</h1>
        <p className="text-base text-ink">
          Entra con la cuenta del celular al que llegó la invitación. Si aún no tienes cuenta, créala con ese número.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="main" className="w-full sm:w-auto" onClick={() => go('/app/login')}>Iniciar sesión</Button>
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => go('/app/register')}>Crear cuenta</Button>
        </div>
      </>
    )
  } else if (view.kind === 'loading') {
    content = <div className="flex justify-center py-6"><Spinner size="lg" /></div>
  } else if (view.kind === 'message') {
    content = (
      <>
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">{view.title}</h1>
        <p className="text-base text-ink">{view.text}</p>
      </>
    )
  } else if (view.kind === 'reverify') {
    content = (
      <>
        <p className="font-sans text-sm font-medium uppercase text-ink">Invitación</p>
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">Verifica tu celular</h1>
        <p className="text-base text-ink">Para aceptar, confirma el número de tu cuenta con un código por SMS.</p>
        <Button
          variant="main"
          className="w-full sm:w-auto"
          onClick={() => { setReturnUrl(here); navigate('/app/verify?reverify=phone') }}
        >
          Verificar mi celular
        </Button>
      </>
    )
  } else if (view.kind === 'joined') {
    content = (
      <>
        <p className="font-sans text-sm font-medium uppercase text-ink">Listo</p>
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">Ya eres parte de {view.name}</h1>
        <p className="text-base text-ink">Desde ahora tu perfil dice que trabajas en {view.name}.</p>
        <Button variant="main" className="w-full sm:w-auto" onClick={() => navigate('/app/profile')}>Ir a mi perfil</Button>
      </>
    )
  } else {
    const { inv } = view
    const stop = blocked(inv)
    content = stop ? (
      <>
        <p className="font-sans text-sm font-medium uppercase text-ink">Invitación</p>
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">{stop.title}</h1>
        <p className="text-base text-ink">{stop.text}</p>
        <Button variant="outline" className="w-full sm:w-auto" onClick={() => navigate('/app/profile')}>Ir a mi perfil</Button>
      </>
    ) : (
      <>
        <p className="font-sans text-sm font-medium uppercase text-ink">Invitación</p>
        <h1 className="font-serif text-[28px] font-normal leading-9 text-ink">Únete a {inv.inmName}</h1>
        <p className="text-base text-ink">
          {inv.invitedBy ? `${inv.invitedBy} te invita` : 'Te invitan'} como {roleWords(inv)}.
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-base text-ink">
          <li>Tu perfil dirá que trabajas en {inv.inmName}.</li>
          <li>Tu perfil y tus calificaciones siguen siendo tuyos.</li>
          {inv.attends && <li>Podrás atender a los compradores de {inv.inmName}.</li>}
          <li>Si pediste entrar a otra inmobiliaria, ese pedido se cancela.</li>
        </ul>
        {inv.expiresAt !== null && (
          <p className="text-[15px] text-ink-secondary">La invitación vence el {dayMonth(inv.expiresAt)}.</p>
        )}
        {view.error && <p role="alert" className="text-base text-error-strong">{view.error}</p>}
        <Button variant="main" className="w-full sm:w-auto" isLoading={view.sending} disabled={view.sending} onClick={() => void accept(inv)}>
          Aceptar
        </Button>
      </>
    )
  }

  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10">
      <Card className="flex w-full max-w-md flex-col gap-4">{content}</Card>
    </div>
  )
}
