// ASI-13 — a buyer's two initials in a quiet circle (board b-ai-inboxrow).
export default function Initials({ name, size = 44 }: { name: string; size?: number }) {
  const s = name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '·'
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full bg-surface-muted font-sans font-medium text-ink-secondary"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {s}
    </span>
  )
}

