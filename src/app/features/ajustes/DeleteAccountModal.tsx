import { useEffect, useRef, useState } from 'react'
import { CircleAlert, Wallet } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import { authService } from '@/services/authService'
import { getAccountDeleteError } from '@/lib/authErrors'
import { loadStatus } from '@/app/features/whatsapp/whatsappService'
import type { AccountContext } from '@/app/features/account/accountContext'
import { deleteAccountLines } from '@/app/features/entrar/webAccount'
import { accountExit } from './accountExit'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import HeirStep from './HeirStep'
import PhoneFrame from '@/app/features/phoneAccount/PhoneFrame'
import { closeWords, heirChoices, heirWords, scheduledWords } from './heirWords'
import { readStudioSettings } from '@/app/features/studioSettings/studioSettingsService'
import { DELETE_WORDS, STUDIO_SETTINGS_SWITCH } from '@/app/features/studioSettings/studioSettingsWords'

/**
 * DISC-11 (W-I9) — "Antes de eliminar tu cuenta": the phone's two lists
 * (Deja de verse / Se queda), the hand-over rule in one line for an
 * inmobiliaria's titular, "No se puede deshacer." and the two choices.
 * The server (deleteUserAccount) does the deleting; nothing happens here
 * until it answers. Whether a WhatsApp Business is connected is read when
 * the window
          // (DialogActions gives its children min-w-max; this one may shrink.)opens, so Cuenta eliminada can show the four Desconectar taps
 * (ACC-17b) — the account, and with it that answer, is gone afterwards; a
 * press before the answer arrives waits for it (review round 1, L8).
 * Eliminar waits until it is known whether she is an inmobiliaria's titular
 * (`loading`), so the hand-over line is never missing (M3).
 * ACC-17e: an Apple-signed-in account is asked by Apple again first, straight
 * from the press, and its Apple token is revoked; closing Apple's window
 * stops here with a calm line, nothing deleted.
 * ACC-12 (switch `titularExit`): the titular picks who receives her
 * inmobiliaria (concept I9); the last member closes it with her account. A
 * hand-over that waits (an heir who is not an administrador) deletes nothing
 * yet: the window
          // (DialogActions gives its children min-w-max; this one may shrink.)says until when, and she stays signed in.
 * STU-S1 (switch `estudioSettings`; concept I9, I12, L49 as Batch Y changed them): «¿Eliminar tu cuenta?», her personal Estudio IA
 * credits (what she would lose; a company's credits stay with it), «Esta acción es irreversible.», CONSERVAR MI CUENTA and
 * «Eliminar definitivamente». Off, every word is as before. The number is read when the window opens; the deletion waits for it.
 */
