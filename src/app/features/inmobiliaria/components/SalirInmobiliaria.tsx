// NEG-17 — SALIR (ACC-13, spec 03 §2.4 "Leaving"): Mi perfil → Tu lugar en
// Sol del Norte → SALIR DE SOL DEL NORTE → one window saying what stays with
// the inmobiliaria and who attends it now → SALIR (red) / Cancelar.
//
// The server decides (membership.leave): the titular — and the only admin
// while others remain — is refused with its own words. Her access ends in the
// same commit, so afterwards the whole site is read again.
import { useEffect, useRef, useState } from 'react'
import { Handshake, House, IdCard, TriangleAlert, type LucideIcon } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import Modal from '@/app/components/ui/Modal'
import { useAuthStore } from '@/stores/authStore'
import { listCompanyListings } from '@/app/features/negocio/services/negocioService'
import { leaveInmobiliaria, newIdempotencyKey, readTeam, readTeamList, type ListedMember } from '../services/membershipService'
import CerrarInmobiliaria from '@/app/features/inmobiliariaClose/CerrarInmobiliaria'
import { fallbackAssignee, forgetInviteLinks, leaveListingsLine } from '../lib/teamWords'

interface Props {
  inmId: string
  inmName: string
  titular: boolean
  /** An admin reads the team with ids (membership.team), so who takes over is exact. */
  admin: boolean
  className?: string
}

