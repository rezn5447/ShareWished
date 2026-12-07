'use client'
import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ChevronRightIcon, PlusIcon, SparklesIcon } from 'lucide-react'
import { useUser } from '@clerk/nextjs'
import { MobileScreen } from '@/components/MobileScreen'
import { BottomNav } from '@/components/BottomNav'
import { BetaBadge } from '@/components/BetaBadge'
import { useWishlistApi } from '@/lib/wishlist-api'
import { getCover } from '@/data/covers'
import { initials, timeAgo } from '@/utils/format'
import { FeedEntry } from '@/types/wishlist'

// Matches the page size in get_feed: a full page means there may be more.
const PAGE_SIZE = 30

type Status = 'loading' | 'ready' | 'error'

export default function Feed() {
  const { user } = useUser()
  const api = useWishlistApi()
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState(false)

  // Status starts as 'loading', so the first load doesn't set it; Retry does.
  const load = useCallback(() => {
    api
      .fetchFeed()
      .then((page) => {
        setEntries(page)
        setHasMore(page.length === PAGE_SIZE)
        setStatus('ready')
      })
      .catch((error) => {
        console.error('feed failed to load', error)
        setStatus('error')
      })
  }, [api])

  useEffect(() => {
    // Waits for Clerk, so the first request carries the user's token.
    if (user) load()
  }, [user, load])

  const loadMore = async () => {
    const oldest = entries[entries.length - 1]
    if (!oldest) return
    setLoadingMore(true)
    setMoreError(false)
    try {
      const page = await api.fetchFeed(oldest.at)
      setEntries((current) => [...current, ...page])
      setHasMore(page.length === PAGE_SIZE)
    } catch (error) {
      console.error('feed page failed to load', error)
      setMoreError(true)
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <MobileScreen>
      <header className="px-5 pb-4 pt-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Gimme</p>
        <h1 className="mt-2 flex items-center gap-2 font-display text-3xl font-semibold text-ink">
          Activity
          <BetaBadge className="text-[10px]" />
        </h1>
        <p className="mt-1 text-sm text-muted">New people and new lists from the last 30 days.</p>
      </header>
      <main className="px-5">
        {status === 'loading' ? (
          <div className="animate-pulse space-y-3" aria-label="Loading activity">
            <div className="h-16 rounded-xl2 bg-paper/60" />
            <div className="h-24 rounded-xl2 bg-paper/60" />
            <div className="h-16 rounded-xl2 bg-paper/60" />
          </div>
        ) : status === 'error' ? (
          <div role="alert" className="rounded-xl2 border border-line bg-paper px-6 py-10 text-center">
            <p className="text-sm font-semibold text-ink">Couldn&apos;t load the feed.</p>
            <button
              type="button"
              onClick={() => {
                setStatus('loading')
                load()
              }}
              className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-cream"
            >
              Try again
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-xl2 border border-dashed border-line bg-paper/60 px-6 py-12 text-center">
            <SparklesIcon className="mx-auto h-6 w-6 text-accent" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-ink">Quiet in here</h2>
            <p className="mx-auto mt-1 max-w-[16rem] text-sm leading-relaxed text-muted">
              New members and new lists will show up here.
            </p>
            <Link
              href="/create"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-cream"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              Start a list
            </Link>
          </div>
        ) : (
          <>
            <ol aria-label="Activity" className="space-y-3">
              {entries.map((entry, index) => (
                <motion.li
                  key={`${entry.kind}-${entry.kind === 'list_created' ? entry.shareId : ''}-${entry.at}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  // Only the first screenful staggers; later pages appear at once.
                  transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.3 }}
                >
                  <FeedRow entry={entry} />
                </motion.li>
              ))}
            </ol>
            {hasMore && (
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="mt-4 w-full rounded-full border border-line bg-paper py-3 text-sm font-semibold text-ink disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
            {moreError && (
              <p role="alert" className="mt-2 text-center text-xs font-medium text-accent">
                Couldn&apos;t load more. Try again.
              </p>
            )}
          </>
        )}
        <p className="pt-6 text-center text-xs leading-relaxed text-muted">
          The feed is in beta, so things may change or go missing.
          <br />
          Only lists their owners chose to show appear here.
        </p>
      </main>
      <BottomNav />
    </MobileScreen>
  )
}

function FeedRow({ entry }: { entry: FeedEntry }) {
  const who = entry.isMe ? 'You' : (entry.actorName ?? 'Someone new')
  const when = (
    <time dateTime={entry.at} className="shrink-0 text-xs text-muted">
      {timeAgo(entry.at)}
    </time>
  )

  if (entry.kind === 'joined') {
    return (
      <article className="flex items-center gap-3 rounded-xl2 border border-line bg-paper p-3">
        <Avatar name={entry.actorName} image={entry.actorImage} />
        <p className="min-w-0 flex-1 text-sm text-ink">
          <span className="font-semibold">{who}</span> joined Gimme 🎉
        </p>
        {when}
      </article>
    )
  }

  const cover = getCover(entry.cover)
  return (
    <article className="rounded-xl2 border border-line bg-paper p-3 shadow-card">
      <div className="flex items-center gap-3">
        <Avatar name={entry.actorName} image={entry.actorImage} />
        <p className="min-w-0 flex-1 text-sm text-ink">
          <span className="font-semibold">{who}</span> started a list
        </p>
        {when}
      </div>
      {/* The share page, same as the link a friend would send. */}
      <Link
        href={`/w/${entry.shareId}`}
        className="mt-3 flex items-center gap-3 rounded-2xl bg-cream p-2.5 transition active:scale-[0.99]"
      >
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl ${cover.bg}`}
          aria-hidden="true"
        >
          {cover.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-base font-semibold text-ink">{entry.title}</span>
          <span className="mt-0.5 block text-xs text-muted">
            {entry.occasion} · {entry.itemCount} {entry.itemCount === 1 ? 'item' : 'items'}
          </span>
        </span>
        <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </article>
  )
}

function Avatar({ name, image }: { name?: string; image?: string }) {
  if (image) {
    return <Image src={image} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full object-cover" />
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-sm font-semibold text-accent"
    >
      {name ? initials(name) : '👋'}
    </span>
  )
}
