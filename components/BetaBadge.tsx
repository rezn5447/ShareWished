/** Marks a feature that may still change or break. */
export function BetaBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-accent-soft px-1.5 py-px text-[9px] font-bold uppercase leading-4 tracking-wider text-accent ${className}`}
    >
      Beta
    </span>
  )
}
