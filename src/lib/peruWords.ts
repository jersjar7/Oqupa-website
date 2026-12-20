// PE-10 (ADR-096): the sentences that change when Oqupa opens to all of Peru.
// Each takes the `peruWide` switch (config/capabilities) so the old Piura
// wording stays until PROD-7 puts the switch live. Words that are true either
// way carry no switch and simply do not name Piura. The app has the same
// sentences (lib/ui/.../first_run_words.dart, realtor/zones_words.dart).

/** The landing headline, one entry per line. «Tu próxima casa, en un mapa.» is the app's A1 title. */
export function heroTitleLines(peruWide: boolean): string[] {
  return peruWide
    ? ['Tu próxima casa,', 'en un mapa.']
    : ['Todas las Propiedades', 'de Piura, en un', 'Solo Lugar.']
}

/** The banner at the foot of the landing page. */
export function marketBannerWords(peruWide: boolean): string {
  return peruWide
    ? 'Oqupa empezó en Piura. Hoy puedes publicar desde cualquier lugar del Perú.'
    : 'Lanzamos en Piura y aprendemos de nuestros clientes antes de expandirnos a más departamentos.'
}

/** The sentence under «¿En qué distritos trabajas?». */
export function zonesIntro(peruWide: boolean): string {
  return peruWide
    ? 'Elige todos los que apliquen.'
    : 'Oqupa cubre todo el departamento de Piura. Elige todos los que apliquen.'
}
