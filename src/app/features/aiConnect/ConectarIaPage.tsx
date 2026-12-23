import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { Button, Card, Spinner } from '@/app/components/ui'
import { setReturnUrl } from '@/lib/utils'
import { aiConnectRequest, clearAiConnectRequest, rememberAiConnectRequest } from '@/lib/privatePaths'
import { mcpSpikeBaseUrl } from './mcpSpike'
import { authService } from '@/services/authService'
import { switchAccount } from '@/app/features/auth/lib/switchAccount'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import AiLimitStep from '@/app/features/studioSettings/AiLimitStep'
import { setAiLimit, studioAccountKey } from '@/app/features/studioSettings/studioSettingsService'
import { AI_LIMIT_WORDS, STUDIO_SETTINGS_SWITCH } from '@/app/features/studioSettings/studioSettingsWords'

/**
 * /app/conectar-ia — AI-00 spike. Claude or ChatGPT sends the browser here
 * (through the MCP server's /authorize) when someone adds Oqupa as a
 * connector. The person signs in with the account they already have, sees who
 * is asking, and says yes or no. The server decides everything that matters:
 * this page only shows its answer and sends the person's fresh ID token. The
 * designed pages are IA-20; this one is deliberately bare.
 *
 * AI-01: the server's yes now answers its own /oauth/finish address, which
 * only the browser that started can finish (a cookie); and PERMITIR on an old
 * sign-in is refused with reauth_required, which signs out and comes back here.
 */

const REQ_RE = /^[A-Za-z0-9_-]{20,100}$/
const HERE = '/app/conectar-ia'

const PROVIDER_NAMES: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT' }

interface RequestInfo {
  clientName: string
  provider: string
  redirectHost: string
}

type View =
  | { kind: 'loading' }
  | { kind: 'ready'; info: RequestInfo }
  | { kind: 'sending'; info: RequestInfo }
  | { kind: 'message'; text: string; info?: RequestInfo; reverify?: boolean }

const EXPIRED = 'Esta solicitud venció. Vuelve a conectar Oqupa desde tu asistente.'
const GENERIC = 'No pudimos conectar. Intenta de nuevo.'
const NOT_VERIFIED = 'Completa la verificación de tu cuenta (correo y teléfono) para conectar.'

