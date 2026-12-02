import Link from 'next/link'
import { GiftIcon } from 'lucide-react'

/**
 * The Gimme name with its gift mark, linking home. Same mark as the favicon
 * (app/icon.svg) and the share-link image.
 */
export function BrandMark({ className = 'text-[11px] text-ink/50' }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-widest ${className}`}
    >
      <span
        className="flex h-5 w-5 items-center justify-center rounded-md bg-accent text-cream"
        aria-hidden="true"
      >
        <GiftIcon className="h-3 w-3" strokeWidth={2.5} />
      </span>
      Gimme
    </Link>
  )
}
