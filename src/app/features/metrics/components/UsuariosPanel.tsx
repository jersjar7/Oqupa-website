import { useEffect, useState } from 'react'
import { Spinner } from '@/app/components/ui'
import {
  listActiveOwnerContacts,
  OwnerContactsDenied,
  type OwnerContactRow,
} from '@/services/ownerContactsService'
import { listingHref, readablePhone, whatsappHref } from '../lib/ownerContacts'

/**
 * Usuarios — everyone with an active listing, to phone and ask what Oqupa
 * should do next (ADR-063). Shown only to the 'contacts' area (Jerson, Branko);
 * the server checks that again and logs each opening.
 *
 * Deliberately one row at a time: no export, no download, no "copy all". The
 * list is for calling people, not for moving their numbers somewhere else.
 * Asked for only when this tab is opened, so opening Números fetches nothing.
 */
export default function UsuariosPanel() {
  const [state, setState] = useState<
    | { kind: 'loading' }
    | { kind: 'ready'; rows: OwnerContactRow[] }
    | { kind: 'error'; reason: 'no-access' | 'unavailable' }
  >({ kind: 'loading' })

  useEffect(() => {
    let alive = true
    listActiveOwnerContacts()
      .then((rows) => alive && setState({ kind: 'ready', rows }))
      .catch((error: unknown) =>
        alive && setState({ kind: 'error', reason: error instanceof OwnerContactsDenied ? error.reason : 'unavailable' }),
      )
    return () => {
      alive = false
    }
  }, [])

  if (state.kind === 'loading') {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    )
  }

  if (state.kind === 'error') {
    return (
      <p className="rounded-xl border border-border bg-white p-5 text-text-secondary">
        {state.reason === 'no-access'
          ? 'Esta lista es solo para Jerson y Branko.'
          : 'No pudimos abrir la lista. Intenta de nuevo en un momento.'}
      </p>
    )
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://oqupa.com'

  return (
    <div>
      {state.rows.length === 0 ? (
        <p className="rounded-xl border border-border bg-white p-5 text-text-secondary">
          Nadie tiene publicaciones activas ahora.
        </p>
      ) : (
        <ul className="space-y-3" aria-label="Usuarios con publicaciones activas">
          {state.rows.map((row, i) => (
            <UserRow key={`${row.name}-${i}`} row={row} origin={origin} />
          ))}
        </ul>
      )}
      <p className="mt-6 font-serif text-xs font-light italic text-text-tertiary">
        Sin las cuentas del equipo. Cada vez que se abre esta lista queda registrado quién la abrió y cuándo.
      </p>
    </div>
  )
}

function UserRow({ row, origin }: { row: OwnerContactRow; origin: string }) {
  const wa = whatsappHref(row.phone)
  return (
    <li className="rounded-xl border border-border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="break-words font-serif text-xl font-normal text-text-primary">{row.name}</p>
          <p className="mt-0.5 font-sans text-sm text-text-secondary">
            {row.activeListings} {row.activeListings === 1 ? 'publicación activa' : 'publicaciones activas'}
          </p>
        </div>
        {wa && row.phone ? (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp a ${row.name}, ${readablePhone(row.phone)}`}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-secondary-hover"
          >
            <span>WhatsApp</span>
            <span className="font-medium normal-case tracking-normal tabular-nums">{readablePhone(row.phone)}</span>
          </a>
        ) : (
          <span className="font-sans text-sm text-text-tertiary">Sin número guardado</span>
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label={`Publicaciones de ${row.name}`}>
        {row.listingIds.map((id, i) => (
          <li key={id}>
            <a
              href={listingHref(id, origin)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center rounded-full border border-border px-4 font-sans text-sm text-secondary hover:bg-cream-strong"
            >
              {row.listingIds.length > 1 ? `Ver publicación ${i + 1}` : 'Ver publicación'}
            </a>
          </li>
        ))}
      </ul>
    </li>
  )
}
