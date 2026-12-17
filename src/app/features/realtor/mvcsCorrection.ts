/**
 * PUB-31 — the asesor's own correction of his MVCS number, behind TEAM-04's
 * «CORREGIR EL NÚMERO» email (oqupa/functions lib/mvcs-review.js
 * correctNumber). The callable acts on the CALLER's uid only: nobody can
 * correct or even ask about someone else's number.
 *
 * check() writes nothing: whether his number waits for a correction, why
 * (no_figura / no_vigente) and the number he typed. send() puts the new
 * number on his application and sends it back to the team's check.
 */
import { MESSAGES } from './soyAsesor'

export type CorrectionState =
  | { status: 'correctable'; state: 'no_figura' | 'no_vigente'; number: string | null }
  | { status: 'none' }

export type SendResult = { ok: true; number: string } | { ok: false; message: string }

/** What each refusal says — the server's words (lib/mvcs-review.js MESSAGES), never an SDK's English. */
export const REFUSALS: Record<string, string> = {
  'invalid-argument': MESSAGES.mvcs,
  'failed-precondition': 'Tu número ya no espera una corrección. Recarga la página para ver cómo está.',
  'resource-exhausted': 'Ya corregiste tu número varias veces hoy. Inténtalo mañana.',
  unauthenticated: 'Inicia sesión otra vez para enviar tu número.',
}

async function call<T>(data: Record<string, unknown>): Promise<T> {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
  const res = await httpsCallable<Record<string, unknown>, T>(functions, 'correctMvcsNumber')(data)
  return res.data
}

/** Never throws: anything but a clear «correctable» shows no form. */
export async function checkCorrection(): Promise<CorrectionState> {
  try {
    // A slow server never holds the page: after 10 s it shows as before.
    const out = await Promise.race([
      call<CorrectionState>({ check: true }),
      new Promise<null>((resolve) => { setTimeout(() => resolve(null), 10_000) }),
    ])
    if (out && out.status === 'correctable' && (out.state === 'no_figura' || out.state === 'no_vigente')) {
      return { status: 'correctable', state: out.state, number: typeof out.number === 'string' ? out.number : null }
    }
  } catch {
    // Switch off, signed out, or the server away: the page stays as it is.
  }
  return { status: 'none' }
}

export async function sendCorrection(number: string): Promise<SendResult> {
  try {
    const out = await call<{ status: string; number: string }>({ number })
    return { ok: true, number: out.number }
  } catch (err) {
    const code = String((err as { code?: unknown } | null)?.code ?? '').replace(/^functions\//, '')
    if (REFUSALS[code]) return { ok: false, message: REFUSALS[code] }
    return {
      ok: false,
      message: typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'Sin conexión. Revisa tu internet y vuelve a intentarlo.'
        : 'No pudimos enviar tu número. Vuelve a intentarlo.',
    }
  }
}
