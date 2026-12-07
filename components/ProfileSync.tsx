'use client'
import { useEffect } from 'react'
import { useUser } from '@clerk/nextjs'
import { useWishlistApi } from '@/lib/wishlist-api'

// What was last sent, so moving between pages doesn't repeat the call.
let lastSent: string | null = null

/**
 * Keeps the signed-in user's feed profile (name, photo, when they joined) in
 * step with Clerk. The first call after signing up is what puts "joined
 * Gimme" in the activity feed. Best effort: a failure must never block a page.
 */
export function ProfileSync() {
  const { user } = useUser()
  const api = useWishlistApi()

  useEffect(() => {
    if (!user) return
    const profile = {
      displayName: user.fullName?.trim() || null,
      // Without a real photo imageUrl is Clerk's generic placeholder.
      imageUrl: user.hasImage ? user.imageUrl : null,
      joinedAt: user.createdAt,
    }
    const key = JSON.stringify([user.id, profile.displayName, profile.imageUrl])
    if (key === lastSent) return
    lastSent = key
    api.touchProfile(profile).catch((error) => {
      lastSent = null
      console.error('profile sync failed', error)
    })
  }, [user, api])

  return null
}
