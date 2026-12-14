import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CircleAlert, MessageCircle, RotateCcw } from 'lucide-react'
import { Button, Card, EmptyState } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import {
  finishConnect, loadMetaSdk, loadStatus, openEmbeddedSignup, reportAttempt,
  type Launch, type Result, type Status,
} from './whatsappService'

// WA-01 — the asesor connects his own WhatsApp Business number to Oqupa
// (coexistence) through Meta's Embedded Signup. Meta's ~9 screens run in
// Meta's window; this page shows what to have at hand and what changes, one
// button, and exactly one of our results. The app opens this page in the
// browser (Meta's login does not run inside an app's web view).

export const COPY = {
  pageTitle: 'WhatsApp Business',
  title: 'Conecta tu WhatsApp Business',
  lead: 'Tu asistente responderá a tus compradores desde tu propio número. Tú sigues usando WhatsApp Business en tu celular, como siempre.',
  needsLabel: 'Ten a la mano',
  needs: ['Tu celular con WhatsApp Business actualizado.', 'Tu cuenta de Facebook.'],
  changesLabel: 'Al conectar',
  // What WhatsApp Business turns off when a number is shared with Oqupa (coexistence, ASI-13 gate);
  // the set-up's WhatsApp step shows the same list before Meta's window.
  changes: [
    'Tus listas de difusión dejan de enviarse.',
    'Los mensajes temporales y los de ver una vez se apagan.',
    'Tus otros dispositivos vinculados se desconectan. Vuelve a vincularlos después.',
    'WhatsApp para Windows deja de funcionar con tu número.',
    'Apaga tu mensaje de bienvenida y tu mensaje de ausencia, para que nadie reciba dos respuestas.',
  ],
  connect: 'CONECTAR WHATSAPP BUSINESS',
  hint: 'Se abre una ventana de Meta. Al terminar, vuelves aquí.',
  working: 'Conectando tu WhatsApp Business…',
  unavailable: 'Conectar WhatsApp todavía no está disponible para tu cuenta',
  home: 'VOLVER A OQUPA',
  loadError: 'No pudimos cargar esto. Vuelve a intentarlo.',
  retry: 'VOLVER A INTENTAR',
  sdkBlocked: 'No pudimos abrir la ventana de Meta. Revisa que tu navegador no la bloquee y vuelve a cargar la página.',
  normalStepsLabel: 'Cómo pasarte',
  normalSteps: [
    'Descarga WhatsApp Business en tu celular. Es gratis.',
    'Ábrela y usa tu mismo número. Tus chats se pasan contigo.',
    'Vuelve aquí y conecta tu número.',
  ],
}

/** `home`: the action leads back to Oqupa (retrying now cannot work). */
type ResultCopy = { title: string; line: string; withPhone?: (phone: string) => string; action?: string; home?: boolean; tone: 'green' | 'muted' }

export const RESULT_COPY: Record<Result, ResultCopy> = {
  connected: { title: 'Tu WhatsApp Business está conectado', line: 'Sigue usándolo en tu celular como siempre.', withPhone: (p) => `${p} quedó conectado. Sigue usándolo en tu celular como siempre.`, action: 'VOLVER A OQUPA', home: true, tone: 'green' },
  pending: { title: 'Ya casi está', line: 'Tu número quedó conectado. Nos falta un paso; lo terminamos en unos minutos.', withPhone: (p) => `Tu número ${p} quedó conectado. Nos falta un paso; lo terminamos en unos minutos.`, action: 'VOLVER A REVISAR', tone: 'green' },
  cancelled: { title: 'No terminaste la conexión', line: 'Puedes intentarlo de nuevo cuando quieras.', action: 'INTENTAR DE NUEVO', tone: 'muted' },
  whatsapp_normal: { title: 'Tu número usa WhatsApp, no WhatsApp Business', line: 'La asistente funciona con WhatsApp Business, la app de WhatsApp para negocios.', action: 'YA TENGO WHATSAPP BUSINESS', tone: 'muted' },
  app_outdated: { title: 'Actualiza WhatsApp Business', line: 'Tu app necesita la última versión. Actualízala y vuelve a intentarlo.', action: 'INTENTAR DE NUEVO', tone: 'muted' },
  not_eligible: { title: 'Tu número todavía no se puede conectar', line: 'Meta pide más uso en WhatsApp Business. Sigue usándolo y vuelve a intentarlo en unos días.', action: 'VOLVER A OQUPA', home: true, tone: 'muted' },
  in_use: { title: 'Tu número está conectado a otro servicio', line: 'Desconecta tu número del otro servicio y vuelve a intentarlo en 15 minutos.', action: 'VOLVER A OQUPA', home: true, tone: 'muted' },
  other_account: { title: 'Ese número ya está en otra cuenta de Oqupa', line: 'Conéctalo desde la cuenta de Oqupa que lo usa, o conecta otro número aquí.', action: 'CONECTAR OTRO NÚMERO', tone: 'muted' },
  not_business_app: { title: 'Ese número no está en WhatsApp Business', line: 'Conecta el número que usas en la app WhatsApp Business de tu celular.', action: 'INTENTAR DE NUEVO', tone: 'muted' },
  failed: { title: 'No pudimos conectar tu WhatsApp Business', line: 'Vuelve a intentarlo en un momento.', action: 'INTENTAR DE NUEVO', tone: 'muted' },
}

