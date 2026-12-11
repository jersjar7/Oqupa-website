import { useState, type ComponentProps, type ReactNode } from 'react'
import {
  Bell, Briefcase, CreditCard, Folder, House, IdCard, Building2, Inbox, LifeBuoy, Map as MapIcon,
  Plus, RotateCw, Settings, ShieldCheck, Users, ChevronDown,
} from 'lucide-react'
import {
  AccountMenu, AgencySwitcher, BackLink, BarChart, Button, Checkbox, ChoiceGroup, CodeField,
  ConfirmDialog, DataRow, DataTable, DraftSaveStatus, EmptyState, FillingButton, FilterChip,
  IconButton, MenuChip, NavItem, NumberField, OfflineBanner, PageSkeleton, PeriodMenu, PhoneField,
  RowMenu, SearchBox, SegmentedControl, StepHeader, Switch, TableLoadingRows, TagChip, TextField,
  ToastProvider, ToastView, Tooltip, useToast, Banner,
} from '@/app/components/ui'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import type { CodeStatus } from '@/app/components/ui/CodeField'
import type { Period } from '@/app/components/ui/PeriodMenu'
import type { SearchResult } from '@/app/components/ui/SearchBox'
import type { FillStatus } from '@/app/components/ui/FillingButton'

/**
 * /components — every component of the concept library, part I (build-plan
 * UI-03), in every state drawn on the concept boards (web/b1.js, b-w-*), with
 * each board's rules. Built on staging and in local development only; the
 * route and this chunk do not exist in the production build (App.tsx).
 *
 * Hover / keyboard focus / pressed are drawn with the components' `demo`
 * prop; everything is also live — hover, Tab and click work for real.
 */

const noop = () => {}

function Board({ id, title, sub, rules, children }: { id: string; title: string; sub: string; rules: string[]; children: ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-6">
      <h2 className="font-serif text-h2 font-normal text-ink">{title}</h2>
      <p className="mt-1 max-w-[720px] text-body text-ink-secondary">{sub}</p>
      <div className="mt-5 flex flex-col gap-6">{children}</div>
      <div className="mt-6 flex flex-col gap-2 rounded-[18px] bg-white p-5 inset-ring-1 inset-ring-border">
        <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-secondary">Reglas</p>
        <ul className="flex flex-col gap-2">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5 text-[15.5px] leading-[21px] text-ink">
              <span aria-hidden="true" className="mt-[7px] size-[7px] shrink-0 rounded-full bg-secondary" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div>
      {title && <p className="mb-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-secondary">{title}</p>}
      {children}
    </div>
  )
}

function Grid({ cols = 'sm:grid-cols-2 lg:grid-cols-4', children }: { cols?: string; children: ReactNode }) {
  return <div className={`grid grid-cols-1 gap-4 ${cols}`}>{children}</div>
}

