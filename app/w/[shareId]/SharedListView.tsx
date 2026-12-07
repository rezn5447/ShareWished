'use client'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@clerk/nextjs'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircleIcon, BookmarkIcon, CheckIcon, EyeOffIcon, GiftIcon } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { MobileScreen } from '@/components/MobileScreen'
import { ItemCard } from '@/components/ItemCard'
import { ClaimSheet } from '@/components/ClaimSheet'
import { useWishlists } from '@/contexts/WishlistContext'
import { useWishlistApi } from '@/lib/wishlist-api'
import { getCover } from '@/data/covers'
import { daysUntil, formatEventDate } from '@/utils/format'
import { Wishlist } from '@/types/wishlist'
type Filter = 'available' | 'all'
export function SharedListView() {
  const { shareId } = useParams<{ shareId: string }>()
  const {
    gifterName,
    setGifterName,
    claimTokens,
    rememberClaim,
    forgetClaim,
    ownedShareIds,
    rememberOwnedLists,
    revealedShareIds,
    rememberRevealed,
  } = useWishlists()
  const api = useWishlistApi()
  const [filter, setFilter] = useState<Filter>('available')
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; ok: boolean } | null>(null)
  const [list, setList] = useState<Wishlist | null | undefined>(undefined)
  const router = useRouter()
  const { isLoaded: authLoaded, userId } = useAuth()
  // null until we know; only fetched for signed-in visitors who don't own the list.
  const [saved, setSaved] = useState<boolean | null>(null)
  const [savePending, setSavePending] = useState(false)
  // `?save=1` means "finish the save I started before signing in".
  const searchParams = useSearchParams()
  const resumingSave = searchParams.get('save') === '1'
  const resumeHandled = useRef(false)

  // Signed-out visitors could be the owner (iMessage's browser has no session),
  // so they only get claims after asking. Signed-in visitors always ask: the
  // database strips claims for the owner.
  const showClaims = Boolean(userId) || revealedShareIds.includes(shareId)
  // Responses can land out of order when showClaims flips; only the latest counts.
  const latestRequest = useRef(0)
  const refresh = useCallback(() => {
    if (!authLoaded) return
    const request = ++latestRequest.current
    api.fetchSharedList(shareId, showClaims).then((next) => {
      if (request === latestRequest.current) setList(next)
    })
  }, [api, shareId, authLoaded, showClaims])

  useEffect(() => {
    refresh()
  }, [refresh])

  const showToast = useCallback((message: string, ok: boolean) => {
    setToast({ message, ok })
    window.setTimeout(() => setToast(null), 3200)
  }, [])

  const ownsList = Boolean(list && userId && list.ownerId === userId)
  const claimsHidden = Boolean(list) && !showClaims
  // This browser has seen the owner signed in, so a signed-out visit is probably them.
  const looksLikeOwner = claimsHidden && ownedShareIds.includes(shareId)
  useEffect(() => {
    if (ownsList) rememberOwnedLists([shareId])
  }, [ownsList, shareId, rememberOwnedLists])
  useEffect(() => {
    // A visitor holding an undo code for an item here is a friend who already claimed.
    if (!list || !claimsHidden || looksLikeOwner) return
    if (list.items.some((item) => claimTokens[item.id])) rememberRevealed(shareId)
  }, [list, claimsHidden, looksLikeOwner, claimTokens, rememberRevealed, shareId])
  const revealClaims = () => rememberRevealed(shareId)
  useEffect(() => {
    // While resuming a save, the save itself decides the state.
    if (!list || !userId || ownsList || resumingSave) return
    let cancelled = false
    api
      .isListSaved(list.shareId)
      .then((value) => {
        if (!cancelled) setSaved(value)
      })
      .catch(() => {
        if (!cancelled) setSaved(false)
      })
    return () => {
      cancelled = true
    }
  }, [api, list, userId, ownsList, resumingSave])

  useEffect(() => {
    if (!resumingSave || !authLoaded || list === undefined || resumeHandled.current) return
    // Once only: Strict Mode and re-renders must not save twice.
    resumeHandled.current = true
    const clearParam = () => router.replace(`/w/${shareId}`)
    if (!list || !userId || ownsList) {
      clearParam()
      return
    }
    api
      .saveList(list.shareId)
      .then(() => {
        setSaved(true)
        showToast('Saved to your lists', true)
      })
      .catch((error: Error) => {
        setSaved(false)
        showToast(error.message, false)
      })
      .finally(clearParam)
  }, [resumingSave, authLoaded, list, userId, ownsList, api, router, shareId, showToast])

  const items = useMemo(() => {
    if (!list) return []
    const sorted = [...list.items].sort((a, b) => Number(Boolean(a.purchase)) - Number(Boolean(b.purchase)))
    return filter === 'available' && !claimsHidden ? sorted.filter((item) => !item.purchase) : sorted
  }, [list, filter, claimsHidden])
  const claiming = list?.items.find((item) => item.id === claimingId) ?? null

  if (list === undefined) {
    return (
      <MobileScreen padBottom={false}>
        <div className="animate-pulse space-y-3 px-5 pt-10">
          <div className="h-40 rounded-xl2 bg-paper/60" />
          <div className="h-20 rounded-xl2 bg-paper/60" />
        </div>
      </MobileScreen>
    )
  }
  if (!list) {
    return (
      <MobileScreen padBottom={false}>
        <div className="px-6 py-24 text-center">
          <h1 className="font-display text-xl font-semibold text-ink">This link isn&apos;t working</h1>
          <p className="mt-2 text-sm text-muted">The list may have been deleted, or the link was mistyped.</p>
          <Link href="/" className="mt-4 inline-block text-sm font-semibold text-accent underline">
            Go to Gimme
          </Link>
        </div>
      </MobileScreen>
    )
  }
  const cover = getCover(list.cover)
  const days = daysUntil(list.eventDate)
  const claimedCount = list.items.filter((item) => item.purchase).length
  const firstName = list.ownerName.split(' ')[0]
  const confirmClaim = async (name: string) => {
    if (!claiming) return
    setGifterName(name)
    try {
      const token = await api.markPurchased(claiming.id, name)
      rememberClaim(claiming.id, token)
      showToast(`Locked in. ${firstName} won't see a thing.`, true)
    } catch (error) {
      showToast((error as Error).message, false)
    }
    setClaimingId(null)
    refresh()
  }
  const toggleSave = async () => {
    if (!userId) {
      // Come back to this list and finish the save once signed in (or signed up).
      const returnTo = `/w/${shareId}?save=1`
      router.push(`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`)
      return
    }
    setSavePending(true)
    try {
      if (saved) {
        await api.unsaveList(list.shareId)
        setSaved(false)
        showToast('Removed from your lists', true)
      } else {
        await api.saveList(list.shareId)
        setSaved(true)
        showToast('Saved to your lists', true)
      }
    } catch (error) {
      showToast((error as Error).message, false)
    }
    setSavePending(false)
  }
  // Signed-out visitors see Save too; it takes them through sign-in.
  const showSave = authLoaded && !ownsList && (!userId || saved !== null)
  const undoClaim = async (itemId: string) => {
    const token = claimTokens[itemId]
    if (!token) return
    try {
      await api.undoPurchase(itemId, token)
      forgetClaim(itemId)
    } catch (error) {
      showToast((error as Error).message, false)
    }
    refresh()
  }
  return (
    <MobileScreen padBottom={false}>
      <div className="pb-16">
        <header className={`${cover.bg} px-5 pb-6 pt-10`}>
          <div className="flex items-center justify-between">
            <BrandMark />
            {showSave && (
              <button
                type="button"
                onClick={toggleSave}
                disabled={savePending}
                aria-label="Save list"
                aria-pressed={Boolean(saved)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-[0.97] disabled:opacity-60 ${
                  saved ? 'bg-ink text-cream' : 'bg-paper/80 text-ink'
                }`}
              >
                <BookmarkIcon
                  className="h-3.5 w-3.5"
                  fill={saved ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                {saved ? 'Saved' : 'Save to Friends Lists (on Home)'}
              </button>
            )}
          </div>
          <span className="mt-4 block text-3xl" aria-hidden="true">
            {cover.emoji}
          </span>
          <h1 className="mt-2 font-display text-[28px] font-semibold leading-tight text-ink">
            {firstName}&apos;s {list.title}
          </h1>
          <p className="mt-1 text-xs font-medium text-ink/60">
            {list.occasion}
            {formatEventDate(list.eventDate) && ` · ${formatEventDate(list.eventDate)}`}
            {days !== null && days >= 0 && ` · ${days} ${days === 1 ? 'day' : 'days'} away`}
          </p>
          {list.note && (
            <p className="mt-3 rounded-2xl bg-paper/70 p-3 text-sm leading-relaxed text-ink/80">
              &quot;{list.note}&quot;
            </p>
          )}
        </header>
        {claimsHidden ? (
          <section
            aria-label="What's been bought"
            className="mx-5 -mt-3 rounded-2xl border border-line bg-paper px-4 py-4 shadow-card"
          >
            <div className="flex items-start gap-2">
              <EyeOffIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden="true" />
              {looksLikeOwner ? (
                <p className="text-[13px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">This looks like your list.</span> What people
                  bought for you stays hidden, so it&apos;s still a surprise.
                </p>
              ) : (
                <p className="text-[13px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink">Shopping for {firstName}?</span> What&apos;s been
                  bought stays hidden until you ask, so {firstName} can&apos;t spoil it by opening this link.
                </p>
              )}
            </div>
            {looksLikeOwner ? (
              <div className="mt-3 flex items-center gap-3">
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(`/w/${shareId}`)}`}
                  className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-cream"
                >
                  Sign in
                </Link>
                <button
                  type="button"
                  onClick={revealClaims}
                  className="text-xs font-semibold text-muted underline underline-offset-2"
                >
                  I&apos;m not {firstName}, show what&apos;s taken
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={revealClaims}
                className="mt-3 w-full rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-cream transition active:scale-[0.98]"
              >
                Show what&apos;s taken
              </button>
            )}
          </section>
        ) : (
          <div className="mx-5 -mt-3 flex items-start gap-2 rounded-2xl border border-line bg-paper px-3 py-3 shadow-card">
            <EyeOffIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden="true" />
            <p className="text-[12px] leading-relaxed text-muted">
              Anything marked bought is hidden from {firstName} — but visible here so two people don&apos;t
              get the same gift.
            </p>
          </div>
        )}
        {!claimsHidden && (
          <div className="sticky top-0 z-20 mt-4 flex items-center gap-2 border-b border-line bg-cream/95 px-5 py-3 backdrop-blur">
            {(['available', 'all'] as Filter[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  filter === value ? 'bg-ink text-cream' : 'bg-paper text-muted border border-line'
                }`}
              >
                {value === 'available'
                  ? `Still available (${list.items.length - claimedCount})`
                  : `All (${list.items.length})`}
              </button>
            ))}
          </div>
        )}
        {claimsHidden && <div className="mt-4" />}
        <main className="space-y-3 px-5 pt-4">
          {items.length === 0 ? (
            <div className="rounded-xl2 border border-dashed border-line bg-paper/60 px-6 py-12 text-center">
              <GiftIcon className="mx-auto h-6 w-6 text-sage" aria-hidden="true" />
              <h2 className="mt-3 font-display text-base font-semibold text-ink">
                Everything&apos;s covered
              </h2>
              <p className="mx-auto mt-1 max-w-[16rem] text-sm leading-relaxed text-muted">
                Every item on this list has been claimed by someone. Switch to &quot;All&quot; to see them.
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  mode="gifter"
                  claimedByMe={Boolean(item.purchase && claimTokens[item.id])}
                  onClaim={claimsHidden ? undefined : (claimed) => setClaimingId(claimed.id)}
                  onUndo={() => undoClaim(item.id)}
                />
              ))}
            </AnimatePresence>
          )}
          {/* Without this the gap between the tab counts reads as a bug: claimed items are filtered out here. */}
          {filter === 'available' && !claimsHidden && claimedCount > 0 && items.length > 0 && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="flex w-full items-center justify-center gap-1.5 rounded-full border border-sage/30 bg-sage-soft/40 px-4 py-2.5 text-xs font-semibold text-sage transition active:scale-[0.98]"
            >
              <CheckIcon className="h-4 w-4" aria-hidden="true" />
              {claimedCount === 1 ? '1 gift already covered' : `${claimedCount} gifts already covered`}
              <span aria-hidden="true">·</span>
              <span className="underline underline-offset-2">Show all</span>
            </button>
          )}
          <p className="pt-4 text-center text-xs text-muted">
            Want your own list?{' '}
            <Link href="/" className="font-semibold text-ink underline underline-offset-4">
              Try Gimme
            </Link>
          </p>
        </main>
      </div>
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            role="status"
            className="fixed bottom-6 left-1/2 z-50 flex w-[min(22rem,90vw)] -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-4 py-3 text-xs font-semibold text-cream shadow-lg"
          >
            {toast.ok ? (
              <CheckIcon className="h-4 w-4 text-sage" aria-hidden="true" />
            ) : (
              <AlertCircleIcon className="h-4 w-4 text-accent" aria-hidden="true" />
            )}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
      <ClaimSheet
        key={claiming?.id ?? 'claim-sheet'}
        item={claiming}
        ownerName={list.ownerName}
        defaultName={gifterName}
        onClose={() => setClaimingId(null)}
        onConfirm={confirmClaim}
      />
    </MobileScreen>
  )
}