type View =
  | { kind: 'loading' }
  | { kind: 'loadError' }
  | { kind: 'unavailable' }
  | { kind: 'intro'; launch: Launch }
  | { kind: 'working' }
  | { kind: 'result'; result: Result; phone: string | null; launch: Launch | null }

function Label({ children }: { children: ReactNode }) {
  return <h2 className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{children}</h2>
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-2.5">
      {items.map((t) => (
        <li key={t} className="flex gap-3 font-sans text-base leading-6 text-ink">
          <span aria-hidden="true" className="mt-[9px] size-1.5 shrink-0 rounded-full bg-secondary" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  )
}

export default function WhatsAppConnectPage() {
  useSetPageMeta({ title: COPY.pageTitle })
  const navigate = useNavigate()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [sdk, setSdk] = useState<'loading' | 'ready' | 'blocked'>('loading')
  const [checking, setChecking] = useState(false)

  const fromStatus = useCallback((s: Status | null): View => {
    if (!s) return { kind: 'loadError' }
    if (s.state !== 'not_connected') {
      return { kind: 'result', result: s.state === 'connected' ? 'connected' : 'pending', phone: s.phoneDisplay, launch: s.launch }
    }
    if (!s.available || !s.launch) return { kind: 'unavailable' }
    return { kind: 'intro', launch: s.launch }
  }, [])

  const load = useCallback(async () => {
    setView({ kind: 'loading' })
    setView(fromStatus(await loadStatus()))
  }, [fromStatus])

  useEffect(() => {
    let live = true
    loadStatus().then((s) => {
      if (live) setView(fromStatus(s))
    })
    return () => {
      live = false
    }
  }, [fromStatus])

  // Meta's SDK only once the connection is offered (FB.login must run inside the click).
  const launch = view.kind === 'intro' ? view.launch : view.kind === 'result' ? view.launch : null
  useEffect(() => {
    if (!launch) return
    let live = true
    loadMetaSdk(launch.appId, launch.sdkVersion).then((ok) => {
      if (live) setSdk(ok ? 'ready' : 'blocked')
    })
    return () => {
      live = false
    }
  }, [launch])

  const onConnect = async (l: Launch) => {
    const opened = openEmbeddedSignup(l) // inside the click: popup blockers
    setView({ kind: 'working' })
    const { code, session } = await opened
    if (code) {
      const hints = session && session.kind === 'finish' ? session : {}
      const out = await finishConnect({ code, ...hints })
      setView({ kind: 'result', result: out.result, phone: out.phoneDisplay ?? null, launch: l })
      return
    }
    const result = session && session.kind === 'error'
      ? await reportAttempt({ outcome: 'error', errorCode: session.errorCode })
      : await reportAttempt({ outcome: 'cancel', step: session && session.kind === 'cancel' ? session.step : undefined })
    setView({ kind: 'result', result, phone: null, launch: l })
  }

  const onResultAction = async (v: Extract<View, { kind: 'result' }>) => {
    if (RESULT_COPY[v.result].home) {
      navigate('/app')
      return
    }
    if (v.result === 'pending') {
      setChecking(true)
      const s = await loadStatus()
      setChecking(false)
      setView(fromStatus(s))
      return
    }
    if (v.launch) setView({ kind: 'intro', launch: v.launch })
    else await load()
  }

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-6 sm:px-6">
      {view.kind === 'loading' && (
        <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Cargando">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
        </div>
      )}

      {view.kind === 'loadError' && (
        <Card padding="md" className="mt-6">
          <EmptyState
            icon={<RotateCcw className="h-[26px] w-[26px]" strokeWidth={2} />}
            tone="muted"
            title={COPY.loadError}
            action={{ label: COPY.retry, onClick: () => void load() }}
          />
        </Card>
      )}

      {view.kind === 'unavailable' && (
        <Card padding="md" className="mt-6">
          <EmptyState icon="lock" tone="muted" title={COPY.unavailable} action={{ label: COPY.home, variant: 'outline', onClick: () => navigate('/app') }} />
        </Card>
      )}

      {view.kind === 'intro' && (
        <>
          <h1 className="font-serif text-[28px] font-normal leading-[34px] text-ink [text-wrap:balance]">{COPY.title}</h1>
          <p className="mt-3 font-sans text-base leading-6 text-ink">{COPY.lead}</p>
          <Card padding="md" className="mt-6">
            <Label>{COPY.needsLabel}</Label>
            <Bullets items={COPY.needs} />
            <div className="my-5 h-px bg-border" />
            <Label>{COPY.changesLabel}</Label>
            <Bullets items={COPY.changes} />
          </Card>
          <div className="mt-6 flex flex-col items-stretch gap-3 sm:items-start">
            <Button
              variant="main"
              className="w-full sm:w-auto"
              disabled={sdk !== 'ready'}
              isLoading={sdk === 'loading'}
              onClick={() => void onConnect(view.launch)}
            >
              {COPY.connect}
            </Button>
            {sdk === 'blocked' ? (
              <p role="alert" className="font-sans text-sm text-error-strong">{COPY.sdkBlocked}</p>
            ) : (
              <p className="font-sans text-sm text-ink [text-wrap:balance]">{COPY.hint}</p>
            )}
          </div>
        </>
      )}

      {view.kind === 'working' && (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4" role="status">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
          <p className="font-sans text-base text-ink">{COPY.working}</p>
        </div>
      )}

      {view.kind === 'result' && (() => {
        const c = RESULT_COPY[view.result]
        const icon = view.result === 'connected' ? <Check className="h-[26px] w-[26px]" strokeWidth={2.25} />
          : view.result === 'pending' ? <MessageCircle className="h-[26px] w-[26px]" strokeWidth={2} />
            : view.result === 'cancelled' ? <RotateCcw className="h-[26px] w-[26px]" strokeWidth={2} />
            : <CircleAlert className="h-[26px] w-[26px]" strokeWidth={2} />
        return (
          <Card padding="md" className="mt-6">
            <EmptyState
              icon={icon}
              tone={c.tone}
              titleAs="h1"
              title={c.title}
              line={view.phone && c.withPhone ? c.withPhone(view.phone) : c.line}
            />
            {view.result === 'whatsapp_normal' && (
              <div className="mx-auto mt-6 max-w-[400px]">
                <Label>{COPY.normalStepsLabel}</Label>
                <ol className="mt-3 space-y-2.5">
                  {COPY.normalSteps.map((t, i) => (
                    <li key={t} className="flex gap-3 font-sans text-base leading-6 text-ink">
                      <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-green-soft font-sans text-sm font-medium text-green-d">{i + 1}</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {c.action && (
              <div className="mt-6 flex justify-center">
                <Button
                  variant={c.home ? 'outline' : 'main'}
                  isLoading={checking}
                  onClick={() => void onResultAction(view)}
                >
                  {c.action}
                </Button>
              </div>
            )}
          </Card>
        )
      })()}
    </div>
  )
}
