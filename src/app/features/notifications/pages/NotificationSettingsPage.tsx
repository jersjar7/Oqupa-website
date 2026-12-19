// DISC-19 — Ajustes de notificaciones (concept w-x-notifset), the website's
// /app/notificaciones/ajustes: one choice per kind of notice — how often the
// phone is told, no phone at all, or off — from the server's own table of
// kinds (notificationPrefs.get, NOT-02) and saved at once
// (notificationPrefs.set, with the version read). Kinds that can never be
// switched off (payments, account, security) are listed with "Siempre" and no
// control; agent kinds show only to a verified agent. Every notice stays in
// Notificaciones whatever is chosen here, except "Apagadas".
// Behind the `notificationPrefs` switch: off, this page goes back to the list.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { capabilitiesFor } from '@/app/components/shell/capabilities'
import BackLink from '@/app/components/ui/BackLink'
import Switch from '@/app/components/ui/Switch'
import Button from '@/app/components/ui/Button'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { NOTIFICATIONS_PAGE_PATH } from '@/lib/notificationPath'
import type { User } from '@/types/user'
import {
  CHOICE_LABELS, EMAIL_LINE, EMAIL_OFF_REASON, EMAIL_TITLE, choiceOf, choicesFor, getNotificationPrefs, patchFor,
  saveKindChoice, saveKindEmail,
  type Choice, type KindPrefs, type NotificationPrefs,
} from '../notificationPrefsService'
import { NOTIFICATION_PREFS_SWITCH } from '../notificationPrefsSwitch'

export const STALE_MESSAGE = 'Tus ajustes cambiaron en otro dispositivo. Vuelve a elegir.'

type Load = { state: 'loading' } | { state: 'gone' } | { state: 'error'; message: string } | { state: 'ready'; prefs: NotificationPrefs }

