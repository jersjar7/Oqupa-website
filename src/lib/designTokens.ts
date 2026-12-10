/**
 * Every design token the website defines in src/index.css, for the /tokens
 * page (build-plan UI-01). A test parses index.css and fails if this list and
 * the CSS disagree, so the page can never show a stale value.
 *
 * `concept` is the token's name in the Oqupa-social-concept design files
 * (DIRECTION.md §3, lib/ui.css) — the name the Flutter AppColors use. A colour
 * the concept does not have is left without one.
 *
 * `swatch` is written out in full (never built from a template string) so
 * Tailwind's scanner sees the class and emits the colour.
 */

export interface ColourToken {
  /** Tailwind name: `--color-<name>` in index.css, `bg-<name>` in a class. */
  name: string
  hex: string
  concept?: string
  /** Added by UI-01. */
  isNew?: boolean
  /** Another token with the same value — the name to prefer is the other one. */
  aliasOf?: string
  swatch: string
  use: string
}

export const COLOUR_TOKENS: ColourToken[] = [
  // Ground and surfaces
  { name: 'cream', hex: '#FFF9F0', concept: 'cream', swatch: 'bg-cream', use: 'Fondo de página — el único crema' },
  { name: 'background', hex: '#FFF9F0', aliasOf: 'cream', swatch: 'bg-background', use: 'Igual que cream' },
  { name: 'cream-strong', hex: '#FFF3E1', concept: 'cream2', swatch: 'bg-cream-strong', use: 'Relleno o hover sobre crema' },
  { name: 'background-secondary', hex: '#FFF3E1', aliasOf: 'cream-strong', swatch: 'bg-background-secondary', use: 'Igual que cream-strong' },
  { name: 'white', hex: '#FFFFFF', concept: 'white', swatch: 'bg-white', use: 'Tarjetas, hojas y barras' },
  { name: 'surface-muted', hex: '#F4F1EC', concept: 'muted', swatch: 'bg-surface-muted', use: 'Rellenos tranquilos' },
  { name: 'surface-strong', hex: '#E7E2DB', concept: 'strong', swatch: 'bg-surface-strong', use: 'Esqueletos y pistas' },
  { name: 'border', hex: '#E8E0D6', concept: 'border', swatch: 'bg-border', use: 'Líneas finas' },
  { name: 'separator', hex: '#D4CCC2', concept: 'sep', swatch: 'bg-separator', use: 'Divisores y bordes de campos' },
  { name: 'board', hex: '#EDEDED', swatch: 'bg-board', use: 'Solo el tablero Equipo' },

  // Text
  { name: 'ink', hex: '#1A1A1A', concept: 'ink', swatch: 'bg-ink', use: 'Texto' },
  { name: 'text-primary', hex: '#1A1A1A', aliasOf: 'ink', swatch: 'bg-text-primary', use: 'Igual que ink' },
  { name: 'ink-secondary', hex: '#5C5C5C', concept: 'ink2', swatch: 'bg-ink-secondary', use: 'Texto secundario' },
  { name: 'text-secondary', hex: '#5C5C5C', aliasOf: 'ink-secondary', swatch: 'bg-text-secondary', use: 'Igual que ink-secondary' },
  { name: 'ink-tertiary', hex: '#737373', concept: 'ink3', swatch: 'bg-ink-tertiary', use: 'Metadatos; marcador de posición solo sobre blanco' },
  { name: 'text-tertiary', hex: '#737373', aliasOf: 'ink-tertiary', swatch: 'bg-text-tertiary', use: 'Igual que ink-tertiary' },

  // Green
  { name: 'secondary', hex: '#3A6A55', concept: 'green', swatch: 'bg-secondary', use: 'Color interactivo principal: botones, seleccionado, enlaces' },
  { name: 'success', hex: '#3A6A55', aliasOf: 'secondary', swatch: 'bg-success', use: 'Igual que secondary' },
  { name: 'footer-bg', hex: '#3A6A55', aliasOf: 'secondary', swatch: 'bg-footer-bg', use: 'Pie de página' },
  { name: 'secondary-hover', hex: '#2E5544', swatch: 'bg-secondary-hover', use: 'Hover del verde' },
  { name: 'green-d', hex: '#2F5746', concept: 'green-d', isNew: true, swatch: 'bg-green-d', use: 'Texto e íconos sobre green-soft' },
  { name: 'green-soft', hex: '#E6EFEA', concept: 'green-soft', isNew: true, swatch: 'bg-green-soft', use: 'Chip seleccionado, realces tranquilos' },
  { name: 'green-soft2', hex: '#D3E3DA', concept: 'green-soft2', isNew: true, swatch: 'bg-green-soft2', use: 'Un paso más oscuro que green-soft' },
  { name: 'secondary-pale', hex: '#D7E3DC', swatch: 'bg-secondary-pale', use: 'Parte vacía del botón que se llena' },

  // Orange
  { name: 'primary', hex: '#F47843', concept: 'orange', swatch: 'bg-primary', use: 'Acento de marca: PUBLICAR, pin seleccionado' },
  { name: 'primary-hover', hex: '#E0632E', swatch: 'bg-primary-hover', use: 'Hover del naranja' },
  { name: 'orange-soft', hex: '#FDE9DF', concept: 'orange-soft', isNew: true, swatch: 'bg-orange-soft', use: 'Realce de dueño o contacto' },

  // Yellow and amber
  { name: 'accent', hex: '#FFCD60', concept: 'yellow', swatch: 'bg-accent', use: 'Fondo de insignias con texto ink' },
  { name: 'warning', hex: '#FFCD60', aliasOf: 'accent', swatch: 'bg-warning', use: 'Igual que accent' },
  { name: 'accent-hover', hex: '#F0BD4A', swatch: 'bg-accent-hover', use: 'Hover del amarillo' },
  { name: 'yellow-soft', hex: '#FFF1CC', concept: 'yellow-soft', isNew: true, swatch: 'bg-yellow-soft', use: 'Insignia de aviso, texto ink' },
  { name: 'boost', hex: '#F59E0B', concept: 'amber', swatch: 'bg-boost', use: 'Solo DESTACADO, texto ink' },
  { name: 'boost-hover', hex: '#D97706', swatch: 'bg-boost-hover', use: 'Hover de DESTACADO' },

  // Red
  { name: 'error', hex: '#E63946', concept: 'red', swatch: 'bg-error', use: 'Errores y acciones destructivas' },
  { name: 'error-strong', hex: '#C5303C', concept: 'red-d', swatch: 'bg-error-strong', use: 'Hover; texto de error sobre red-soft' },
  { name: 'red-soft', hex: '#FCE4E6', concept: 'red-soft', isNew: true, swatch: 'bg-red-soft', use: 'Fondo de insignia de error' },

  // Owner Analítica district map (ADR-058)
  { name: 'map-1', hex: '#D8E5DE', swatch: 'bg-map-1', use: 'Mapa de Analítica, el más claro' },
  { name: 'map-2', hex: '#A9C7B8', swatch: 'bg-map-2', use: 'Mapa de Analítica' },
  { name: 'map-3', hex: '#78A48F', swatch: 'bg-map-3', use: 'Mapa de Analítica' },
  { name: 'map-4', hex: '#4F826B', swatch: 'bg-map-4', use: 'Mapa de Analítica' },
  { name: 'map-5', hex: '#2C5242', swatch: 'bg-map-5', use: 'Mapa de Analítica, el más oscuro' },
  { name: 'map-empty', hex: '#F1ECE4', swatch: 'bg-map-empty', use: 'Distrito sin mostrar' },
]

