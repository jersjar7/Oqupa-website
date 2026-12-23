import { useEffect, useRef, useState } from 'react'
import {
  CompanyPurchase, ListingTile, ListingTileSkeleton, NotificationPanel, NotificationRow, OpportunityItem,
  OpportunityMessage, PaymentResult, PayButton, PhotoDropZone, PhotoDuplicateNotice, PhotoGrid, PhotoTile,
  PhotoSlot, PriceCard, StatusChip, ToastView, statusDoneMessage, useToast,
} from '@/app/components/ui'
import type { ListingTileData } from '@/app/components/ui/ListingTile'
import type { GridPhoto } from '@/app/components/ui/PhotoGrid'
import type { RucStatus } from '@/app/components/ui/PaymentReview'
import type { ListingStatus } from '@/app/components/ui/StatusChip'
import type { NotificationItem } from '@/app/components/ui/Notifications'
import type { OpportunityState } from '@/app/components/ui/Opportunity'
import { Board, Cell, Grid, Group, noop } from './layout'
import h15 from './h15.jpg'
import h4 from './h4.jpg'
import h9 from './h9.jpg'
import i2 from './i2.jpg'
import i4 from './i4.jpg'
import i10 from './i10.jpg'
import i17 from './i17.jpg'
import i18 from './i18.jpg'

/**
 * /components, part II (build-plan UI-03b): the listing card, the photo drop
 * zone, paying on the web, the status chip with notifications, and
 * opportunities — every state drawn on the concept boards (web/b1.js:
 * b-w-card, b-w-dropzone, b-w-payment, b-w-status-notif, b-w-opportunity),
 * plus a live copy of each to try. Staging and local development only.
 */

export const LIBRARY_TWO_SECTIONS = [
  ['tarjeta', 'Tarjeta'], ['fotos', 'Fotos'], ['pago', 'Pago'], ['estado', 'Estado y avisos'], ['oportunidades', 'Oportunidades'],
] as const

// The board's example listings (lib/kit.js L(4), L(10), L(9), L(3)).
const L4: ListingTileData = { href: '#tarjeta', photoUrl: h15, price: 'US$ 96,000', operation: 'venta', typeLabel: 'Casa', bedrooms: 3, areaM2: 160, address: 'Urb. Miraflores, Castilla' }
const L10: ListingTileData = { href: '#tarjeta', price: 'US$ 150,000', operation: 'venta', typeLabel: 'Casa', bedrooms: 4, areaM2: 200, address: 'Urb. San Eduardo' }
const L9: ListingTileData = { href: '#tarjeta', photoUrl: h9, price: 'US$ 240,000', operation: 'venta', typeLabel: 'Casa', bedrooms: 4, areaM2: 300, address: 'Urb. El Chipe' }
const L3: ListingTileData = { href: '#tarjeta', photoUrl: h4, price: 'US$ 320,000', operation: 'venta', typeLabel: 'Casa', bedrooms: 5, areaM2: 410, address: 'Los Cocos del Chipe', destacado: true }

const cardCell = 'min-h-[300px]'

// ---------------------------------------------------------------- card

function CardBoard() {
  return (
    <Board
      id="tarjeta"
      title="Tarjeta de propiedad"
      sub="La tarjeta en la lista junto al mapa, en Guardados y en las páginas de inmobiliarias."
      rules={[
        'Toda la tarjeta es un enlace; el corazón es un botón aparte y nunca abre la propiedad. Hover sube la tarjeta 3 px y oscurece su pin en el mapa; el pin pasa al frente.',
        'Una propiedad vendida o alquilada desaparece del mapa y de las listas; queda solo en Guardados, en gris, con VENDIDA. Destacado muestra la insignia dorada y nada más llamativo.',
      ]}
    >
      <Grid>
        <Cell label="Normal" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L4} onToggleSave={noop} /></div></Cell>
        <Cell label="Hover" note="Sube 3 px; su pin se oscurece" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L4} onToggleSave={noop} demo="hover" /></div></Cell>
        <Cell label="Foco del teclado" note="Enter la abre" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L4} onToggleSave={noop} demo="focus" /></div></Cell>
        <Cell label="Guardada" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L4} onToggleSave={noop} saved /></div></Cell>
        <Cell label="Cargando" note="Del mismo tamaño que la tarjeta real" cream minH={cardCell}><div className="w-[236px]"><ListingTileSkeleton /></div></Cell>
        <Cell label="La foto no cargó" note="Todo lo demás se muestra" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L10} onToggleSave={noop} /></div></Cell>
        <Cell label="Vendida" note="Solo en Guardados" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L9} onToggleSave={noop} saved closedLabel="Vendida" /></div></Cell>
        <Cell label="Destacado" cream minH={cardCell}><div className="w-[236px]"><ListingTile listing={L3} onToggleSave={noop} /></div></Cell>
      </Grid>
      <div className="max-w-[340px]">
        <Cell label="En vivo · guarda y pasa el mouse" cream minH={cardCell} testId="live-card"><LiveCard /></Cell>
      </div>
    </Board>
  )
}