export default function DeleteAccountModal({
  open, onClose, ctx, isTitular, loading = false, onDeleted, asPage = false, email,
}: {
  open: boolean
  onClose: () => void
  ctx: AccountContext | 'unknown' | null
  isTitular: boolean | 'unknown'
  loading?: boolean
  onDeleted: (hadWhatsapp: boolean) => void
  /** VAR-04: the same answer as a page at phone width (m-w-delete-ios), not a window. */
  asPage?: boolean
  /** The account's address, under the title of the page. */
  email?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const whatsapp = useRef<Promise<boolean>>(Promise.resolve(false))

  useEffect(() => {
    if (!open) return
    setError(null)
    setNotice(null)
    // Never held up for long: past 8 s the deletion goes on, and the steps
    // still go by email.
    whatsapp.current = Promise.race([
      loadStatus().then((s) => s?.state === 'connected' || s?.state === 'pending').catch(() => false),
      new Promise<boolean>((r) => setTimeout(() => r(false), 8000)),
    ])
  }, [open])

  const lines = deleteAccountLines(ctx, isTitular)

  // STU-S1: the personal Estudio IA credits she would lose. A failed read shows no card (nothing is claimed) and never blocks the deletion.
  const studioOn = useCapabilitySwitchState(STUDIO_SETTINGS_SWITCH) === true
  const uidNow = useAuthStore().firebaseUser?.uid ?? ''
  const [credits, setCredits] = useState<number | 'loading' | null>('loading')
  useEffect(() => {
    if (!open || !studioOn || !uidNow) return
    let live = true
    setCredits('loading')
    void readStudioSettings(uidNow, uidNow)
      .then((r) => { if (live) setCredits(r.ok ? r.value.credits : null) })
      .catch(() => { if (live) setCredits(null) })
    return () => { live = false }
  }, [open, studioOn, uidNow])
  const creditsLoading = studioOn && credits === 'loading'
  const creditsLeft = studioOn && typeof credits === 'number' && credits > 0 ? credits : 0

  // ACC-12: the heir step, only for the titular, only with the switch on.
  const exitOn = useCapabilitySwitchState('titularExit')
  const myUid = useAuthStore().firebaseUser?.uid ?? ''
  const inmId = ctx && ctx !== 'unknown' && ctx.kind === 'member' ? ctx.inmId : null
  const inmName = ctx && ctx !== 'unknown' && ctx.kind === 'member' ? ctx.inmName : ''
  const heirOn = exitOn === true && isTitular === true && !!inmId
  const [team, setTeam] = useState<TeamMember[] | 'loading' | 'failed'>('loading')
  const [heirUid, setHeirUid] = useState<string | null>(null)
  const [scheduled, setScheduled] = useState<string | null>(null)
  useEffect(() => {
    if (!open || !heirOn || !inmId) return
    let live = true
    setTeam('loading')
    setHeirUid(null)
    setScheduled(null)
    void readTeam(inmId).then((r) => {
      if (!live) return
      setTeam(r.ok ? r.team.members : 'failed')
    }).catch(() => { if (live) setTeam('failed') })
    return () => { live = false }
  }, [open, heirOn, inmId])
  const members = Array.isArray(team) ? team : []
  const choices = heirOn ? heirChoices(members, myUid) : []
  const solo = heirOn && Array.isArray(team) && choices.length === 0
  const heir = choices.find((m) => m.uid === heirUid) ?? null
  const words = solo ? closeWords(inmName) : heir ? heirWords({ inmName, members, myUid, heir, nowMs: Date.now() }) : null
  const heirLoading = (heirOn && team === 'loading') || exitOn === 'loading'
  const needsPick = heirOn && !solo && !heir
  const confirmLabel = (button: string) => (studioOn ? button.replace(/eliminar mi cuenta$/, DELETE_WORDS.confirm.toLowerCase()) : button)

  async function confirm(skipApple = false) {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    // First, before any other await (Safari blocks a late window).
    const apple = await authService.confirmAppleBeforeDeletion(skipApple ? { skipApple: true } : undefined)
    if (!apple.proceed) {
      setNotice(apple.message)
      setBusy(false)
      return
    }
    accountExit.start()
    const hadWhatsapp = await whatsapp.current
    const timedOut = (e: unknown) => {
      const code = (e as { code?: unknown } | null)?.code
      return code === 'functions/deadline-exceeded' || code === 'functions/unavailable'
    }
    const exit = heirOn ? (solo ? { close: true as const } : heir ? { heirUid: heir.uid } : undefined) : undefined
    try {
      try {
        const done = await authService.deleteAccount(exit)
        if (done && done.status === 'scheduled') {
          // Nothing deleted yet: she stays signed in and reads until when.
          accountExit.failed()
          setScheduled(scheduledWords(heir?.name ?? '', done.deleteAt))
          setBusy(false)
          return
        }
      } catch (first) {
        // No answer in time: the server may have finished (round 2), or
        // stopped half-way with the profile already gone, which would leave
        // an account no page can delete (round 3, #1). Gone: done. Still
        // there: ask once more — the deletion is safe to repeat.
        if (!timedOut(first)) throw first
        if (await authService.accountGone()) {
          await authService.logout().catch(() => {})
        } else {
          await authService.deleteAccount(exit)
        }
      }
      accountExit.done()
      onDeleted(hadWhatsapp)
    } catch (err) {
      accountExit.failed()
      setError(getAccountDeleteError(err).message)
      setBusy(false)
    }
  }

  // STU-S1 (I9, I12, L49): CONSERVAR MI CUENTA is always the first choice (on top when they stack) and each button fills its place; in a window both are the small size so the pair sits side by side.
  const Actions = studioOn ? (asPage ? KeepFirstActions : KeepFirstWindowActions) : asPage ? PageActions : DialogActions
  const studioBtn = studioOn ? 'w-full' : undefined
  // The drawn «Eliminar definitivamente» is sentence case (I9, I12, L49), unlike CONSERVAR MI CUENTA.
  const studioDestructive = studioOn ? 'w-full normal-case! tracking-normal!' : undefined
  const studioSize = studioOn && !asPage ? ('sm' as const) : undefined
  const content = (
    <>
      {scheduled ? (
        <>
          <p role="status" className="font-sans text-[15px] leading-[21px] text-ink">{scheduled}</p>
          <Actions>
            <Button type="button" variant="main" onClick={onClose}>Entendido</Button>
          </Actions>
        </>
      ) : (
      <>
      <div className={asPage ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-[3fr_2fr]'}>
        <Box label="Deja de verse" items={lines.goes} />
        <Box label="Se queda" items={heirOn && !solo ? [`Lo publicado como ${inmName} sigue con ${inmName}`, ...lines.stays] : lines.stays} />
      </div>
      {!heirOn && lines.handOver && <p className="mt-4 font-sans text-[15px] leading-[21px] text-ink">{lines.handOver}</p>}
      {heirOn && team === 'failed' && (
        <p role="alert" className="mt-4 text-sm text-error-strong">No pudimos leer tu equipo. Cierra esta ventana e intenta de nuevo.</p>
      )}
      {heirOn && Array.isArray(team) && !solo && (
        <HeirStep inmName={inmName} choices={choices} heirUid={heirUid} onPick={setHeirUid} disabled={busy} />
      )}
      {words && <p className="mt-3 font-sans text-sm leading-5 text-ink">{words.explain}</p>}
      {creditsLeft > 0 && (
        <div data-testid="studio-credits-card" className="mt-4 flex items-start gap-3 rounded-[14px] bg-yellow-soft px-3.5 py-3">
          <Wallet aria-hidden="true" className="mt-px h-5 w-5 flex-none text-ink" strokeWidth={2} />
          <div className="min-w-0">
            <p className="font-sans text-[15px] font-medium leading-5 text-ink">{DELETE_WORDS.creditsCard(creditsLeft)}</p>
            {ctx && ctx !== 'unknown' && ctx.kind === 'member' && (
              <p className="mt-1 font-sans text-sm leading-5 text-ink">{DELETE_WORDS.companyStays(ctx.inmName)}</p>
            )}
            <p className="mt-1 font-sans text-sm leading-5 text-ink">{DELETE_WORDS.loss(creditsLeft)}</p>
          </div>
        </div>
      )}
      <p className="mt-4 font-sans text-base font-medium text-ink">{studioOn ? DELETE_WORDS.irreversible : 'No se puede deshacer.'}</p>
      {/* ALN-05 (w-delete-apple): Apple stopped it — the reason in a yellow card, the bypass a quiet link inside it. */}
      {notice && (
        <div data-testid="apple-notice" className="mt-3 flex items-start gap-3 rounded-[14px] bg-yellow-soft px-3.5 py-3">
          <CircleAlert aria-hidden="true" className="mt-px h-5 w-5 flex-none text-ink" strokeWidth={2} />
          <div className="min-w-0">
            <p role="status" className="font-sans text-sm leading-5 text-ink">{notice}</p>
            <button type="button" className="mt-1.5 rounded-sm font-sans text-sm font-medium leading-5 text-ink underline underline-offset-[3px] hover:text-ink-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary disabled:opacity-50" onClick={() => void confirm(true)} disabled={busy}>Eliminar sin confirmar con Apple</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-error-strong">{error}</p>}
      <Actions>
        {studioOn ? (
          <Button type="button" variant="main" size={studioSize} className={studioBtn} onClick={onClose} disabled={busy}>{DELETE_WORDS.keep}</Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy} className={asPage ? 'normal-case! tracking-normal! font-medium! text-base!' : undefined}>No, volver</Button>
        )}
        <Button
          type="button"
          variant="destructive"
          onClick={() => void confirm()}
          // The hand-over label names a person and can be longer than a phone's
          // width: it wraps onto two lines instead of running off the window
          // (DialogActions gives its children min-w-max; this one may shrink.)
          size={studioSize}
          className={words ? `h-auto! min-h-[52px] min-w-0! basis-full! whitespace-normal! py-3 text-center leading-5 ${studioDestructive ?? ''}` : studioDestructive}
          isLoading={busy}
          disabled={busy || loading || heirLoading || creditsLoading || needsPick || (heirOn && team === 'failed')}
          reason={(loading || heirLoading || creditsLoading) && !busy ? DELETE_WORDS.checking : needsPick && !busy ? 'Elige quién la recibe' : undefined}
        >
          {words ? confirmLabel(words.button) : studioOn ? DELETE_WORDS.confirm : notice ? 'Confirmar con Apple' : 'Eliminar mi cuenta'}
        </Button>
      </Actions>
      </>
      )}
    </>
  )

  if (asPage) {
    return (
      <PhoneFrame ariaLabel="Eliminar mi cuenta" title={studioOn ? 'Tu cuenta' : 'Eliminar mi cuenta'} onBack={() => { if (!busy) onClose() }}>
        <h1 className="font-serif text-[28px] font-normal leading-tight text-ink">{studioOn ? DELETE_WORDS.title : 'Antes de eliminar tu cuenta'}</h1>
        {email && <p className="mt-1 break-all font-sans text-sm text-ink-secondary">{email}</p>}
        <div className="mt-4">{content}</div>
      </PhoneFrame>
    )
  }

  return (
    <Modal isOpen={open} onClose={() => { if (!busy) onClose() }} title={studioOn ? DELETE_WORDS.title : 'Antes de eliminar tu cuenta'} placement="sheet" size="lg">
      {content}
    </Modal>
  )
}

/** VAR-04 (m-w-delete-ios): on the page the two choices stack, ELIMINAR first and «No, volver» under it, each the full width. */
function PageActions({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex flex-col-reverse gap-3 [&>*]:w-full">{children}</div>
}

/** STU-S1 (m-w-delete-ios as Batch Y drew it): CONSERVAR MI CUENTA on top, «Eliminar definitivamente» under it, each the full width. */
function KeepFirstActions({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex flex-col gap-3 [&>*]:w-full">{children}</div>
}

/** The window's pair when they fit on one line; otherwise stacked with CONSERVAR first, each the full width. */
function KeepFirstWindowActions({ children }: { children: React.ReactNode }) {
  return <div data-dialog-actions="" className="mt-6 flex flex-wrap gap-3 *:min-h-12 *:min-w-max *:flex-1 *:whitespace-nowrap">{children}</div>
}

function Box({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="rounded-xl bg-surface-muted px-4 py-3.5">
      <div className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{label}</div>
      <ul className="mt-2 space-y-2">
        {items.map((t) => (
          <li key={t} className="font-sans text-[15px] leading-[21px] text-ink">{t}</li>
        ))}
      </ul>
    </div>
  )
}
