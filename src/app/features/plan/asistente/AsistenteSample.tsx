// ASI-18 (J42, J43) — the little WhatsApp exchange drawn beside the offer: a buyer asks, la asistente answers and books a visit.
// A fixed picture of how she talks, not anyone's real chat.
import { CalendarCheck } from 'lucide-react'

export default function AsistenteSample({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" data-testid="asistente-sample" className={`flex flex-col gap-2 rounded-2xl bg-orange-soft p-4 font-sans text-xs text-ink ${className}`.trim()}>
      <div className="max-w-[85%] self-start rounded-xl bg-white px-3 py-2 shadow-sm">¿La puedo ver el sábado? <span className="ml-1 text-[10px] text-ink-secondary">22:14</span></div>
      <div className="max-w-[90%] self-end rounded-xl bg-green-soft px-3 py-2">
        <span className="mb-0.5 block text-right text-[10px] font-medium uppercase tracking-[0.5px] text-green-d">Asistente</span>
        El sábado Carla puede a las 10:00 o 11:30. ¿Cuál le acomoda? <span className="ml-1 text-[10px] text-ink-secondary">22:14</span>
      </div>
      <div className="inline-flex items-center gap-1.5 self-center rounded-full bg-white px-3 py-1.5 text-[11px] shadow-sm">
        <CalendarCheck className="h-3.5 w-3.5 text-green-d" strokeWidth={1.8} />Visita agendada · sáb 10:00
      </div>
    </div>
  )
}