function LiveCard() {
  const [saved, setSaved] = useState(false)
  const [hovered, setHovered] = useState(false)
  return (
    <div className="flex w-[236px] flex-col gap-2">
      <ListingTile listing={L4} saved={saved} onToggleSave={setSaved} onHoverChange={setHovered} />
      <p data-testid="live-card-pin" className="text-[15px] leading-5 text-ink-secondary">Pin en el mapa: {hovered ? 'oscuro, al frente' : 'normal'}</p>
    </div>
  )
}

// ---------------------------------------------------------------- photos

function PhotosBoard() {
  return (
    <Board
      id="fotos"
      title="Zona para soltar fotos"
      sub="Agregar fotos en Publicar en la web: arrástralas o elígelas. Hasta 50."
      rules={[
        'Arrastrar archivos a cualquier parte de la página resalta la zona; al soltarlos se suben enseguida, en segundo plano. Una foto que falla queda en rojo con Reintentar — nunca se pierde en silencio.',
        'Clic en una foto la hace portada; arrastrar cambia el orden; × la quita y un aviso ofrece Deshacer. Teclado: Enter la hace portada, ← → la mueven.',
      ]}
    >
      <Grid>
        <Cell label="En espera" cream minH="min-h-[190px]"><div className="w-[236px]"><PhotoDropZone count={0} onFiles={noop} /></div></Cell>
        <Cell label="Hover" cream minH="min-h-[190px]"><div className="w-[236px]"><PhotoDropZone count={0} onFiles={noop} demo="hover" /></div></Cell>
        <Cell label="Arrastrando archivos encima" cream minH="min-h-[190px]"><div className="w-[236px]"><PhotoDropZone count={0} onFiles={noop} demo="dragging" /></div></Cell>
        <Cell label="Archivo equivocado" note="Los que no son fotos no se agregan" cream minH="min-h-[190px]"><div className="w-[236px]"><PhotoDropZone count={0} onFiles={noop} demo="wrong" /></div></Cell>
        <Cell label="Subiendo" note="No bloquea el siguiente paso" cream minH="min-h-[190px]"><div className="w-[180px]"><PhotoTile src={i2} index={1} total={4} status="uploading" progress={0.45} /></div></Cell>
        <Cell label="Hover en una foto" cream minH="min-h-[190px]"><div className="w-[180px]"><PhotoTile src={i4} index={2} total={4} status="ready" demo="hover" onRemove={noop} /></div></Cell>
        <Cell label="Falló" note="Se queda en su lugar: Reintentar, o × para quitarla" cream minH="min-h-[190px]"><div className="w-[180px]"><PhotoTile src={i10} index={3} total={4} status="failed" onRetry={noop} onRemove={noop} /></div></Cell>
        <Cell label="Moviéndose" note="Las demás se apartan en 200 ms" cream minH="min-h-[190px]">
          <div className="flex items-center gap-2.5"><div className="w-[100px]"><PhotoTile src={i18} index={1} total={4} status="ready" demo="moving" aspect="aspect-[5/6]" /></div><div className="w-[90px]"><PhotoSlot /></div></div>
        </Cell>
      </Grid>
      <Grid cols="sm:grid-cols-2">
        <Cell label="Llena" cream minH="min-h-[110px]"><div className="w-full max-w-[420px]"><PhotoDropZone count={50} onFiles={noop} /></div></Cell>
        <Cell label="Usada en otra propiedad" cream minH="min-h-[110px]"><PhotoDuplicateNotice src={i17} /></Cell>
      </Grid>
      <Cell label="En vivo · suelta o elige fotos, ordénalas, quítalas" cream minH="min-h-[260px]" align="items-start justify-start" testId="live-photos"><LivePhotos /></Cell>
    </Board>
  )
}

