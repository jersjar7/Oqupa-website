// COV-03 — the lines of oqupa.com/invitacion/<token> (w-invitacion): the four
// drawn lines, and — when the server names them (NEG-15, `membershipApp`) —
// everything that moves with the yes, in the app's own words
// (oqupa membership_app_words.dart `JoinWords.moveLines`, ADR-086 #5):
//   - a listing never comes back to her if she leaves (ADR-083);
//   - the houses of owners who chose her stay theirs;
//   - her open request elsewhere is named instead of the general line.
import type { Invitation } from '../services/membershipService'

export type InviteIcon = 'profile' | 'star' | 'chat' | 'house' | 'exit' | 'handshake' | 'boost' | 'cancel'

export interface InviteLine {
  icon: InviteIcon
  text: string
}

export function inviteLines(inv: Pick<Invitation, 'inmName' | 'attends' | 'moves'>): InviteLine[] {
  const inm = inv.inmName
  const m = inv.moves ?? null
  const out: InviteLine[] = [
    { icon: 'profile', text: `Tu perfil dirá que trabajas en ${inm}.` },
    { icon: 'star', text: 'Tu perfil y tus calificaciones siguen siendo tuyos.' },
  ]
  if (inv.attends) out.push({ icon: 'chat', text: `Podrás atender a los compradores de ${inm}.` })
  if (!m) {
    // No count from the server (membershipApp off): the accept still moves
    // everything she published (ADR-083), so the consent says so in general
    // (hostile review r1).
    out.push({ icon: 'house', text: `Tus publicaciones pasan a ${inm} y se quedan ahí si te vas.` })
    out.push({ icon: 'cancel', text: 'Si pediste entrar a otra inmobiliaria, ese pedido se cancela.' })
    return out
  }
  if (m.listings > 0) {
    const one = m.listings === 1
    out.push({
      icon: 'house',
      text: one ? `Tu publicación pasa a ${inm} contigo a cargo.` : `Tus ${m.listings} publicaciones pasan a ${inm} contigo a cargo.`,
    })
    out.push({
      icon: 'exit',
      text: `Si te vas o te quitan del equipo, ${one ? 'tu publicación se queda' : 'tus publicaciones se quedan'} con ${inm}.`,
    })
  }
  if (m.ownersChose === 1) {
    out.push({ icon: 'handshake', text: 'La casa del dueño que te eligió sigue siendo suya; él decide si sigue contigo.' })
  } else if (m.ownersChose > 1) {
    out.push({
      icon: 'handshake',
      text: `Las casas de los ${m.ownersChose} dueños que te eligieron siguen siendo de ellos; ellos deciden si siguen contigo.`,
    })
  }
  if (m.boosts === 1) out.push({ icon: 'boost', text: `Tu destacado pasa a ${inm} hasta que termine.` })
  else if (m.boosts > 1) out.push({ icon: 'boost', text: `Tus ${m.boosts} destacados pasan a ${inm} hasta que terminen.` })
  if (m.requestTo) out.push({ icon: 'cancel', text: `Tu solicitud a ${m.requestTo} se cancela.` })
  return out
}
