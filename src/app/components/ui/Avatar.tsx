/**
 * A person's photo, or their initials on green when there is none.
 * `square` draws an agency logo (rounded square).
 */
/** First and last word, as the app's profilePhotoInitials (PRO-02). */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const first = (w: string) => (Array.from(w)[0] ?? '').toUpperCase()
  const head = first(words[0] ?? '')
  return words.length === 1 ? head : head + first(words[words.length - 1] ?? '')
}

export default function Avatar({
  name, photoUrl, size = 44, square = false, className = '',
}: { name: string; photoUrl?: string; size?: number; square?: boolean; className?: string }) {
  const initials = initialsOf(name)
  const shape = square ? 'rounded-[12px]' : 'rounded-full'
  return photoUrl ? (
    <img src={photoUrl} alt="" width={size} height={size} className={`${shape} shrink-0 object-cover ${className}`} style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden="true"
      className={`${shape} inline-flex shrink-0 items-center justify-center bg-secondary font-sans font-bold text-white ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {initials || '·'}
    </span>
  )
}