function LivePhotos() {
  const toast = useToast()
  const [photos, setPhotos] = useState<GridPhoto[]>([
    { id: 'p1', src: h15, status: 'ready' },
    { id: 'p2', src: i4, status: 'ready' },
    { id: 'p3', src: i10, status: 'failed' },
  ])
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearInterval), [])

  // Pretend upload: 0 → 100 % in about a second, then ready.
  const upload = (id: string) => {
    const t = window.setInterval(() => {
      setPhotos((ps) => ps.map((p) => {
        if (p.id !== id || p.status !== 'uploading') return p
        const progress = (p.progress ?? 0) + 0.2
        return progress >= 1 ? { ...p, status: 'ready', progress: 1 } : { ...p, progress }
      }))
    }, 200)
    timers.current.push(t)
    window.setTimeout(() => clearInterval(t), 1400)
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="max-w-[420px]">
        <PhotoDropZone
          count={photos.length}
          onFiles={(files) => {
            const added = files.map((f, i) => ({ id: `f${Date.now()}-${i}`, src: URL.createObjectURL(f), status: 'uploading' as const, progress: 0 }))
            setPhotos((ps) => [...ps, ...added])
            added.forEach((p) => upload(p.id))
          }}
        />
      </div>
      <PhotoGrid
        photos={photos}
        onChange={setPhotos}
        onRetry={(id) => { setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, status: 'uploading', progress: 0 } : p))); upload(id) }}
        onRemoved={(p, i) => toast.show({
          kind: 'done',
          message: 'Foto quitada',
          action: { label: 'Deshacer', onClick: () => setPhotos((ps) => [...ps.slice(0, i), p, ...ps.slice(i)]) },
        })}
      />
      <p data-testid="live-photos-order" className="sr-only">{photos.map((p) => p.id).join(',')}</p>
    </div>
  )
}

// ---------------------------------------------------------------- paying

