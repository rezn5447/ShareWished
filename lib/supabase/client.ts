'use client'
import { useEffect, useMemo, useState } from 'react'
import { useSession } from '@clerk/nextjs'
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

/**
 * Supabase client wired to Clerk via Supabase's native third-party auth
 * support (https://supabase.com/docs/guides/auth/third-party/clerk).
 *
 * `accessToken` is called on every request; when there's a signed-in Clerk
 * session it returns that session's token, which Supabase verifies and
 * exposes to Postgres as `auth.jwt()->>'sub'` for RLS. When there's no
 * session (an anonymous gifter viewing a share link) it returns null and
 * requests fall back to the public/anon RLS policies — no sign-in required
 * to view a list or claim a gift, matching how the app has always worked.
 *
 * Requires one manual step in the Supabase dashboard: Authentication →
 * Sign In / Providers → Third Party Auth → add Clerk (using your Clerk
 * domain from the Clerk dashboard's API Keys page). Until that's connected,
 * `auth.jwt()` won't resolve and every request is treated as anonymous.
 */
export function useSupabaseClient(): SupabaseClient<Database> {
  const { isLoaded, session } = useSession()

  // Requests made before Clerk has loaded must wait for it. Sending them
  // without a token would run them as `anon`, and `get_shared_list` returns
  // claims to anon: a signed-in owner would receive who bought their gifts.
  const [clerkReady] = useState(() => deferred<ClerkSession>())
  useEffect(() => {
    if (isLoaded) clerkReady.resolve(session ?? null)
  }, [isLoaded, session, clerkReady])

  // A new client per session, so screens refetch when someone signs in or out.
  return useMemo(() => {
    return createClient<Database>(supabaseUrl, supabaseKey, {
      accessToken: async () => {
        const current = isLoaded ? session : await clerkReady.promise
        return current ? await current.getToken() : null
      },
    })
  }, [isLoaded, session, clerkReady])
}

type ClerkSession = ReturnType<typeof useSession>['session'] | null

/** A promise plus the function that settles it. Only the first value counts. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
