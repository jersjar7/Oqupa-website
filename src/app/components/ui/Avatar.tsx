/**
 * A person's photo, or their initials on green when there is none.
 * `square` draws an agency logo (rounded square).
 */
export default function Avatar({
  name, photoUrl, size = 44, square = false, className = '',
}: { name: string; photoUrl?: string; size?: number; square?: boolean; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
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