function PaymentBoard() {
  return (
    <Board
      id="pago"
      title="Pagar en la web"
      sub="Destacar, Negocio y la Asistente se compran solo aquí: el precio, persona o empresa, la página de Stripe y la vuelta."
      rules={[
        'Cada precio muestra al lado sus soles aproximados (US$ 4.99 · aprox. S/. 18.70), con un mismo tipo de cambio de ejemplo, 3.75, en todas las pantallas. Solo para mostrar: la tarjeta se cobra en US$. Cada precio es el total con IGV incluido (ADR-077); Stripe no suma nada al pagar.',
        'Desactivado es un relleno apagado con el motivo debajo; cargando mantiene el ancho e ignora más clics, así un clic es un solo cobro.',
        'Una tarjeta rechazada se queda en la página de Stripe, con las palabras de Stripe — nunca recibimos una vuelta «rechazada». Volver sin pagar es una línea tranquila, sin error.',
      ]}
    >
      <Group title="Lo que dice el precio">
        <Grid>
          <Cell label="Negocio · empresa" minH="min-h-[136px]"><PriceCard className="w-[250px]" usd={21.95} period="al mes" note="IGV incluido" /></Cell>
          <Cell label="Negocio · persona" minH="min-h-[136px]"><PriceCard className="w-[250px]" usd={21.95} period="al mes" note="IGV incluido" /></Cell>
          <Cell label="Asistente · empresa" minH="min-h-[136px]"><PriceCard className="w-[250px]" usd={29.95} period="al mes" today={28.98} /></Cell>
          <Cell label="Ambos, desde el 8 ene" minH="min-h-[136px]"><PriceCard className="w-[250px]" usd={51.9} period="al mes" note="IGV incluido" /></Cell>
        </Grid>
      </Group>
      <Group title="Compro para mi empresa">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-4">
          <Cell label="Persona · sin marcar" minH="min-h-[230px]" align="items-start justify-center"><CompanyPurchase usd={4.99} checked={false} onCheckedChange={noop} ruc="" onRucChange={noop} rucStatus="idle" /></Cell>
          <Cell label="Empresa · RUC encontrado" minH="min-h-[230px]" align="items-start justify-center"><CompanyPurchase usd={4.99} checked onCheckedChange={noop} ruc="20601234567" onRucChange={noop} rucStatus="found" companyName="SOL DEL NORTE INMOBILIARIA S.A.C." /></Cell>
          <Cell label="RUC no encontrado" minH="min-h-[230px]" align="items-start justify-center"><CompanyPurchase usd={4.99} checked onCheckedChange={noop} ruc="20609999999" onRucChange={noop} rucStatus="not-found" /></Cell>
          <Cell label="En vivo · prueba 20601234567" minH="min-h-[230px]" align="items-start justify-center" testId="live-company"><LiveCompany /></Cell>
        </Grid>
      </Group>
      <Group title="Continuar al pago">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-4">
          <Cell label="RUC no válido" minH="min-h-[120px]"><PayButton onClick={noop} disabledReason="Revisa tu RUC para continuar" /></Cell>
          <Cell label="Listo · hover" minH="min-h-[120px]"><PayButton onClick={noop} demo="hover" /></Cell>
          <Cell label="Abriendo Stripe" minH="min-h-[120px]"><PayButton onClick={noop} opening /></Cell>
          <Cell label="En vivo · un clic, un cobro" minH="min-h-[120px]" testId="live-pay"><LivePay /></Cell>
        </Grid>
      </Group>
      <Group title="La página de Stripe y la vuelta">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Rechazada · página de Stripe" minH="min-h-[120px]">
            <p className="max-w-[300px] text-center text-[15px] leading-5 text-ink-secondary">Pasa en la página de Stripe, con sus palabras («Se rechazó tu tarjeta.»). Oqupa no dibuja nada aquí.</p>
          </Cell>
          <Cell label="Pagado" minH="min-h-[120px]"><PaymentResult status="paid" title="Tu plan está activo" /></Cell>
          <Cell label="Cancelado" minH="min-h-[120px]"><PaymentResult status="cancelled" onRetry={noop} /></Cell>
        </Grid>
      </Group>
    </Board>
  )
}

function LiveCompany() {
  const [checked, setChecked] = useState(false)
  const [ruc, setRuc] = useState('')
  // Demo only: one known RUC; any other 11 digits is "not found". No lookup is called.
  const status: RucStatus = ruc.length < 11 ? 'idle' : ruc === '20601234567' ? 'found' : 'not-found'
  return (
    <div className="flex w-full flex-col items-start gap-3">
      <CompanyPurchase usd={4.99} checked={checked} onCheckedChange={setChecked} ruc={ruc} onRucChange={setRuc} rucStatus={status} companyName={status === 'found' ? 'SOL DEL NORTE INMOBILIARIA S.A.C.' : undefined} />
      <PayButton onClick={noop} disabledReason={checked && status !== 'found' ? 'Revisa tu RUC para continuar' : undefined} />
    </div>
  )
}

function LivePay() {
  const [opening, setOpening] = useState(false)
  const [clicks, setClicks] = useState(0)
  return (
    <div className="flex flex-col items-center gap-1">
      <PayButton opening={opening} onClick={() => { setClicks((c) => c + 1); setOpening(true); setTimeout(() => setOpening(false), 2500) }} />
      <p data-testid="live-pay-count" className="text-[15px] leading-5 text-ink-secondary">Clics que cobrarían: {clicks}</p>
    </div>
  )
}

// ---------------------------------------------------------------- status + notifications

const NOTIF: NotificationItem = { id: 'n1', text: 'Sol del Norte publicó una casa en Los Ejidos', time: 'hace 2 h', unread: true, avatarName: 'Sol del Norte', avatarSquare: true }

