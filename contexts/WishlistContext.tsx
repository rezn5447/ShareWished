'use client'
import React, { createContext, useCallback, useContext, useSyncExternalStore } from 'react'

interface WishlistContextValue {
  /**
   * Display name an anonymous gifter enters when claiming an item.
   * Persisted to localStorage so it's prefilled next time.
   */
  gifterName: string
  setGifterName: (name: string) => void
  /**
   * Claim tokens by item id. Gifters never sign in, so holding the token
   * returned by `claim_item` is what proves "I claimed this" — and is the
   * only thing that lets them undo it.
   */
  claimTokens: Record<string, string>
  rememberClaim: (itemId: string, token: string) => void
  forgetClaim: (itemId: string) => void
  /**
   * Share ids of lists this browser has seen its signed-in owner open. A later
   * signed-out visit to one of them is probably the owner, so claims stay
   * hidden behind a "This looks like your list" note.
   */
  ownedShareIds: readonly string[]
  rememberOwnedLists: (shareIds: readonly string[]) => void
  /** Share ids where this visitor asked to see what's been claimed. */
  revealedShareIds: readonly string[]
  rememberRevealed: (shareId: string) => void
}

const WishlistContext = createContext<WishlistContextValue | null>(null)
// Keys keep the app's old name: renaming them would orphan gifters' saved
// claim tokens, and they'd lose the ability to undo a claim.
const STORAGE_KEY = 'wishlisted:gifter-name'
const CLAIMS_KEY = 'wishlisted:claims'
const OWNED_KEY = 'wishlisted:owned-lists'
const REVEALED_KEY = 'wishlisted:revealed-lists'
const NO_CLAIMS: Record<string, string> = {}
const NO_IDS: readonly string[] = []

// Minimal localStorage-backed store for useSyncExternalStore. Falls back to
// memory when storage is unavailable (private mode), so values still last
// for the session.
const memory = new Map<string, string>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Keeps other tabs in sync, e.g. a claim made in a second tab.
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return memory.get(key) ?? null
  }
}

function write(key: string, value: string) {
  memory.set(key, value)
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* storage unavailable — the in-memory copy is used instead */
  }
  listeners.forEach((listener) => listener())
}

// useSyncExternalStore needs a stable snapshot, so cache each parsed value
// against the raw string it came from.
const jsonCache = new Map<string, { raw: string | null; value: unknown }>()

function readJson<T>(key: string, fallback: T, isValid: (value: unknown) => boolean): T {
  const raw = read(key)
  const cached = jsonCache.get(key)
  if (cached && cached.raw === raw) return cached.value as T
  let value: T = fallback
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : fallback
    if (isValid(parsed)) value = parsed as T
  } catch {
    /* corrupted entry: use the fallback */
  }
  jsonCache.set(key, { raw, value })
  return value
}

const isRecord = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value)
const isStringList = (value: unknown) => Array.isArray(value) && value.every((v) => typeof v === 'string')

const readClaims = () => readJson(CLAIMS_KEY, NO_CLAIMS, isRecord)
const readOwned = () => readJson(OWNED_KEY, NO_IDS, isStringList)
const readRevealed = () => readJson(REVEALED_KEY, NO_IDS, isStringList)

/** Adds ids to a stored list, skipping the write when nothing is new. */
function addIds(key: string, current: readonly string[], ids: readonly string[]) {
  const fresh = ids.filter((id) => !current.includes(id))
  if (fresh.length > 0) write(key, JSON.stringify([...current, ...fresh]))
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const gifterName = useSyncExternalStore(
    subscribe,
    () => read(STORAGE_KEY) ?? '',
    () => '',
  )
  const claimTokens = useSyncExternalStore(subscribe, readClaims, () => NO_CLAIMS)
  const ownedShareIds = useSyncExternalStore(subscribe, readOwned, () => NO_IDS)
  const revealedShareIds = useSyncExternalStore(subscribe, readRevealed, () => NO_IDS)

  const setGifterName = useCallback((name: string) => write(STORAGE_KEY, name), [])

  const rememberClaim = useCallback((itemId: string, token: string) => {
    write(CLAIMS_KEY, JSON.stringify({ ...readClaims(), [itemId]: token }))
  }, [])

  const forgetClaim = useCallback((itemId: string) => {
    const next = { ...readClaims() }
    delete next[itemId]
    write(CLAIMS_KEY, JSON.stringify(next))
  }, [])

  const rememberOwnedLists = useCallback(
    (shareIds: readonly string[]) => addIds(OWNED_KEY, readOwned(), shareIds),
    [],
  )
  const rememberRevealed = useCallback(
    (shareId: string) => addIds(REVEALED_KEY, readRevealed(), [shareId]),
    [],
  )

  return (
    <WishlistContext.Provider
      value={{
        gifterName,
        setGifterName,
        claimTokens,
        rememberClaim,
        forgetClaim,
        ownedShareIds,
        rememberOwnedLists,
        revealedShareIds,
        rememberRevealed,
      }}
    >
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlists(): WishlistContextValue {
  const context = useContext(WishlistContext)
  if (!context) {
    throw new Error('useWishlists must be used inside a WishlistProvider')
  }
  return context
}