export interface TypeStyle {
  name: string
  /** Name in the concept (ui.css class / DIRECTION.md), when it has one. */
  concept?: string
  isNew?: boolean
  className: string
  spec: string
  sample: string
}

/** The concept type scale (UI-01): uses the --text-* tokens in index.css. */
export const CONCEPT_TYPE_STYLES: TypeStyle[] = [
  { name: 'h1', concept: '.h1 · título de pantalla', isNew: true, className: 'font-serif font-normal text-h1', spec: 'Roboto Serif 400 · 28/34', sample: 'Casas en Piura' },
  { name: 'h2', concept: '.h2 · título de sección', isNew: true, className: 'font-serif font-normal text-h2', spec: 'Roboto Serif 400 · 22/28', sample: 'Lo que tiene' },
  { name: 'h3', concept: '.h3', isNew: true, className: 'font-serif font-normal text-h3', spec: 'Roboto Serif 400 · 19/25', sample: 'Departamento en Los Ejidos' },
  { name: 'body', concept: '.body', isNew: true, className: 'font-sans font-normal text-body', spec: 'Gotham 400 · 16/24', sample: 'Casa de dos pisos con jardín, cerca del parque.' },
  { name: 'small', concept: '.small', isNew: true, className: 'font-sans font-normal text-small text-ink-secondary', spec: 'Gotham 400 · 14/20 · ink-secondary', sample: 'Publicado hace 3 días' },
  { name: 'label', concept: '.label', isNew: true, className: 'font-sans font-medium uppercase text-label text-ink-secondary', spec: 'Gotham 500 · 13/16 · MAYÚSCULAS · 0.6 px', sample: 'Ubicación' },
  { name: 'fine', concept: '.fine', isNew: true, className: 'font-serif font-light italic text-fine text-ink-secondary', spec: 'Roboto Serif 300 cursiva · 13/18 · ink-secondary', sample: 'Los precios incluyen IGV.' },
  { name: 'button', concept: '.btn', isNew: true, className: 'font-sans font-bold uppercase text-button', spec: 'Gotham 700 · 15 · MAYÚSCULAS · 1 px', sample: 'Contactar' },
  { name: 'button-sm', concept: '.btn.sm', isNew: true, className: 'font-sans font-bold uppercase text-button-sm', spec: 'Gotham 700 · 13 · MAYÚSCULAS · 1 px', sample: 'Ver lista' },
]