export default function SalirInmobiliaria({ inmId, inmName, titular, admin, className = '' }: Props) {
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  // Kept across openings until answered: a retry after a lost answer is the same command.
  const key = useRef<string | null>(null)
  const lost = useRef(false)
  return (
    <div className={`flex flex-col items-start gap-1 ${className}`}>
      <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Tu lugar en {inmName}</p>
      {titular ? (
        <>
          <p className="text-[15px] text-ink-secondary">Eres el titular de {inmName}: no puedes salir mientras lo seas.</p>
          {/* PLN-03: closing it (F69/F70), behind inmobiliariaClose. */}
          <CerrarInmobiliaria inmId={inmId} inmName={inmName} titular={titular} />
        </>
      ) : (
        <>
          {/* As drawn (w-profile): what stays, before SALIR (ADR-083). */}
          <p className="text-base text-ink">Tus publicaciones se quedan con {inmName} si te vas.</p>
          <Button variant="destructive" size="sm" className="mt-3" onClick={() => setOpen(true)}>
            Salir de {inmName}
          </Button>
        </>
      )}
      {open && (
        <LeaveDialog
          inmId={inmId}
          inmName={inmName}
          admin={admin}
          keyRef={key}
          lostRef={lost}
          // A lost answer may have applied: read everything again.
          onCancel={() => { setOpen(false); if (lost.current) window.location.assign('/app/profile') }}
          onLeft={(line) => { setOpen(false); setDone(line) }}
        />
      )}
      {done !== null && (
        <Modal isOpen onClose={() => window.location.assign('/app/profile')} title={`Ya no estás en ${inmName}`}>
          <div className="flex flex-col gap-4">
            <p className="text-base text-ink">{done}</p>
            <Button variant="main" onClick={() => window.location.assign('/app/profile')}>Entendido</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

interface Facts {
  listings: number | null
  /** Who attends what she leaves: the default asesor, unless that is her. */
  to: string | null
  /** Nobody else in the team attends buyers. */
  nobody: boolean
}

function LeaveDialog({ inmId, inmName, admin, keyRef: key, lostRef, onCancel, onLeft }: {
  inmId: string; inmName: string; admin: boolean
  keyRef: { current: string | null }; lostRef: { current: boolean }
  onCancel: () => void; onLeft: (line: string) => void
}) {
  const me = useAuthStore((s: { user: { name?: string | null; isVerifiedRealtor?: boolean } | null }) => s.user)
  const myUid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const [facts, setFacts] = useState<Facts | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void (async () => {
      const listed = await listCompanyListings(inmId)
      const mine = listed.ok && !listed.truncated ? listed.listings.filter((l) => l.aTuCargo).length : null
      let to: string | null = null
      let nobody = false
      if (admin) {
        // Exact: the server's own choice — the default asesor, else the longest in the team who attends.
        const team = await readTeam(inmId)
        if (team.ok) {
          const next = fallbackAssignee(team.team.members, team.team.me.uid)
          to = next ? next.name : null
          nobody = next === null
        }
      } else {
        // An asesor reads names only (membership.list). Her own row is the first
        // one with her name; a name the list cannot tell apart names nobody.
        const team = await readTeamList(inmId)
        if (team.ok) {
          const myName = (me?.name ?? '').trim()
          const members: ListedMember[] = [...team.members]
          const i = members.findIndex((m) => m.name.trim() === myName)
          // Two rows with her name: the list cannot tell which is her, so it names nobody.
          const meFound = i !== -1 && members.filter((m) => m.name.trim() === myName).length === 1
          if (meFound) members.splice(i, 1)
          const def = members.find((m) => m.defaultAssignee && m.attends) ?? null
          const sameName = def ? members.filter((m) => m.name.trim() === def.name.trim()).length > 1 : false
          to = meFound && def && !sameName ? def.name : null
          nobody = meFound && !members.some((m) => m.attends)
        }
      }
      if (live) setFacts({ listings: mine, to, nobody })
    })()
    return () => { live = false }
  }, [inmId, admin, me?.name])

  async function leave() {
    if (saving) return
    setSaving(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await leaveInmobiliaria(inmId, key.current)
    setSaving(false)
    if (out.ok) {
      key.current = null
      lostRef.current = false
      // No longer an administrator here: the invitation links she kept go.
      if (myUid) forgetInviteLinks(myUid)
      // The server's answer, not the guess shown before: who got them is in its Actividad.
      const who = out.assignedTo ? '' : '; por ahora nadie las atiende'
      onLeft(`Tus publicaciones y sus próximas visitas se quedan con ${inmName}${who}. ${me?.isVerifiedRealtor ? 'Vuelves a ser asesor independiente: tu perfil y tus calificaciones siguen contigo. ' : ''}Los dueños de las propiedades que te eligieron deciden si siguen contigo.`)
      return
    }
    if (!out.thrown) key.current = null
    lostRef.current = out.thrown
    setError(out.message)
  }

  // ALN-05 (w-profile-leave): one line per fact, each with the drawn icon.
  const lines: { icon: LucideIcon; text: string }[] = facts ? [
    { icon: House, text: leaveListingsLine(facts.listings, inmName, facts.nobody ? null : facts.to) },
    { icon: Handshake, text: 'Los dueños de las propiedades que te eligieron deciden si siguen contigo.' },
    { icon: IdCard, text: me?.isVerifiedRealtor ? 'Vuelves a ser asesor independiente. Tu perfil y tus calificaciones siguen contigo.' : 'Tu perfil sigue contigo.' },
    ...(facts.nobody ? [{ icon: TriangleAlert, text: `${inmName} se queda sin nadie que atienda a los compradores; sus administradores lo resuelven.` }] : []),
  ] : []

  return (
    <ConfirmDialog
      open
      title={`Salir de ${inmName}`}
      confirmLabel="Salir"
      saving={saving}
      error={error}
      onCancel={onCancel}
      onConfirm={() => { if (facts) void leave() }}
      extra={(
        <div>
          {!facts ? (
            <span aria-label="Cargando" className="block h-16 w-full rounded-[14px] bg-surface-muted" />
          ) : (
            <ul className="flex flex-col gap-3">
              {lines.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3">
                  <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-secondary" strokeWidth={2} />
                  <p className="text-[15.5px] leading-[22px] text-ink">{text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    />
  )
}
