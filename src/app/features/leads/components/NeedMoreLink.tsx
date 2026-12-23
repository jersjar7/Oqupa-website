// «¿Necesitas más? Escríbenos» — a team that used its places writes to Oqupa
// (LEAD-00, concept K18). Oqupa's WhatsApp, like every other «Escríbenos».
const NEED_MORE_URL = `https://wa.me/51936287377?text=${encodeURIComponent('Hola, mi equipo necesita más Oportunidades en Oqupa')}`

export default function NeedMoreLink({ className = '' }: { className?: string }) {
  return (
    <p className={`text-sm text-text-secondary ${className}`}>
      ¿Necesitas más?{' '}
      <a
        href={NEED_MORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center font-medium text-secondary hover:text-secondary-hover"
      >
        Escríbenos
      </a>
    </p>
  )
}
