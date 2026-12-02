'use client'
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { PlusIcon, SparklesIcon } from 'lucide-react'
import { useUser } from '@clerk/nextjs'
import { BrandMark } from '@/components/BrandMark'
import { MobileScreen } from '@/components/MobileScreen'
import { BottomNav } from '@/components/BottomNav'
import { ListCard } from '@/components/ListCard'
import { SavedListCard } from '@/components/SavedListCard'
import { useWishlistApi } from '@/lib/wishlist-api'
import { useWishlists } from '@/contexts/WishlistContext'
import { SavedList, Wishlist } from '@/types/wishlist'

const sectionHeading = 'pt-2 text-xs font-semibold uppercase tracking-widest text-muted'

export default function Lists() {
  const { user } = useUser()
  const api = useWishlistApi()
  const { rememberOwnedLists } = useWishlists()
  const [myLists, setMyLists] = useState<Wishlist[]>([])
  const [savedLists, setSavedLists] = useState<SavedList[]>([])
  // Id of the user whose lists have finished loading; loading until it matches.
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const loading = !user || loadedFor !== user.id
  const firstName = user?.firstName ?? 'there'

  useEffect(() => {
    if (!user) return
    let cancelled = false
    Promise.all([
      api.fetchMyLists(user.id),
      // Saved lists are extra: if they fail to load, still show the user's own lists.
      api.fetchSavedLists().catch((error) => {
        console.error('saved lists failed to load', error)
        return [] as SavedList[]
      }),
    ])
      .then(([mine, saved]) => {
        if (cancelled) return
        setMyLists(mine)
        // So a signed-out visit to one of these links from this browser is recognised.
        rememberOwnedLists(mine.map((list) => list.shareId))
        setSavedLists(saved)
      })
      .finally(() => {
        if (!cancelled) setLoadedFor(user.id)
      })
    return () => {
      cancelled = true
    }
  }, [user, api, rememberOwnedLists])

  const hasOwn = myLists.length > 0
  const hasSaved = savedLists.length > 0
  const intro = hasOwn
    ? 'Your lists are looking good. Share one to get gifts moving.'
    : hasSaved
      ? "The lists you're shopping from are below. Start your own whenever you like."
      : 'Start a list and share it with the people who ask what you want.'

  return (
    <MobileScreen>
      <header className="px-5 pb-4 pt-10">
        <BrandMark className="text-xs text-accent" />
        <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Hi, {firstName}</h1>
        {!loading && <p className="mt-1 text-sm text-muted">{intro}</p>}
      </header>
      <main className="space-y-3 px-5">
        {loading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-20 rounded-xl2 bg-paper/60" />
            <div className="h-20 rounded-xl2 bg-paper/60" />
          </div>
        ) : !hasOwn && !hasSaved ? (
          <div className="rounded-xl2 border border-dashed border-line bg-paper/60 px-6 py-12 text-center">
            <SparklesIcon className="mx-auto h-6 w-6 text-accent" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-ink">No lists yet</h2>
            <p className="mx-auto mt-1 max-w-[16rem] text-sm leading-relaxed text-muted">
              Birthday, housewarming, or just a running list of things you love.
            </p>
            <Link
              href="/create"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-cream"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              Create a list
            </Link>
          </div>
        ) : (
          <>
            {hasOwn && (
              <section aria-label="Your lists" className="space-y-3">
                {hasSaved && <h2 className={sectionHeading}>Your lists</h2>}
                {myLists.map((list, index) => (
                  <motion.div
                    key={list.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.06, duration: 0.35 }}
                  >
                    <ListCard list={list} />
                  </motion.div>
                ))}
                <Link
                  href="/create"
                  className="flex items-center justify-center gap-2 rounded-xl2 border border-dashed border-line py-4 text-sm font-semibold text-muted transition active:scale-[0.99]"
                >
                  <PlusIcon className="h-4 w-4" aria-hidden="true" />
                  New list
                </Link>
              </section>
            )}
            {hasSaved && (
              <section aria-label="Shopping for" className="space-y-3">
                <h2 className={sectionHeading}>Shopping for</h2>
                {savedLists.map((list, index) => (
                  <motion.div
                    key={list.shareId}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.06, duration: 0.35 }}
                  >
                    <SavedListCard list={list} />
                  </motion.div>
                ))}
              </section>
            )}
            {!hasOwn && (
              <Link
                href="/create"
                className="flex items-center gap-3 rounded-xl2 border border-dashed border-line bg-paper/60 p-4 transition active:scale-[0.99]"
              >
                <SparklesIcon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">Start your own list</span>
                  <span className="block text-xs text-muted">So people know what to get you, too.</span>
                </span>
                <PlusIcon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            )}
          </>
        )}
        <div className="mt-6 rounded-xl2 bg-ink p-5 text-cream">
          <h2 className="font-display text-base font-semibold">Your lists stay a surprise</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-cream/70">
            We never show you what&apos;s been bought. Visitors see the claimed items — you just see your
            list, exactly as you wrote it.
          </p>
        </div>
      </main>
      <BottomNav />
    </MobileScreen>
  )
}