function safeReturn(to: unknown): string | null {
  if (typeof to !== 'string') return null
  try {
    const u = new URL(to)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch {
    return null
  }
}

export default function ConectarIaPage() {
  const { firebaseUser, user, isInitialized, isLoading } = useAuthStore()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  // Start-up took the id out of the address (main.tsx); a link that skipped
  // start-up (tests, client-side navigation) still has it there.
  const fromAddress = params.get('req')
  const req = fromAddress ?? aiConnectRequest() ?? ''
  const validReq = REQ_RE.test(req)
  const base = mcpSpikeBaseUrl()
  const [view, setView] = useState<View>({ kind: 'loading' })
  // STU-S1 (w-ea-conectar-limite): with `estudioSettings` on, PERMITIR first offers the monthly outside-AI limit, starting at 0.
  const limitOn = useCapabilitySwitch(STUDIO_SETTINGS_SWITCH)
  const { ctx } = useAccountContext()
  const [limitStep, setLimitStep] = useState<{ error: string | null; busy: boolean } | null>(null)

  const ready = isInitialized && !isLoading
  const needsPipeline = !!firebaseUser && (!firebaseUser.emailVerified || !user?.name || !user?.isPhoneVerified)
  const canAsk = ready && !!firebaseUser && !needsPipeline && validReq && !!base

  useEffect(() => {
    if (!fromAddress) return
    if (REQ_RE.test(fromAddress)) rememberAiConnectRequest(fromAddress)
    window.history.replaceState(window.history.state, '', HERE)
  }, [fromAddress])

  useEffect(() => {
    if (!canAsk) return
    let live = true
    fetch(`${base}/oauth/request?req=${encodeURIComponent(req)}`)
      .then(async (r) => {
        if (!live) return
        if (r.status === 404) return setView({ kind: 'message', text: EXPIRED })
        if (!r.ok) return setView({ kind: 'message', text: GENERIC })
        const info = (await r.json()) as RequestInfo
        setView({ kind: 'ready', info })
      })
      .catch(() => live && setView({ kind: 'message', text: GENERIC }))
    return () => {
      live = false
    }
  }, [canAsk, base, req])

  if (!ready) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (validReq && base && !firebaseUser) {
    setReturnUrl(HERE)
    return <Navigate to="/app/login" replace />
  }
  if (validReq && base && needsPipeline) {
    setReturnUrl(HERE)
    return <Navigate to="/app/verify" replace />
  }

  async function decide(decision: 'allow' | 'deny', info: RequestInfo) {
    if (!firebaseUser || !base) return
    setView({ kind: 'sending', info })
    try {
      const idToken = await firebaseUser.getIdToken(true)
      const r = await fetch(`${base}/oauth/consent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ req, decision }),
      })
      const body = (await r.json().catch(() => ({}))) as { redirectTo?: unknown; error?: string }
      if (r.ok) {
        const to = safeReturn(body.redirectTo)
        if (to) {
          clearAiConnectRequest()
          window.location.assign(to)
          return
        }
        setView({ kind: 'message', text: GENERIC, info })
        return
      }
      // The record can say verified while no phone is linked to the sign-in
      // (the server checks the sign-in): offer the same way back as Contactar (R1-2).
      if (body.error === 'not_verified') return setView({ kind: 'message', text: NOT_VERIFIED, info, reverify: true })
      // AI-01: PERMITIR needs a sign-in from the last 15 minutes. Sign out and
      // sign in again, back to this page; the request stays remembered.
      if (body.error === 'reauth_required') {
        await switchAccount({ logout: () => authService.logout(), navigate, returnTo: HERE })
        return
      }
      if (body.error === 'request_not_found') {
        clearAiConnectRequest()
        return setView({ kind: 'message', text: EXPIRED })
      }
      setView({ kind: 'message', text: GENERIC, info })
    } catch {
      setView({ kind: 'message', text: GENERIC, info })
    }
  }

  async function saveLimitAndAllow(credits: number, info: RequestInfo) {
    if (!firebaseUser) return
    setLimitStep({ error: null, busy: true })
    const saved = await setAiLimit(firebaseUser.uid, studioAccountKey(ctx, firebaseUser.uid), credits)
    if (!saved.ok) {
      setLimitStep({ error: saved.message || AI_LIMIT_WORDS.saveFailed, busy: false })
      return
    }
    setLimitStep(null)
    await decide('allow', info)
  }

  let content: React.ReactNode
  const stepInfo = view.kind === 'loading' ? undefined : view.info
  if (limitStep && stepInfo) {
    const info = stepInfo
    return (
      <div className="flex flex-1 items-start justify-center px-4 py-10">
        <AiLimitStep
          busy={limitStep.busy || view.kind === 'sending'}
          error={limitStep.error}
          onBack={() => setLimitStep(null)}
          onCancel={() => { setLimitStep(null); void decide('deny', info) }}
          onSave={(n) => void saveLimitAndAllow(n, info)}
        />
      </div>
    )
  }
  if (!base) {
    content = <p className="text-base text-ink">La conexión con asistentes de IA aún no está disponible.</p>
  } else if (!validReq) {
    content = <p className="text-base text-ink">Este enlace no es válido. Vuelve a conectar Oqupa desde tu asistente.</p>
  } else if (view.kind === 'loading') {
    content = <Spinner size="lg" />
  } else if (view.kind === 'message' && !view.info) {
    content = <p className="text-base text-ink">{view.text}</p>
  } else {
    const info = view.kind === 'message' ? view.info! : view.info
    const known = PROVIDER_NAMES[info.provider]
    // A name an unverified app gave itself is never used as if it were true.
    const name = known ?? 'Esta aplicación'
    content = (
      <>
        <h1 className="font-serif text-[28px] font-normal text-ink">
          {known ? `Conectar ${known} con Oqupa` : 'Conectar una aplicación con Oqupa'}
        </h1>
        {!known && (
          <p className="text-base text-ink">
            Se presenta como «{info.clientName}». Aplicación no verificada: solo continúa si tú la agregaste.
          </p>
        )}
        <p className="text-base text-ink">
          {name} podrá buscar las publicaciones activas de Oqupa. No podrá publicar, editar, contactar a nadie ni pagar.
        </p>
        <p className="text-sm text-text-secondary">
          Cuenta: {firebaseUser?.email}
          <br />
          Volverás a: {info.redirectHost}
        </p>
        {view.kind === 'message' && <p className="text-base text-error" role="alert">{view.text}</p>}
        {view.kind === 'message' && view.reverify && (
          <Button variant="outline" onClick={() => { setReturnUrl(HERE); navigate('/app/verify?reverify=phone') }}>
            VERIFICAR MI TELÉFONO
          </Button>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="main" isLoading={view.kind === 'sending'} disabled={view.kind === 'sending'} onClick={() => (limitOn === true ? setLimitStep({ error: null, busy: false }) : decide('allow', info))}>
            PERMITIR
          </Button>
          <Button variant="outline" disabled={view.kind === 'sending'} onClick={() => decide('deny', info)}>
            CANCELAR
          </Button>
        </div>
        <p className="font-serif text-xs font-light italic text-text-secondary">
          TEXTO LEGAL PROVISIONAL — prueba en staging.
        </p>
      </>
    )
  }

  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10">
      <Card className="flex w-full max-w-md flex-col gap-4">{content}</Card>
    </div>
  )
}