function StatusBoard() {
  return (
    <Board
      id="estado"
      title="Chip de estado y notificaciones"
      sub="El chip de estado en Mis propiedades y su menú, y el panel que abre la campana."
      rules={[
        'El chip muestra el estado con un punto: verde Disponible, amarillo Reservada, gris cerrada o pausada — nunca rojo. Cada cambio de estado actúa enseguida, también cerrar; el aviso ofrece Deshacer.',
        'Una notificación queda leída al hacer clic; «Marcar todo como leído» está arriba del panel. Cuando todas están leídas, se borra el punto de la campana.',
      ]}
    >
      <Group title="Chip de estado">
        <Grid cols="sm:grid-cols-3 lg:grid-cols-5">
          <Cell label="Disponible" minH="min-h-[80px]"><StatusChip status="available" onChange={noop} /></Cell>
          <Cell label="Reservada" minH="min-h-[80px]"><StatusChip status="reserved" onChange={noop} /></Cell>
          <Cell label="Alquilada" minH="min-h-[80px]"><StatusChip status="rented" onChange={noop} /></Cell>
          <Cell label="Hover" minH="min-h-[80px]"><StatusChip status="available" onChange={noop} demo="hover" /></Cell>
          <Cell label="Foco del teclado" minH="min-h-[80px]"><StatusChip status="available" onChange={noop} demo="focus" /></Cell>
        </Grid>
      </Group>
      <Group title="Menú de estado">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Eligiendo" note="Fila Alquilada con hover" cream minH="min-h-[400px]" align="items-start justify-center">
            <StatusChip status="available" onChange={noop} defaultOpen inline demoHoverId="rented" />
          </Cell>
          <Cell label="Guardando" note="Sin confirmar: actúa enseguida" cream minH="min-h-[120px] sm:min-h-[400px]"><StatusChip status="rented" onChange={noop} saving /></Cell>
          <Cell label="Hecho" cream minH="min-h-[120px] sm:min-h-[400px]"><ToastView kind="done" message="Marcada como alquilada" action={{ label: 'Deshacer', onClick: noop }} className="max-w-[330px]" /></Cell>
        </Grid>
        <div className="mt-4 max-w-[340px]">
          <Cell label="En vivo · cambia el estado" cream minH="min-h-[120px]" testId="live-status"><LiveStatus /></Cell>
        </div>
      </Group>
      <Group title="Panel de notificaciones">
        <Grid cols="sm:grid-cols-3">
          <Cell label="Sin leer" minH="min-h-[100px]"><div className="w-[330px] max-w-full"><NotificationRow item={NOTIF} onOpen={noop} /></div></Cell>
          <Cell label="Hover" minH="min-h-[100px]"><div className="w-[330px] max-w-full"><NotificationRow item={NOTIF} onOpen={noop} demo="hover" /></div></Cell>
          <Cell label="Leída" minH="min-h-[100px]"><div className="w-[330px] max-w-full"><NotificationRow item={{ ...NOTIF, unread: false }} onOpen={noop} /></div></Cell>
        </Grid>
        <div className="mt-4 max-w-[420px]">
          <Cell label="En vivo · abre una o márcalas todas" cream minH="min-h-[200px]" testId="live-notif"><LiveNotifications /></Cell>
        </div>
      </Group>
    </Board>
  )
}

function LiveStatus() {
  const toast = useToast()
  const [status, setStatus] = useState<ListingStatus>('available')
  const [saving, setSaving] = useState(false)
  const change = (next: ListingStatus) => {
    const before = status
    setStatus(next)
    setSaving(true)
    setTimeout(() => {
      setSaving(false)
      toast.show({ kind: 'done', message: statusDoneMessage(next), action: { label: 'Deshacer', onClick: () => setStatus(before) } })
    }, 600)
  }
  return <StatusChip status={status} saving={saving} onChange={change} />
}

function LiveNotifications() {
  const [items, setItems] = useState<NotificationItem[]>([
    NOTIF,
    { id: 'n2', text: 'Carmen Silva respondió a tu oferta', time: 'hace 5 h', unread: true, avatarName: 'Carmen Silva' },
    { id: 'n3', text: 'Tu propiedad en Castilla se mostró 40 veces esta semana', time: 'ayer', unread: false, avatarName: 'Oqupa' },
  ])
  return (
    <NotificationPanel
      items={items}
      onOpen={(id) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, unread: false } : x)))}
      onMarkAllRead={() => setItems((xs) => xs.map((x) => ({ ...x, unread: false })))}
    />
  )
}