function Cell({ label, note, cream = false, minH = 'min-h-[96px]', align = 'items-center justify-center', testId, children }: {
  label: string; note?: string; cream?: boolean; minH?: string; align?: string; testId?: string; children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{label}</p>
      <div data-testid={testId} className={`relative flex ${align} ${minH} rounded-[18px] p-4 inset-ring-1 inset-ring-border ${cream ? 'bg-cream' : 'bg-white'}`}>
        {children}
      </div>
      {note && <p className="text-[15px] leading-5 text-ink-secondary">{note}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- boards

function ButtonsBoard() {
  const rows = [
    { name: 'Principal · verde', use: 'Enviar, Siguiente', variant: 'main' as const, label: 'Enviar', why: 'Escribe un mensaje' },
    { name: 'Publicar · naranja', use: 'Solo PUBLICAR', variant: 'publish' as const, label: 'Publicar', why: 'Falta el precio' },
    { name: 'Contorno', use: 'Cancelar, Ver perfil', variant: 'outline' as const, label: 'Cancelar', why: 'Mientras se guarda' },
    { name: 'Texto', use: 'Ahora no, Cambiar', variant: 'ghost' as const, label: 'Ahora no', why: 'Mientras se envía' },
    { name: 'Destructivo', use: 'Quitar, Eliminar', variant: 'destructive' as const, label: 'Quitar', why: 'No se quita a la administradora' },
  ]
  const states = ['Normal', 'Hover', 'Foco', 'Presionado', 'Cargando', 'Desactivado']
  return (
    <Board
      id="botones"
      title="Botones"
      sub="Cada botón de oqupa.com en los seis estados que producen un mouse y un teclado."
      rules={[
        'Hover oscurece el relleno un paso (verde → verde oscuro, naranja → naranja quemado; contorno y texto reciben un verde suave) y muestra la mano. Nada se mueve.',
        'El foco del teclado es un anillo verde de 2 px con un espacio blanco de 3 px, solo al usar Tab — nunca al hacer clic.',
        'Presionado es un paso más oscuro que hover y se hunde 2%. Cargando pone un spinner antes del texto después de 300 ms; el ancho no cambia y los clics se ignoran.',
        'Desactivado es un relleno apagado sin sombra, nunca un botón desvanecido, y una línea debajo dice qué falta.',
      ]}
    >
      <div className="flex flex-col gap-6">
        {rows.map((r) => (
          <div key={r.variant} className="rounded-[18px] bg-white p-4 inset-ring-1 inset-ring-border">
            <p className="font-sans text-base font-medium text-ink">{r.name}</p>
            <p className="text-[15px] leading-5 text-ink-secondary">{r.use}</p>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
              {states.map((s, i) => (
                <div key={s} className="flex min-w-0 flex-col items-start gap-2">
                  <span className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{s}</span>
                  <Button
                    variant={r.variant}
                    className="w-[140px] px-3"
                    demo={i === 1 ? 'hover' : i === 2 ? 'focus' : i === 3 ? 'pressed' : undefined}
                    isLoading={i === 4}
                    disabled={i === 5}
                    reason={i === 5 ? r.why : undefined}
                  >
                    {r.label}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="max-w-[340px]">
          <Cell label="Cargando · en vivo" note="Ancho al contenido: no crece con el círculo" testId="live-loading"><LiveLoading /></Cell>
        </div>
      </div>
    </Board>
  )
}

function LiveLoading() {
  const [busy, setBusy] = useState(false)
  return (
    <Button variant="main" isLoading={busy} onClick={() => { setBusy(true); setTimeout(() => setBusy(false), 2500) }}>
      Enviar
    </Button>
  )
}

function IconNavBoard() {
  const pages = [
    { id: 'props', label: 'Mis propiedades', icon: <House className="size-[19px]" />, count: 3, onSelect: noop },
    { id: 'pay', label: 'Pagos', icon: <CreditCard className="size-[19px]" />, onSelect: noop },
    { id: 'notif', label: 'Notificaciones', icon: <Bell className="size-[19px]" />, onSelect: noop },
    { id: 'priv', label: 'Ubicación y privacidad', icon: <ShieldCheck className="size-[19px]" />, onSelect: noop },
    { id: 'settings', label: 'Ajustes', icon: <Settings className="size-[19px]" />, onSelect: noop },
    { id: 'help', label: 'Ayuda', icon: <LifeBuoy className="size-[19px]" />, onSelect: noop },
  ]
  const work = [
    { id: 'asesor', label: 'Soy asesor', icon: <IdCard className="size-[19px]" />, onSelect: noop },
    { id: 'negocio', label: 'Oqupa Negocio para inmobiliarias', icon: <Building2 className="size-[19px]" />, onSelect: noop },
  ]
  const person = { name: 'Carmen Silva', subtitle: 'Celular confirmado' }
  return (
    <Board
      id="barra"
      title="Barra superior, botones de ícono y menú de cuenta"
      sub="Los enlaces de arriba de cada página, la campana y el menú detrás de la foto."
      rules={[
        'Hover solo agrega un fondo suave; la página actual mantiene su verde. Los números van dentro del enlace y se borran al abrir la página.',
        'El menú de cuenta es el mismo que Tu menú: la persona, seis páginas, los dos enlaces de trabajo y Cerrar sesión al final. Se abre con clic, no con hover.',
        '↑ ↓ mueven entre filas, Enter abre, Esc o un clic afuera lo cierran y devuelven el foco a la foto.',
      ]}
    >
      <Group title="Enlaces de la barra">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-5">
          <Cell label="Normal"><NavItem kind="top" to="#" icon={<MapIcon />} label="Mapa" /></Cell>
          <Cell label="Hover"><NavItem kind="top" to="#" icon={<MapIcon />} label="Mapa" demo="hover" /></Cell>
          <Cell label="Página actual"><NavItem kind="top" to="#" icon={<MapIcon />} label="Mapa" current /></Cell>
          <Cell label="Foco del teclado"><NavItem kind="top" to="#" icon={<MapIcon />} label="Mapa" demo="focus" /></Cell>
          <Cell label="Con número" note="Se borra al abrirla"><NavItem kind="top" to="#" icon={<Briefcase />} label="Negocio" count={3} /></Cell>
        </Grid>
      </Group>
      <Group title="Botón de ícono · campana">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-5">
          <Cell label="Normal"><IconButton label="Notificaciones" icon={<Bell />} /></Cell>
          <Cell label="Hover"><IconButton label="Notificaciones" icon={<Bell />} demo="hover" /></Cell>
          <Cell label="Foco del teclado"><IconButton label="Notificaciones" icon={<Bell />} demo="focus" /></Cell>
          <Cell label="Presionado"><IconButton label="Notificaciones" icon={<Bell />} demo="pressed" /></Cell>
          <Cell label="Algo nuevo" note="Un punto, nunca un número"><IconButton label="Notificaciones" icon={<Bell />} hasNew /></Cell>
        </Grid>
      </Group>
      <Group title="Menú de cuenta">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr]">
          <Cell label="Cerrado"><AccountMenu person={person} pages={pages} workLinks={work} onSignOut={noop} /></Cell>
          <Cell label="Hover"><AccountMenu person={person} pages={pages} workLinks={work} onSignOut={noop} demo="hover" /></Cell>
          <Cell label="Abierto · una fila con hover, otra con foco" cream minH="min-h-[480px]" align="items-start justify-center">
            <AccountMenu person={person} pages={pages} workLinks={work} onSignOut={noop} defaultOpen inline demoHoverId="props" demoFocusId="pay" />
          </Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function InputsBoard() {
  const [phone, setPhone] = useState('987654')
  const [phoneShort, setPhoneShort] = useState('98765')
  return (
    <Board
      id="campos"
      title="Campos de texto, celular y números"
      sub="Campos en el ingreso, Publicar, el equipo y el pago. La etiqueta va arriba; la ayuda o el error, abajo."
      rules={[
        'Hover oscurece el borde; el foco es un borde verde de 2 px. Los errores aparecen al salir del campo o al presionar Siguiente — nunca mientras la persona escribe — y se borran con la siguiente tecla válida.',
        'Cada error es rojo de alerta con una línea corta en español debajo del campo. Los campos de solo lectura y desactivados van apagados, sin borde, y dicen por qué debajo.',
      ]}
    >
      <Group title="Texto">
        <Grid>
          <Cell label="Vacío" align="items-start"><TextField label="Nombre" placeholder="Ej. Carmen Silva" /></Cell>
          <Cell label="Hover" align="items-start"><TextField label="Nombre" placeholder="Ej. Carmen Silva" demo="hover" /></Cell>
          <Cell label="Foco" align="items-start"><TextField label="Nombre" defaultValue="Carmen" demo="focus" /></Cell>
          <Cell label="Error" align="items-start"><TextField label="Nombre" placeholder="Ej. Carmen Silva" error="Escribe tu nombre" /></Cell>
        </Grid>
      </Group>
      <Group title="Celular y bloqueados">
        <Grid>
          <Cell label="Celular · escribiendo" align="items-start" testId="live-phone"><PhoneField label="Celular" value={phone} onValueChange={setPhone} demo="focus" /></Cell>
          <Cell label="Celular · error" align="items-start"><PhoneField label="Celular" value={phoneShort} onValueChange={setPhoneShort} showErrors /></Cell>
          <Cell label="Solo lectura" align="items-start"><TextField label="Recibo a nombre de" value="Sol del Norte S.A.C." readOnly hint="Viene de tu RUC." /></Cell>
          <Cell label="Desactivado" align="items-start"><TextField label="Correo" value="tu@example.com" disabled hint="Se cambia desde Ajustes." /></Cell>
        </Grid>
      </Group>
      <Group title="Precio y área · comas al escribir (ADR-061)">
        <Grid>
          <Cell label="Escribiendo" note="Coma en el 4.º dígito · escribe aquí" align="items-start"><NumberField label="Precio de venta" prefix="US$" initialValue={250000} demo="focus" /></Cell>
          <Cell label="Área" note="Un punto para los decimales" align="items-start"><NumberField label="Área total" suffix="m²" initialValue={160.5} /></Cell>
          <Cell label="Falta" note="Se muestra al presionar Siguiente" align="items-start"><NumberField label="Precio de venta" prefix="US$" placeholder="Ej. 96,000" validate={(t) => (t ? null : 'Escribe el precio')} showErrors /></Cell>
          <Cell label="Inusual" note="Avisa, no bloquea" align="items-start"><NumberField label="Precio de venta" prefix="US$" initialValue={950} warning="¿US$ 950 para una casa? Revísalo." /></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function LiveCode() {
  const [status, setStatus] = useState<CodeStatus>('idle')
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <CodeField
        status={status}
        onInput={() => setStatus('idle')}
        onComplete={(c) => {
          setStatus('checking')
          setTimeout(() => setStatus(c === '482910' ? 'right' : 'wrong'), 900)
        }}
        onSuccessShown={() => setTimeout(() => setStatus('idle'), 1200)}
      />
      <p className="text-[15px] leading-5 text-ink-secondary">Prueba 482910 (correcto) u otro código.</p>
    </div>
  )
}

function CodeBoard() {
  const W = (s: CodeStatus, code = '', extra: Partial<ComponentProps<typeof CodeField>> = {}) => (
    <CodeField status={s} initialCode={code} onComplete={noop} {...extra} />
  )
  return (
    <Board
      id="codigo"
      title="Código de seis dígitos"
      sub="Ingreso con celular en la web (la ventana Entrar). El código se revisa solo cuando llega el sexto dígito."
      rules={[
        'Un solo campo para los seis dígitos, para que el autocompletado del SMS y pegar llenen todo el código a la vez. Solo acepta dígitos.',
        'No hay botón: el código se revisa en cuanto llega el sexto dígito.',
        'Si Google se niega a enviar, la ventana muestra la línea de ADR-056 sobre los datos móviles y la app — no un error genérico.',
      ]}
    >
      <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
        <Cell label="Vacío">{W('idle')}</Cell>
        <Cell label="Escribiendo">{W('idle', '482')}</Cell>
        <Cell label="Revisando">{W('checking', '482910')}</Cell>
        <Cell label="Incorrecto" note="Se sacude una vez en 300 ms y se borra">{W('wrong', '482917')}</Cell>
        <Cell label="Correcto" note="La ventana se cierra después de 400 ms">{W('right', '482910')}</Cell>
        <Cell label="Google bloquea (ADR-056)">{W('blocked')}</Cell>
        <Cell label="Después de 1 min (ADR-056)" note="Abre: Enviar otro · Cambiar número">{W('idle', '', { showHelpNow: true })}</Cell>
        <Cell label="Enviado de nuevo" cream><ToastView kind="done" message="Te enviamos otro código" /></Cell>
        <Cell label="En vivo · pruébalo" testId="live-code">{<LiveCode />}</Cell>
      </Grid>
    </Board>
  )
}

const RECENTS: SearchResult[] = [
  { id: 'r1', kind: 'zone', title: 'Los Ejidos', subtitle: 'Piura' },
  { id: 'r2', kind: 'agency', title: 'Sol del Norte', subtitle: 'Inmobiliaria' },
]
const PLACES: SearchResult[] = [
  { id: 'z1', kind: 'zone', title: 'Los Ejidos', subtitle: 'Piura · 34 propiedades' },
  { id: 'z2', kind: 'zone', title: 'Los Ejidos del Norte', subtitle: 'Piura · 12 propiedades' },
  { id: 'z3', kind: 'zone', title: 'Castilla', subtitle: 'Piura · 51 propiedades' },
  { id: 'a1', kind: 'agency', title: 'Sol del Norte', subtitle: 'Inmobiliaria' },
  { id: 'p1', kind: 'agent', title: 'Jorge Ramírez', subtitle: 'Asesor · Sol del Norte' },
]
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const fakeSearch = (q: string) =>
  new Promise<SearchResult[]>((r) => setTimeout(() => r(PLACES.filter((p) => fold(p.title).split(/\s+/).some((w) => w.startsWith(fold(q).split(/\s+/)[0] ?? '')) && fold(p.title).includes(fold(q)))), 500))
const never = () => new Promise<SearchResult[]>(noop)

/** The first search fails; Reintentar then finds it. */
function LiveSearchRetry() {
  const [tries, setTries] = useState(0)
  return (
    <SearchBox
      recents={RECENTS}
      search={async (q) => {
        setTries((n) => n + 1)
        if (tries === 0) throw new Error('offline')
        return fakeSearch(q)
      }}
      onOpen={noop}
      onOpenAll={noop}
    />
  )
}

function SearchBoard() {
  return (
    <Board
      id="buscar"
      title="Buscar"
      sub="La búsqueda de la barra superior encuentra zonas, inmobiliarias y asesores. Los resultados aparecen en un panel debajo."
      rules={[
        'Las sugerencias se actualizan 200 ms después de la última tecla; las letras que coinciden van en negrita. ↑ ↓ mueven, Enter abre la fila resaltada (o todas las coincidencias si no hay ninguna), Esc cierra y mantiene el texto.',
        'Un clic afuera cierra el panel. El mapa de atrás no se mueve hasta elegir un resultado.',
      ]}
    >
      <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
        <Cell label="En reposo · en vivo" note="Escribe «los ej» o «cast»" cream minH="min-h-[300px]" align="items-start" testId="live-search"><SearchBox recents={RECENTS} search={fakeSearch} onOpen={noop} onOpenAll={noop} /></Cell>
        <Cell label="Foco · recientes" cream minH="min-h-[300px]" align="items-start"><SearchBox recents={RECENTS} search={fakeSearch} onOpen={noop} onOpenAll={noop} defaultOpen inline /></Cell>
        <Cell label="Escribiendo · flechas" note="↓ mueve el gris; Enter lo abre" cream minH="min-h-[300px]" align="items-start"><SearchBox recents={RECENTS} search={fakeSearch} onOpen={noop} onOpenAll={noop} initialQuery="los ej" defaultOpen inline /></Cell>
        <Cell label="Esperando" note="Filas grises después de 300 ms, nunca un spinner" cream minH="min-h-[300px]" align="items-start"><SearchBox recents={RECENTS} search={never} onOpen={noop} onOpenAll={noop} initialQuery="chulu" defaultOpen inline /></Cell>
        <Cell label="Sin resultados" cream minH="min-h-[300px]" align="items-start"><SearchBox recents={RECENTS} search={async () => []} onOpen={noop} onOpenAll={noop} initialQuery="lima" defaultOpen inline /></Cell>
        <Cell label="Sin conexión" cream minH="min-h-[300px]" align="items-start"><SearchBox recents={RECENTS} search={fakeSearch} onOpen={noop} onOpenAll={noop} offline defaultOpen inline /></Cell>
        <Cell label="No se pudo buscar · en vivo" note="Escribe «cast»: falla una vez; Reintentar la encuentra" cream minH="min-h-[300px]" align="items-start" testId="live-search-retry"><LiveSearchRetry /></Cell>
      </Grid>
    </Board>
  )
}

function ChipsBoard() {
  const [casas, setCasas] = useState(true)
  const [price, setPrice] = useState<string | null>('US$ 80k – 150k')
  const [seg, setSeg] = useState<'7' | '30' | 'all'>('30')
  const [tags, setTags] = useState(['Nuevas esta semana', 'Castilla'])
  const segOpts = [{ value: '7' as const, label: '7 días' }, { value: '30' as const, label: '30 días' }, { value: 'all' as const, label: 'Todo' }]
  const pricePanel = (close: () => void) => (
    <div className="flex flex-col gap-2.5">
      <div className="flex gap-2">
        <input aria-label="Precio mínimo" placeholder="Mín." className="h-11 w-full min-w-0 rounded-chip bg-white px-3 text-[15px] outline-none inset-ring-1 inset-ring-separator placeholder:text-ink-tertiary focus:inset-ring-2 focus:inset-ring-secondary" />
        <input aria-label="Precio máximo" placeholder="Máx." className="h-11 w-full min-w-0 rounded-chip bg-white px-3 text-[15px] outline-none inset-ring-1 inset-ring-separator placeholder:text-ink-tertiary focus:inset-ring-2 focus:inset-ring-secondary" />
      </div>
      <Button variant="main" size="sm" className="h-11! w-full" onClick={() => { setPrice('US$ 80k – 150k'); close() }}>Aplicar</Button>
    </div>
  )
  return (
    <Board
      id="chips"
      title="Chips, filtros y control segmentado"
      sub="Filtros rápidos sobre el mapa, los menús de filtro que abren y el cambio de periodo en Números."
      rules={[
        'Los chips cambian con un clic; un chip elegido es verde con un check. Un chip de menú abre un panel debajo, se aplica con Aplicar y luego muestra el valor que tiene. Esc cierra sin aplicar.',
        'El indicador del control segmentado se desliza a la nueva opción en 200 ms y los números de abajo cambian sin recargar la página.',
      ]}
    >
      <Group title="Chip de filtro">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-5">
          <Cell label="Normal"><FilterChip selected={false} onToggle={noop}>Casas</FilterChip></Cell>
          <Cell label="Hover"><FilterChip selected={false} onToggle={noop} demo="hover">Casas</FilterChip></Cell>
          <Cell label="Elegido · en vivo"><FilterChip selected={casas} onToggle={() => setCasas(!casas)}>Casas</FilterChip></Cell>
          <Cell label="Foco del teclado"><FilterChip selected={false} onToggle={noop} demo="focus">Casas</FilterChip></Cell>
          <Cell label="Sin resultados" note="Apagado, y dice por qué"><FilterChip selected={false} onToggle={noop} unavailableReason="No hay locales aquí">Locales</FilterChip></Cell>
        </Grid>
      </Group>
      <Group title="Chip de menú y su panel">
        <Grid>
          <Cell label="Cerrado" cream minH="min-h-[230px]"><MenuChip label="Precio" renderPanel={pricePanel} /></Cell>
          <Cell label="Abierto" cream minH="min-h-[230px]" align="items-start justify-center"><MenuChip label="Precio" defaultOpen inline renderPanel={pricePanel} /></Cell>
          <Cell label="Aplicado · en vivo" note="Muestra el valor que tiene" cream minH="min-h-[230px]"><MenuChip label="Precio" valueLabel={price} renderPanel={(close) => (
            <div className="flex flex-col gap-2.5">
              <p className="text-[15px] text-ink-secondary">{price ?? 'Sin filtro'}</p>
              <Button variant="outline" size="sm" className="h-11! w-full" onClick={() => { setPrice(null); close() }}>Quitar filtro</Button>
              {pricePanel(close)}
            </div>
          )} /></Cell>
          <Cell label="Etiqueta · hover en ×" note="Se quita con un clic; sin confirmar" cream minH="min-h-[230px]">
            <div className="flex flex-col items-center gap-2.5">
              {tags.map((t, i) => <TagChip key={t} demo={i === 1 ? 'hover' : undefined} onRemove={() => setTags(tags.filter((x) => x !== t))}>{t}</TagChip>)}
              {tags.length < 2 && <Button variant="ghost" size="sm" onClick={() => setTags(['Nuevas esta semana', 'Castilla'])}>Volver a ponerlas</Button>}
            </div>
          </Cell>
        </Grid>
      </Group>
      <Group title="Control segmentado · periodo en Números">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Normal · en vivo"><SegmentedControl label="Periodo" options={segOpts} value={seg} onChange={setSeg} /></Cell>
          <Cell label="Hover en otra"><SegmentedControl label="Periodo" options={segOpts} value="30" onChange={noop} demoHover="7" /></Cell>
          <Cell label="Foco del teclado" note="← → mueven la opción"><SegmentedControl label="Periodo" options={segOpts} value="30" onChange={noop} demoFocus="30" /></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function ControlsBoard() {
  const toast = useToast()
  const [on, setOn] = useState(true)
  const [fail, setFail] = useState(false)
  const [checks, setChecks] = useState([true, false, true])
  const all = checks.every(Boolean) ? true : checks.some(Boolean) ? 'mixed' as const : false
  const [status, setStatus] = useState<'available' | 'reserved'>('available')
  const statusOpts = [
    { value: 'available' as const, title: 'Disponible', description: 'Recibe contactos', dot: 'green' as const },
    { value: 'reserved' as const, title: 'Reservada', description: 'Sin contactos nuevos', dot: 'yellow' as const },
  ]
  const reserved = [statusOpts[1]!]
  const available = [statusOpts[0]!]
  return (
    <Board
      id="controles"
      title="Interruptores, casillas y opciones"
      sub="Ajustes que se guardan solos, listas donde se pueden marcar varias y opciones de una entre varias."
      rules={[
        'Los interruptores actúan al instante (sin botón Guardar): el círculo se desliza en 150 ms y el ajuste se guarda; si falla, vuelve y un aviso dice «No se pudo guardar».',
        'Espacio cambia un interruptor o casilla con foco; la etiqueta es parte del área de clic. Un guardado fallido vuelve con una línea roja; los controles desactivados van apagados y dicen por qué debajo.',
      ]}
    >
      <Group title="Interruptor · se guarda solo">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-6">
          <Cell label="Apagado"><Switch label="Avisos" hideLabel checked={false} onChange={noop} /></Cell>
          <Cell label="Encendido"><Switch label="Avisos" hideLabel checked onChange={noop} /></Cell>
          <Cell label="Hover"><Switch label="Avisos" hideLabel checked={false} onChange={noop} demo="hover" /></Cell>
          <Cell label="Foco del teclado"><Switch label="Avisos" hideLabel checked onChange={noop} demo="focus" /></Cell>
          <Cell label="No se pudo guardar" note="Volvió; también un aviso"><Switch label="Avisos" hideLabel checked={false} onChange={noop} demoFailed /></Cell>
          <Cell label="Desactivado"><Switch label="Avisos" hideLabel checked={false} onChange={noop} disabledReason="Solo administradores" /></Cell>
        </Grid>
      </Group>
      <Group title="Casilla · varias">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-6">
          <Cell label="Sin marcar"><Checkbox label="Casa" hideLabel checked={false} onChange={noop} /></Cell>
          <Cell label="Marcada"><Checkbox label="Casa" hideLabel checked onChange={noop} /></Cell>
          <Cell label="Algunas · «Todas»"><Checkbox label="Todas" hideLabel checked="mixed" onChange={noop} /></Cell>
          <Cell label="Hover"><Checkbox label="Casa" hideLabel checked={false} onChange={noop} demo="hover" /></Cell>
          <Cell label="Foco del teclado"><Checkbox label="Casa" hideLabel checked onChange={noop} demo="focus" /></Cell>
          <Cell label="Desactivada"><Checkbox label="Casa" hideLabel checked={false} onChange={noop} disabledReason="Ya está en el grupo" /></Cell>
        </Grid>
      </Group>
      <Group title="Casillas en una lista · en vivo">
        <Grid cols="sm:grid-cols-2">
          <Cell label="«Todas» y tres propiedades" align="items-start justify-start">
            <div className="flex flex-col gap-1">
              <Checkbox label="Todas" checked={all} onChange={(v) => setChecks(checks.map(() => v))} />
              {['Casa en Castilla', 'Departamento en Piura', 'Terreno en Sullana'].map((t, i) => (
                <span key={t} className="pl-6"><Checkbox label={t} checked={checks[i]!} onChange={(v) => setChecks(checks.map((c, k) => (k === i ? v : c)))} /></span>
              ))}
            </div>
          </Cell>
        </Grid>
      </Group>
      <Group title="Opción · estado de una propiedad">
        <Grid>
          <Cell label="Sin elegir"><ChoiceGroup label="Estado" options={reserved} value={'none' as 'reserved'} onChange={noop} /></Cell>
          <Cell label="Hover"><ChoiceGroup label="Estado" options={reserved} value={'none' as 'reserved'} onChange={noop} demoHover="reserved" /></Cell>
          <Cell label="Elegida"><ChoiceGroup label="Estado" options={available} value="available" onChange={noop} /></Cell>
          <Cell label="Foco del teclado" note="↑ ↓ mueven, Espacio elige"><ChoiceGroup label="Estado" options={reserved} value={'none' as 'reserved'} onChange={noop} demoFocus="reserved" /></Cell>
        </Grid>
        <div className="mt-4 max-w-[340px]">
          <Cell label="En vivo"><ChoiceGroup label="Estado" options={statusOpts} value={status} onChange={setStatus} /></Cell>
        </div>
      </Group>
      <Group title="En una fila · toda la fila se puede pulsar">
        <Grid cols="sm:grid-cols-2">
          <Cell label="Normal · en vivo"><Switch label="Avisarme de nuevas en Castilla" checked={on} onChange={(v) => setOn(v)} /></Cell>
          <Cell label="Hover"><Switch label="Avisarme de nuevas en Castilla" checked onChange={noop} demo="hover" /></Cell>
          <Cell label="Falla al guardar · en vivo" note="Se desliza, vuelve y avisa">
            <Switch
              label="Avisos por correo"
              checked={fail}
              onChange={() => new Promise<void>((_, reject) => setTimeout(() => reject(new Error('demo')), 700))}
              onError={() => { setFail(false); toast.show({ kind: 'error', message: 'No se pudo guardar', action: { label: 'Reintentar', onClick: noop } }) }}
            />
          </Cell>
          <Cell label="Desactivado con motivo"><Switch label="Avisos en el navegador" checked={false} onChange={noop} disabledReason="Actívalos en tu navegador" /></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function StatusChip() {
  return (
    <button
      type="button"
      onClick={noop}
      className="inline-flex h-[30px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.6px] text-ink inset-ring-1 inset-ring-border hover:bg-white"
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-secondary" />Disponible<ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
    </button>
  )
}

function ListingCells({ price, place, demoButton }: { price: string; place: string; demoButton?: 'hover' }) {
  return (
    <>
      <td>
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-10 w-14 shrink-0 rounded-[8px] bg-green-soft2" />
          <span>
            <span className="block whitespace-nowrap font-medium">{price}</span>
            <span className="block whitespace-nowrap text-[13px] text-ink-secondary">{place}</span>
          </span>
        </span>
      </td>
      <td><StatusChip /></td>
      <td>312</td>
      <td>41</td>
      <td className="text-right">
        <span className="inline-flex items-center gap-1">
          <Button variant="main" size="sm" demo={demoButton} className="h-[38px]! px-3.5! text-[12.5px]!">Ver números</Button>
          <RowMenu onEdit={noop} onShare={noop} onBoost={noop} onPreview={noop} onDelete={noop} />
        </span>
      </td>
    </>
  )
}

function TableBoard() {
  const cols = ['Propiedad', 'Estado', 'Se mostró', 'La abrieron', '']
  return (
    <Board
      id="tabla"
      title="Filas de tabla"
      sub="Mis propiedades, Equipo y Propiedades de una inmobiliaria son tablas. Cada fila es una propiedad o una persona."
      rules={[
        'Hover tiñe toda la fila y oscurece su botón principal; un clic en la fila abre la propiedad, el chip abre su menú de estado, ⋯ abre el menú de la fila. Tab mueve fila por fila con un anillo verde.',
        'Cargando muestra cuatro filas grises con la forma de las reales. El menú ⋯ es el de Mis propiedades: Editar, Compartir, Destacar, Ver como la ven, Eliminar. Solo Eliminar pregunta antes.',
      ]}
    >
      <Group title="Normal · hover · foco del teclado">
        <DataTable columns={cols} label="Mis propiedades">
          <DataRow label="Casa en Castilla, US$ 85,000" onOpen={noop}><ListingCells price="US$ 85,000" place="Casa · Castilla" /></DataRow>
          <DataRow label="Departamento en Piura, S/ 1,200 al mes" onOpen={noop} demo="hover"><ListingCells price="S/ 1,200/mes" place="Departamento · Piura" demoButton="hover" /></DataRow>
          <DataRow label="Terreno en Sullana, US$ 40,000" onOpen={noop} demo="focus"><ListingCells price="US$ 40,000" place="Terreno · Sullana" /></DataRow>
        </DataTable>
      </Group>
      <Group title="Cargando">
        <DataTable columns={cols}><TableLoadingRows columns={5} /></DataTable>
      </Group>
      <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
        <Cell label="Menú de la fila · ⋯ abierto" cream minH="min-h-[300px]" align="items-start justify-center">
          <RowMenu onEdit={noop} onShare={noop} onBoost={noop} onPreview={noop} onDelete={noop} defaultOpen inline demoHoverId="edit" />
        </Cell>
        <Cell label="Vacía" minH="min-h-[300px]">
          <EmptyState icon="house" title="Aún no publicas nada" action={{ label: 'Publicar', variant: 'publish', onClick: noop, icon: <Plus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.6} /> }} />
        </Cell>
        <Cell label="No se pudo cargar" minH="min-h-[300px]">
          <EmptyState icon="offline" tone="muted" title="No pudimos cargar esto" action={{ label: 'Reintentar', variant: 'outline', onClick: noop, icon: <RotateCw aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} /> }} />
        </Cell>
      </Grid>
    </Board>
  )
}

function SidebarBoard() {
  const [current, setCurrent] = useState('sol')
  const accounts = [
    { id: 'sol', name: 'Sol del Norte', role: 'Administradora' },
    { id: 'me', name: 'Carla Zapata', role: 'Personal · 1 propiedad', personal: true },
  ]
  const side = 'w-[236px] max-w-full'
  return (
    <Board
      id="lateral"
      title="Menú lateral y cambio de inmobiliaria"
      sub="El menú de la izquierda en Oqupa Negocio, y el cambio entre una inmobiliaria y las propiedades propias de la persona."
      rules={[
        'Hover tiñe el elemento; la página actual sigue en verde suave. Los números van al borde derecho y se borran al abrir la página.',
        'Las páginas bloqueadas por el plan siguen visibles, en gris con un candado, y muestran lo que agrega el plan. Las páginas que un rol no puede usar (un asesor que no es administrador) no se muestran.',
        'El selector se abre con clic («Trabajas como»): cada inmobiliaria, las propiedades propias de la persona y Crear otra inmobiliaria. Elegir una recarga el menú lateral en su lugar.',
      ]}
    >
      <Group title="Elemento del menú lateral">
        <Grid>
          <Cell label="Normal"><span className={side}><NavItem kind="side" to="#" icon={<Folder />} label="Grupos" /></span></Cell>
          <Cell label="Hover"><span className={side}><NavItem kind="side" to="#" icon={<Folder />} label="Grupos" demo="hover" /></span></Cell>
          <Cell label="Página actual"><span className={side}><NavItem kind="side" to="#" icon={<Inbox />} label="Oportunidades" current /></span></Cell>
          <Cell label="Foco del teclado"><span className={side}><NavItem kind="side" to="#" icon={<Folder />} label="Grupos" demo="focus" /></span></Cell>
          <Cell label="Con número" note="Oportunidades nuevas"><span className={side}><NavItem kind="side" to="#" icon={<Inbox />} label="Oportunidades" count={3} /></span></Cell>
          <Cell label="Bloqueado por el plan" note="El clic muestra lo que agrega el plan"><span className={side}><NavItem kind="side" to="#" icon={<Users />} label="Equipo" locked onLockedClick={noop} /></span></Cell>
          <Cell label="Volver · normal"><BackLink to="#">Mis propiedades</BackLink></Cell>
          <Cell label="Volver · hover"><BackLink to="#" demo="hover">Mis propiedades</BackLink></Cell>
        </Grid>
      </Group>
      <Group title="Cambio de inmobiliaria">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Cerrado · en vivo" cream minH="min-h-[300px]" align="items-start justify-center"><AgencySwitcher accounts={accounts} currentId={current} onSwitch={setCurrent} onCreateAgency={noop} /></Cell>
          <Cell label="Hover" cream minH="min-h-[300px]" align="items-start justify-center"><AgencySwitcher accounts={accounts} currentId="sol" onSwitch={noop} onCreateAgency={noop} demo="hover" /></Cell>
          <Cell label="Abierto" cream minH="min-h-[300px]" align="items-start justify-center"><AgencySwitcher accounts={accounts} currentId="sol" onSwitch={noop} onCreateAgency={noop} defaultOpen inline /></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function LiveConfirm() {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  return (
    <>
      <Button variant="destructive" onClick={() => { setError(null); setOpen(true) }}>Quitar a Jorge</Button>
      <ConfirmDialog
        open={open}
        title="¿Quitar a Jorge del equipo?"
        body="Sus 5 propiedades se quedan con la inmobiliaria."
        confirmLabel="Quitar"
        saving={saving}
        error={error}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setSaving(true)
          setTimeout(() => {
            setSaving(false)
            // The first try fails, the second works — so both outcomes can be seen.
            if (attempt % 2 === 0) setError('No se pudo quitar a Jorge.')
            else { setOpen(false); toast.show({ kind: 'done', message: 'Jorge ya no está en el equipo' }) }
            setAttempt(attempt + 1)
          }, 1200)
        }}
      />
    </>
  )
}

function ModalBoard() {
  const toast = useToast()
  const dialog = (p: Partial<ComponentProps<typeof ConfirmDialog>>) => (
    <ConfirmDialog open inline title="¿Quitar a Jorge del equipo?" body="Sus 5 propiedades se quedan con la inmobiliaria." confirmLabel="Quitar" onConfirm={noop} onCancel={noop} {...p} />
  )
  return (
    <Board
      id="ventanas"
      title="Ventanas, avisos y banners"
      sub="Cómo el sitio pregunta antes de algo serio, y cómo dice lo que acaba de pasar."
      rules={[
        'Pregunta primero solo cuando no se puede deshacer (eliminar, quitar a una persona); marcar vendida o alquilada actúa al instante con Deshacer. El foco empieza en el botón seguro; Enter nunca confirma una acción destructiva; Tab se queda dentro de la ventana; Esc la cierra salvo mientras guarda.',
        'Un aviso a la vez, abajo a la izquierda, encima de todo pero nunca sobre el botón principal. Las acciones del aviso son blancas, en negrita y subrayadas; un aviso de falla tiene × para cerrarlo. El éxito siempre es un aviso, nunca una ventana.',
      ]}
    >
      <Group title="Ventana de confirmación">
        <Grid cols="lg:grid-cols-2">
          <Cell label="Abierta · foco en Cancelar" minH="min-h-[300px]">{dialog({ demoFocus: true })}</Cell>
          <Cell label="Guardando" note="Esc y el fondo no hacen nada" minH="min-h-[300px]">{dialog({ saving: true })}</Cell>
          <Cell label="Falló" note="Sigue abierta; nada cambió" minH="min-h-[300px]">{dialog({ error: 'No se pudo quitar a Jorge.' })}</Cell>
          <Cell label="En vivo · pruébala" note="El primer intento falla, el segundo funciona" minH="min-h-[300px]"><LiveConfirm /></Cell>
        </Grid>
      </Group>
      <Group title="Aviso · abajo a la izquierda">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
          <Cell label="Listo" note="Se va después de 4 s" cream><ToastView kind="done" message="Jorge ya no está en el equipo" /></Cell>
          <Cell label="Con deshacer" note="6 s; hover lo mantiene" cream><ToastView kind="done" message="Propiedad pausada" action={{ label: 'Deshacer', onClick: noop }} /></Cell>
          <Cell label="Falló" note="Se queda hasta cerrarlo con ×" cream><ToastView kind="error" message="No se pudo guardar" action={{ label: 'Reintentar', onClick: noop }} onClose={noop} /></Cell>
          <Cell label="En vivo" cream>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="sm" onClick={() => toast.show({ kind: 'done', message: 'Jorge ya no está en el equipo' })}>Listo</Button>
              <Button variant="outline" size="sm" onClick={() => toast.show({ kind: 'done', message: 'Propiedad pausada', action: { label: 'Deshacer', onClick: noop } })}>Deshacer</Button>
              <Button variant="outline" size="sm" onClick={() => toast.show({ kind: 'error', message: 'No se pudo guardar', action: { label: 'Reintentar', onClick: noop } })}>Falla</Button>
            </div>
          </Cell>
        </Grid>
      </Group>
      <Group title="Banner de la página">
        <Grid cols="sm:grid-cols-2">
          <Cell label="Sin conexión" note="Arriba de la página; se va solo al volver la conexión" cream><OfflineBanner forceShow /></Cell>
          <Cell label="Algo por hacer" note="Se queda hasta atenderlo" cream><Banner tone="action" action={{ label: 'Ver asesores', onClick: noop }}>3 asesores quieren ayudarte en Castilla</Banner></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

const BARS = [3, 2, 4, 2, 3, 5, 2, 4, 3, 6, 4, 3].map((v, i) => ({ label: `${15 + i} nov`, value: v }))
const MONTHS = ['sep', 'oct', 'nov']
const BARS_90 = Array.from({ length: 90 }, (_, i) => ({ label: `${(i % 30) + 1} ${MONTHS[Math.floor(i / 30)]}`, value: ((i * 7) % 11) + (i % 5) }))

function LivePeriodChart() {
  const [period, setPeriod] = useState<Period>('30d')
  const [updating, setUpdating] = useState(false)
  const [data, setData] = useState(BARS)
  return (
    <div className="flex w-full flex-col items-start gap-3">
      <PeriodMenu value={period} onChange={(p) => {
        setPeriod(p)
        setUpdating(true)
        setTimeout(() => { setData([...data].reverse()); setUpdating(false) }, 1200)
      }} />
      <BarChart label="Veces que se mostró" data={data} updating={updating} />
    </div>
  )
}

function ChartBoard() {
  return (
    <Board
      id="graficos"
      title="Gráficos y menú de periodo"
      sub="Los gráficos de barras de Números y Analítica, y el menú que elige el periodo."
      rules={[
        'Los textos de ayuda aparecen con hover y con el foco del teclado, nunca con un temporizador; dicen el día y el número simple («6 veces», ADR-054). La barra con hover se oscurece; las demás siguen claras.',
        'Al cambiar el periodo, las barras anteriores quedan desvanecidas con «Actualizando» hasta que llegan las nuevas — el gráfico nunca queda en blanco.',
      ]}
    >
      <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
        <Cell label="Barras · normal" testId="live-chart"><BarChart label="Veces que se mostró" data={BARS} /></Cell>
        <Cell label="Hover en una barra" note="Ayuda: el día y el número"><BarChart label="Veces que se mostró" data={BARS} demoActive={9} /></Cell>
        <Cell label="Foco del teclado" note="← → día por día"><BarChart label="Veces que se mostró" data={BARS} demoActive={9} demoKeyboard /></Cell>
        <Cell label="Cargando"><BarChart label="Veces que se mostró" data={[]} loading /></Cell>
        <Cell label="Pocos datos (ADR-058)"><BarChart label="Veces que se mostró" data={[]} notEnoughData /></Cell>
        <Cell label="90 días" note="Las barras se angostan para caber" testId="live-chart-90"><BarChart label="Veces que se mostró" data={BARS_90} /></Cell>
        <Cell label="Info · hover en ⓘ" minH="min-h-[146px]" align="items-end justify-center"><Tooltip text="Cada vez que tu propiedad apareció en la pantalla de alguien" defaultOpen>Se mostró</Tooltip></Cell>
      </Grid>
      <Group title="Menú de periodo">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Cerrado" cream minH="min-h-[240px]" align="items-start justify-center"><PeriodMenu value="30d" onChange={noop} /></Cell>
          <Cell label="Abierto" cream minH="min-h-[240px]" align="items-start justify-center"><PeriodMenu value="30d" onChange={noop} defaultOpen inline /></Cell>
          <Cell label="Cambiando · en vivo" note="Elige otro periodo" cream minH="min-h-[240px]" align="items-start justify-center"><LivePeriodChart /></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function LivePublish() {
  const [status, setStatus] = useState<FillStatus>('idle')
  const [progress, setProgress] = useState(0)
  const [fail, setFail] = useState(false)
  return (
    <div className="flex flex-col items-center gap-2">
      <FillingButton
        tone="publish"
        status={status}
        progress={progress}
        className="w-[190px]"
        fillingLabel="Publicar"
        doneLabel="Publicada"
        retryLabel="Reintentar"
        onDone={() => setTimeout(() => setStatus('idle'), 1500)}
        onClick={() => {
          setStatus('filling')
          setProgress(0)
          setTimeout(() => setProgress(0.7), 600)
          setTimeout(() => { if (fail) setStatus('error'); else setStatus('done') }, 3000)
        }}
      >
        Publicar
      </FillingButton>
      <Checkbox label="Que falle" checked={fail} onChange={setFail} />
    </div>
  )
}

function ProgressBoard() {
  const [step, setStep] = useState(3)
  return (
    <Board
      id="progreso"
      title="Pasos, PUBLICAR y guardado"
      sub="Dónde está la persona en Publicar, el botón que muestra la publicación (ADR-043) y el borrador que se guarda solo."
      rules={[
        'El relleno es honesto: un naranja más profundo crece de izquierda a derecha y nunca llega al 100% hasta que la propiedad está guardada. Los clics durante el relleno se ignoran; no hay porcentaje en el botón.',
        'El borrador se guarda 1 s después del último cambio. Los pasos ya hechos se pueden pulsar en el encabezado; Atrás nunca pierde nada.',
      ]}
    >
      <Group title="Encabezado de pasos">
        <Grid>
          {[1, 2, 3, 4].map((s) => <Cell key={s} label={`Paso ${s}`}><StepHeader current={s} /></Cell>)}
        </Grid>
        <div className="mt-4 max-w-[340px]">
          <Cell label="En vivo · pasos hechos se pueden pulsar"><StepHeader current={step} onStep={setStep} /></Cell>
        </div>
      </Group>
      <Group title="PUBLICAR · momentos clave">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-5">
          <Cell label="Clic · 0 ms" note="El relleno empieza a la izquierda" cream><FillingButton tone="publish" status="idle" className="w-[170px]">Publicar</FillingButton></Cell>
          <Cell label="Rápido · 0→70%" note="Mientras suben las fotos" cream><FillingButton tone="publish" status="filling" progress={0.7} fillingLabel="Publicar" className="w-[170px]">Publicar</FillingButton></Cell>
          <Cell label="Lento · 70→90%" note="Mientras el servidor trabaja" cream><FillingButton tone="publish" status="filling" progress={0.88} fillingLabel="Publicar" className="w-[170px]">Publicar</FillingButton></Cell>
          <Cell label="Guardada · 100%" cream><FillingButton tone="publish" status="done" fillingLabel="Publicar" doneLabel="Publicada" className="w-[170px]">Publicar</FillingButton></Cell>
          <Cell label="Falló" note="Vuelve a ser botón" cream><FillingButton tone="publish" status="error" retryLabel="Reintentar" className="w-[170px]">Publicar</FillingButton></Cell>
        </Grid>
        <div className="mt-4 max-w-[340px]">
          <Cell label="En vivo · pruébalo" cream><LivePublish /></Cell>
        </div>
      </Group>
      <Group title="Borrador · se guarda solo">
        <Grid>
          <Cell label="Guardando"><DraftSaveStatus status="saving" /></Cell>
          <Cell label="Guardado" note="Se desvanece después de 2 s"><DraftSaveStatus status="saved" keepVisible /></Cell>
          <Cell label="Sin conexión"><DraftSaveStatus status="offline" /></Cell>
          <Cell label="No se pudo guardar"><DraftSaveStatus status="error" onRetry={noop} /></Cell>
        </Grid>
      </Group>
      <Group title="Botones del pie">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Listo"><span className="flex gap-2.5"><Button variant="ghost">Atrás</Button><Button variant="main" className="w-[170px]">Siguiente</Button></span></Cell>
          <Cell label="Falta algo"><span className="flex items-start gap-2.5"><Button variant="ghost">Atrás</Button><Button variant="main" className="w-[170px]" disabled reason="Falta la ubicación">Siguiente</Button></span></Cell>
          <Cell label="Esperando fotos" note="Solo si una foto todavía está subiendo"><span className="flex gap-2.5"><Button variant="ghost">Atrás</Button><Button variant="main" className="w-[170px]" isLoading>Siguiente</Button></span></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function MiniPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[14px] bg-cream inset-ring-1 inset-ring-border">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-white px-3.5">
        <img src={logo} alt="Oqupa" className="h-[18px] w-auto" />
        <span className="flex-1" />
        <span className="rounded-full bg-primary px-3 font-sans text-[13px] font-bold uppercase leading-7 tracking-[1px] text-white">Publicar</span>
      </div>
      <div className="flex flex-1 items-center justify-center p-4">{children}</div>
    </div>
  )
}

function EmptyLoadingBoard() {
  const tall = 'min-h-[300px]'
  return (
    <Board
      id="vacios"
      title="Página cargando, vacía o con error"
      sub="Lo que muestra una página completa antes de que llegue su contenido, cuando todavía no hay nada y cuando no puede cargar."
      rules={[
        'Las páginas nunca muestran un spinner en el centro de la pantalla: formas grises del tamaño del contenido real aparecen después de 300 ms (ninguna si carga antes).',
        'Cada página vacía o con error tiene un título, como mucho una línea corta y una acción. Los enlaces viejos a propiedades cerradas llevan a la zona, nunca a un callejón sin salida.',
      ]}
    >
      <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
        <Cell label="Cargando la lista" note="Formas grises después de 300 ms" minH={tall} align="items-stretch justify-stretch"><MiniPage><PageSkeleton /></MiniPage></Cell>
        <Cell label="Vacía · Guardados" minH={tall} align="items-stretch justify-stretch"><MiniPage><EmptyState icon="heart" title="Aún no guardas propiedades" line="Guarda una propiedad con el corazón y la verás aquí." action={{ label: 'Ver el mapa', onClick: noop }} /></MiniPage></Cell>
        <Cell label="No se pudo cargar" minH={tall} align="items-stretch justify-stretch"><MiniPage><EmptyState icon="offline" tone="muted" title="No pudimos cargar esto" action={{ label: 'Reintentar', variant: 'outline', onClick: noop, icon: <RotateCw aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} /> }} /></MiniPage></Cell>
        <Cell label="Propiedad ya no publicada" note="Los enlaces viejos nunca muestran una página de error" minH={tall} align="items-stretch justify-stretch"><MiniPage><EmptyState icon="house" title="Esta propiedad ya no está publicada" line="Mira otras en la misma zona." action={{ label: 'Ver la zona', onClick: noop }} /></MiniPage></Cell>
        <Cell label="Página no encontrada" minH={tall} align="items-stretch justify-stretch"><MiniPage><EmptyState icon="map" title="No encontramos esta página" action={{ label: 'Ir al mapa', onClick: noop }} /></MiniPage></Cell>
        <Cell label="Página solo para el equipo" minH={tall} align="items-stretch justify-stretch"><MiniPage><EmptyState icon="lock" tone="muted" title="Esta página es solo para el equipo" action={{ label: 'Ir al mapa', variant: 'outline', onClick: noop }} /></MiniPage></Cell>
      </Grid>
    </Board>
  )
}

const BOARDS = [
  ['botones', 'Botones'], ['barra', 'Barra superior'], ['campos', 'Campos'], ['codigo', 'Código'],
  ['buscar', 'Buscar'], ['chips', 'Chips'], ['controles', 'Controles'], ['tabla', 'Tabla'],
  ['lateral', 'Menú lateral'], ['ventanas', 'Ventanas'], ['graficos', 'Gráficos'], ['progreso', 'Progreso'],
  ['vacios', 'Vacíos y carga'],
] as const

export default function ComponentsPage() {
  return (
    <ToastProvider>
      <main className="mx-auto min-h-screen max-w-[1280px] overflow-x-clip bg-cream px-gutter-phone py-8 text-ink md:px-gutter-web lg:px-gutter-web-lg">
        <h1 className="font-serif text-[28px] font-normal leading-[34px]">Componentes</h1>
        <p className="mt-2 max-w-[680px] text-body text-ink-secondary">
          Cada componente del sitio en cada estado, con sus reglas. Solo existe en staging y en desarrollo.
        </p>
        <nav aria-label="Secciones" className="mt-5 flex flex-wrap gap-2">
          {BOARDS.map(([id, name]) => (
            <a key={id} href={`#${id}`} className="inline-flex h-10 items-center rounded-full bg-white px-3.5 font-sans text-[15px] font-medium text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted">
              {name}
            </a>
          ))}
        </nav>
        <ButtonsBoard />
        <IconNavBoard />
        <InputsBoard />
        <CodeBoard />
        <SearchBoard />
        <ChipsBoard />
        <ControlsBoard />
        <TableBoard />
        <SidebarBoard />
        <ModalBoard />
        <ChartBoard />
        <ProgressBoard />
        <EmptyLoadingBoard />
      </main>
    </ToastProvider>
  )
}