function KindRow({ kind, disabled, onChoose, onEmail }: {
  kind: KindPrefs; disabled: boolean; onChoose: (c: Choice) => void; onEmail: (next: boolean) => Promise<void>
}) {
  const choices = choicesFor(kind)
  const id = `kind-${kind.id}`
  return (
    <li className="flex min-h-[72px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-[200px]">
        <label htmlFor={choices.length ? id : undefined} className="block font-sans text-base font-medium text-ink">{kind.label}</label>
        {kind.hint && <p className="text-[15px] leading-5 text-ink-secondary">{kind.hint}</p>}
      </div>
      {choices.length === 0 ? (
        <span className="font-sans text-[15px] font-medium text-ink-secondary">Siempre</span>
      ) : (
        <span className="relative inline-flex">
          <select
            id={id}
            value={choiceOf(kind)}
            disabled={disabled}
            onChange={(e) => onChoose(e.target.value as Choice)}
            className={`h-12 cursor-pointer appearance-none rounded-full border border-border bg-white pl-4 pr-10 font-sans text-[15px] font-medium text-ink hover:border-separator disabled:cursor-wait disabled:opacity-70 ${FOCUS_RING}`}
          >
            {choices.map((c) => <option key={c} value={c}>{CHOICE_LABELS[c]}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-secondary" />
        </span>
      )}
      {kind.emailOffered && (
        <div className="basis-full border-t border-border pt-2">
          <div className="-ml-2.5">
            <Switch
              label={EMAIL_TITLE}
              checked={kind.on && kind.byEmail}
              onChange={onEmail}
              disabledReason={kind.on ? undefined : EMAIL_OFF_REASON}
            />
          </div>
          {kind.on && <p className="pl-[62px] text-[15px] leading-5 text-ink-secondary">{EMAIL_LINE}</p>}
        </div>
      )}
    </li>
  )
}

function Section({ title, kinds, saving, onChoose, onEmail }: {
  title: string; kinds: KindPrefs[]; saving: boolean; onChoose: (k: KindPrefs, c: Choice) => void
  onEmail: (k: KindPrefs, next: boolean) => Promise<void>
}) {
  if (kinds.length === 0) return null
  return (
    <section className="mt-6">
      <h2 className="mb-2 px-1 font-sans text-[13px] font-medium uppercase tracking-[1px] text-ink-secondary">{title}</h2>
      <ul className="divide-y divide-border rounded-[18px] bg-white px-4 shadow-card inset-ring-1 inset-ring-border sm:px-5">
        {kinds.map((k) => <KindRow key={k.id} kind={k} disabled={saving} onChoose={(c) => onChoose(k, c)} onEmail={(v) => onEmail(k, v)} />)}
      </ul>
    </section>
  )
}

export default function NotificationSettingsPage() {
  useSetPageMeta({ title: 'Qué avisos y cuándo' })
  const on = useCapabilitySwitchState(NOTIFICATION_PREFS_SWITCH)
  const { firebaseUser, user: rawUser } = useAuthStore()
  const uid = firebaseUser?.uid ?? null
  const user = rawUser as User | null
  const isAgent = capabilitiesFor(user).isRealtor
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const fetchPrefs = useCallback(async () => {
    if (!uid) return
    setLoad({ state: 'loading' })
    const out = await getNotificationPrefs(uid)
    if (!alive.current) return
    if (out.ok) setLoad({ state: 'ready', prefs: out.prefs })
    else if (out.code === 'not_available') setLoad({ state: 'gone' })
    else setLoad({ state: 'error', message: out.message })
  }, [uid])

  useEffect(() => { if (on === true) void fetchPrefs() }, [on, fetchPrefs])

  if (on === false || load.state === 'gone') return <Navigate to={NOTIFICATIONS_PAGE_PATH} replace />

  const onChoose = async (kind: KindPrefs, choice: Choice) => {
    if (load.state !== 'ready' || !uid || saving) return
    const before = load.prefs
    const patched = { ...kind, ...patchFor(choice) }
    setNotice(null)
    setSaving(true)
    setLoad({ state: 'ready', prefs: { ...before, kinds: before.kinds.map((k) => (k.id === kind.id ? patched : k)) } })
    const out = await saveKindChoice(uid, kind.id, choice, before.version, newIdempotencyKey())
    if (!alive.current) return
    setSaving(false)
    if (out.ok) {
      setLoad({ state: 'ready', prefs: { kinds: before.kinds.map((k) => (k.id === kind.id ? patched : k)), version: out.version } })
      return
    }
    if (out.code === 'stale') {
      const fresh = await getNotificationPrefs(uid)
      if (!alive.current) return
      setLoad(fresh.ok ? { state: 'ready', prefs: fresh.prefs } : { state: 'ready', prefs: before })
      setNotice(STALE_MESSAGE)
      return
    }
    setLoad({ state: 'ready', prefs: before })
    setNotice(out.message)
  }

  // The email switch saves at once, like the choice; a failure rejects so the switch slides back.
  const onEmail = async (kind: KindPrefs, next: boolean) => {
    if (load.state !== 'ready' || !uid || saving) throw new Error('busy')
    const before = load.prefs
    const patched = { ...kind, byEmail: next }
    setNotice(null)
    setSaving(true)
    const out = await saveKindEmail(uid, kind.id, next, before.version, newIdempotencyKey())
    if (!alive.current) return
    setSaving(false)
    if (out.ok) {
      setLoad({ state: 'ready', prefs: { kinds: before.kinds.map((k) => (k.id === kind.id ? patched : k)), version: out.version } })
      return
    }
    if (out.code === 'stale') {
      const fresh = await getNotificationPrefs(uid)
      if (!alive.current) return
      if (fresh.ok) setLoad({ state: 'ready', prefs: fresh.prefs })
      setNotice(STALE_MESSAGE)
    } else {
      setNotice(out.message)
    }
    throw new Error(out.code)
  }

  const kinds = load.state === 'ready' ? load.prefs.kinds : []
  const choose = (k: KindPrefs, c: Choice) => { void onChoose(k, c) }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-5 sm:px-6 sm:py-7">
      <BackLink to={NOTIFICATIONS_PAGE_PATH}>Notificaciones</BackLink>
      <p className="mt-3 text-base leading-6 text-ink">
        Todas quedan en Notificaciones. Aquí eliges cuándo te avisamos en el celular y por correo.
      </p>
      {notice && <p role="alert" className="mt-3 text-[15px] leading-5 text-error-strong">{notice}</p>}
      {load.state === 'loading' || on === 'loading' ? (
        <PageSkeleton />
      ) : load.state === 'error' ? (
        <div className="mt-6 flex flex-col items-start gap-3">
          <p className="text-base text-ink-secondary">{load.message}</p>
          <Button variant="outline" onClick={() => { void fetchPrefs() }}>Reintentar</Button>
        </div>
      ) : (
        <>
          <Section title="Para ti" kinds={kinds.filter((k) => !k.locked && k.audience !== 'agent')} saving={saving} onChoose={choose} onEmail={onEmail} />
          {isAgent && <Section title="Como asesor" kinds={kinds.filter((k) => !k.locked && k.audience === 'agent')} saving={saving} onChoose={choose} onEmail={onEmail} />}
          <Section title="Siempre activas" kinds={kinds.filter((k) => k.locked)} saving={saving} onChoose={choose} onEmail={onEmail} />
        </>
      )}
    </div>
  )
}