/** The website's existing text styles (Oqupa-website/CLAUDE.md "Text Styles"). */
export const SITE_TYPE_STYLES: TypeStyle[] = [
  { name: 'Header 1', className: 'font-serif text-[28px] font-normal', spec: 'Roboto Serif 400 · 28', sample: 'Mis Propiedades' },
  { name: 'Header 2', className: 'font-sans text-[22px] font-medium', spec: 'Gotham 500 · 22', sample: 'Propiedades Activas' },
  { name: 'Subhead', className: 'font-sans text-sm font-medium uppercase tracking-wide', spec: 'Gotham 500 · 14 · MAYÚSCULAS', sample: 'Precio' },
  { name: 'Body', className: 'text-base', spec: 'Gotham 400 · 16', sample: 'Describe tu propiedad en pocas palabras.' },
  { name: 'Caption', className: 'font-serif text-xs font-light italic', spec: 'Roboto Serif 300 cursiva · 12', sample: 'Actualizado el 10 de diciembre' },
  { name: 'Legal', className: 'font-serif text-xs font-light', spec: 'Roboto Serif 300 · 12', sample: 'Política de privacidad' },
  { name: 'Button', className: 'font-sans text-base font-bold uppercase tracking-[1px]', spec: 'Gotham 700 · 16 · MAYÚSCULAS · 1 px', sample: 'Publicar' },
]

export interface SizeToken {
  /** CSS custom property in index.css. */
  variable: string
  value: string
  concept: string
  className: string
  use: string
}

export const RADIUS_TOKENS: SizeToken[] = [
  { variable: '--radius-chip', value: '12px', concept: 'r-s', className: 'rounded-chip', use: 'Chips, campos' },
  { variable: '--radius-card', value: '20px', concept: 'r-m', className: 'rounded-card', use: 'Tarjetas' },
  { variable: '--radius-sheet', value: '28px', concept: 'r-l', className: 'rounded-sheet', use: 'Hojas y ventanas' },
]

export const SPACING_TOKENS: SizeToken[] = [
  { variable: '--spacing-tap', value: '48px', concept: 'touch target ≥ 48', className: 'size-tap', use: 'Área táctil mínima' },
  { variable: '--spacing-gutter-phone', value: '20px', concept: 'side padding (phone)', className: 'w-gutter-phone', use: 'Margen lateral en celular' },
  { variable: '--spacing-gutter-web', value: '32px', concept: 'side padding (web) 32', className: 'w-gutter-web', use: 'Margen lateral en computadora' },
  { variable: '--spacing-gutter-web-lg', value: '48px', concept: 'side padding (web) 48', className: 'w-gutter-web-lg', use: 'Margen lateral amplio' },
]

export const SHADOW_TOKENS: SizeToken[] = [
  { variable: '--shadow-card', value: '0 1px 2px rgba(26, 26, 26, 0.05), 0 8px 24px rgba(26, 26, 26, 0.06)', concept: 'sh-card', className: 'shadow-card', use: 'Tarjetas sobre crema' },
  { variable: '--shadow-float', value: '0 2px 6px rgba(26, 26, 26, 0.08), 0 12px 32px rgba(26, 26, 26, 0.16)', concept: 'sh-float', className: 'shadow-float', use: 'Lo que flota sobre el mapa' },
]

