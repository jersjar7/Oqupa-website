// IA-26 — Privacidad y ayuda for AI connections (concept w-ia-privacy).
//
// The four cards quote the Condiciones para conectar una inteligencia
// artificial word for word (LEG-B text 3, platform repo
// docs/legal/2026-12-14-leg-b/3-condiciones-ia-externa.md, the section is
// named on each line). Never reword them here: a change goes through that
// file first. Until F-11c installs the texts, the page says
// "TEXTO LEGAL PROVISIONAL" (DEC-13).

/**
 * F-07 switch for every AI-connection screen on the website (spec 07: the
 * `aiConnections` registry). Off, or missing as on production: this address is
 * "Página no encontrada", exactly as before the page existed.
 */
export const AI_CONNECTIONS_SWITCH = 'aiConnections'

/** Ajustes → Conexiones de IA (the list itself is IA-22). */
export const AI_CONNECTIONS_PATH = '/ajustes/conexiones-ia'
export const AI_PRIVACY_PATH = '/ajustes/conexiones-ia/privacidad'

export const PRIVACY_POLICY_PATH = '/privacy'

export const AI_PRIVACY_COPY = {
  settings: 'Ajustes',
  menuItem: 'Conexiones de IA',
  back: 'Conexiones de IA',
  title: 'Privacidad y ayuda',
  provisional: 'TEXTO LEGAL PROVISIONAL',
  policyLink: 'Política de Privacidad',
  faqTitle: 'Preguntas frecuentes',
}

export interface InfoCard {
  icon: 'eye' | 'send' | 'unplug' | 'scale'
  title: string
  text: string
}

export const AI_PRIVACY_CARDS: InfoCard[] = [
  {
    icon: 'eye',
    title: 'Lo que ve tu IA',
    // Text 3 §1, §3.
    text:
      'Tu IA actúa por ti: solo para una persona (tú) y en una sola cuenta (la tuya o la de la inmobiliaria que elijas), ' +
      'con los permisos que eliges, y nunca con más permisos que los tuyos. También puedes limitar la conexión a algunas propiedades.',
  },
  {
    icon: 'send',
    title: 'Lo que recibe se guarda fuera de Oqupa',
    // Text 3 §5, §1.
    text:
      'Lo que tu IA recibe de Oqupa sale de Oqupa y queda sujeto a las condiciones de esa IA, también lo que contiene datos ' +
      'de otras personas (por ejemplo, los contactos de tus anuncios, si le das el permiso de contactos). ' +
      'Oqupa no controla lo que tu IA responde, cómo usa lo que recibe ni cuánto tiempo lo guarda.',
  },
  {
    icon: 'unplug',
    title: 'Al desconectar',
    // Text 3 §6.
    text:
      'Puedes pausar o desconectar una conexión en cualquier momento desde oqupa.com; el siguiente pedido de tu IA ya no funciona. ' +
      'Desconectar no borra lo que tu IA ya recibió: para eso, usa las opciones de esa IA.',
  },
  {
    icon: 'scale',
    title: 'Quién responde',
    // Text 3 §1, §5, §5.
    text:
      'Tu IA no es parte de Oqupa. La presta otra empresa, bajo sus propias condiciones y su propia política de privacidad, que aceptas con ella. ' +
      'Lo que tu IA hace con los permisos que le diste lo hace en tu nombre, como si lo hicieras tú, y eres responsable de ello ' +
      'frente a Oqupa y a terceros conforme a los Términos de Servicio. ' +
      'Oqupa responde por el Servicio que presta, incluido comprobar en cada pedido que la conexión sigue activa y que el ' +
      'pedido está dentro de los permisos que diste.',
  },
]

/** The drawn questions. Answers say only what text 3 §3–§4 says (or the drawn price line). */
export const AI_PRIVACY_FAQ: { q: string; a: string }[] = [
  { q: '¿Puede borrar mi cuenta?', a: 'No. Eso solo lo haces tú.' },
  { q: '¿Puede pagar algo?', a: 'No. Tu IA no puede comprar ni pagar nada en Oqupa.' },
  // Text 3 §3 (the drawing's «Casi siempre» is not in the legal text).
  { q: '¿Puedo deshacer lo que hizo?', a: 'Cada cambio que haga o prepare tu IA queda en Actividad, y los que se pueden deshacer tienen Deshacer.' },
  // The drawn empty state's own line (w-ia-empty): «Conectar tu IA es gratis.» — not «En Oqupa, no», which reads as all of Oqupa.
  { q: '¿Cuesta algo?', a: 'Conectar tu IA es gratis. Tu IA puede tener su propio plan.' },
]