// ---------------------------------------------------------------- opportunities

const OPP = { photoUrl: h15, kicker: 'Quiere vender', price: 'US$ 96,000', place: 'Casa · Castilla' }
const SENT_TEXT = 'Hola, soy Jorge de Sol del Norte. Trabajo en Castilla hace años.'

function OpportunityBoard() {
  return (
    <Board
      id="oportunidades"
      title="Oportunidades"
      sub="Dueños que piden un asesor, como los ve una inmobiliaria en Oqupa Negocio: 5 al mes, compartidas por todo el equipo. Un asesor aprobado gratis tiene 1 al mes."
      rules={[
        'Clic en una la abre a la derecha con un borde verde; Enviar muestra un aviso y pasa a «Esperando al dueño». La elección del dueño llega como notificación y queda Elegido.',
        'Al llegar al límite del mes, la caja del mensaje y el botón se apagan, el motivo reemplaza la pista y «¿Necesitas más? Escríbenos» abre un mensaje a Oqupa. El nombre del dueño se muestra solo después de que elige.',
      ]}
    >
      <Group title="En la lista">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
          <Cell label="Nueva" cream minH="min-h-[128px]"><OpportunityItem {...OPP} state="new" onOpen={noop} /></Cell>
          <Cell label="Hover" cream minH="min-h-[128px]"><OpportunityItem {...OPP} state="new" onOpen={noop} demo="hover" /></Cell>
          <Cell label="Abierta a la derecha" cream minH="min-h-[128px]"><OpportunityItem {...OPP} state="new" selected onOpen={noop} /></Cell>
          <Cell label="Enviada · esperando" cream minH="min-h-[128px]"><OpportunityItem {...OPP} state="sent" onOpen={noop} /></Cell>
          <Cell label="Elegido" note="WhatsApp se abre con su número" cream minH="min-h-[128px]"><OpportunityItem {...OPP} state="chosen" ownerName="Carmen" onOpen={noop} /></Cell>
          <Cell label="Cerrada" cream minH="min-h-[128px]"><OpportunityItem {...OPP} state="closed" onOpen={noop} /></Cell>
        </Grid>
      </Group>
      <Group title="Mensaje al dueño">
        <Grid cols="sm:grid-cols-2 lg:grid-cols-3">
          <Cell label="Vacío" minH="min-h-[250px]"><OpportunityMessage value="" onChange={noop} onSend={noop} /></Cell>
          <Cell label="Enviando" minH="min-h-[250px]"><OpportunityMessage value={SENT_TEXT} onChange={noop} onSend={noop} sending /></Cell>
          <Cell label="Límite del mes" minH="min-h-[250px]"><OpportunityMessage value="" onChange={noop} onSend={noop} limitReason="Sol del Norte usó sus 5 de este mes" onAskMore={noop} /></Cell>
        </Grid>
      </Group>
      <Cell label="En vivo · ábrela y envía un mensaje" cream minH="min-h-[260px]" align="items-start justify-start" testId="live-opportunity"><LiveOpportunity /></Cell>
    </Board>
  )
}

function LiveOpportunity() {
  const toast = useToast()
  const [state, setState] = useState<OpportunityState>('new')
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  return (
    <div className="flex w-full flex-col gap-4 md:flex-row md:items-start">
      <OpportunityItem {...OPP} state={state} selected={open} onOpen={() => setOpen(true)} />
      {open && state === 'new' && (
        <OpportunityMessage
          value={text}
          onChange={setText}
          sending={sending}
          onSend={() => {
            setSending(true)
            setTimeout(() => {
              setSending(false)
              setState('sent')
              toast.show({ kind: 'done', message: 'Mensaje enviado al dueño' })
            }, 700)
          }}
        />
      )}
    </div>
  )
}

export function LibraryTwoBoards() {
  return (
    <>
      <CardBoard />
      <PhotosBoard />
      <PaymentBoard />
      <StatusBoard />
      <OpportunityBoard />
    </>
  )
}
