# Following, Activity Feed and Owner Preview Implementation Plan

> **Superseded, not built.** Replaced by `2026-11-30-saved-lists.md`. The owner-preview fix is tracked in `docs/backlog.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners never see claims when they open their own share link. Signed-in users can follow each other, open the lists of the people they follow, and read a 14-day activity feed. Profiles are cleaned up when an account is deleted.

**Architecture:** Two new tables, `profiles` and `follows`, plus a `hidden_from_followers` flag on `wishlists`. Every read of profile data goes through `security definer` functions (`touch_profile`, `search_profiles`, `get_profile`, `get_connections`, `get_feed`), the same pattern `purchases` uses. The feed is assembled on read (approach A in the spec). A Clerk webhook, using a server-only service-role client, deletes or refreshes profiles.

**Tech Stack:** Next.js 16 App Router, React 18, Tailwind 3, Clerk (`@clerk/nextjs` 7), Supabase Postgres with row-level security (RLS), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-24-follows-feed-owner-preview-design.md` (read it first; this plan argues from it).

## Global Constraints

- Follow `CLAUDE.md`. In particular:
  - The user id is `auth.jwt() ->> 'sub'` (text). Never use `auth.uid()`.
  - `lib/wishlist-api.ts` is the only client-side module that talks to Supabase.
  - Route protection lives in `proxy.ts`.
  - Migrations must be re-runnable.
- **No new function or response may read `public.purchases` or carry claim data.** That includes counts.
- `purchases` grants and policies are untouched.
- New functions: `security definer`, `set search_path = ''`, `revoke all ... from public`, `grant execute ... to authenticated` (not `anon`).
- The feed window is **14 days** and the page size is **50**. A profile's `last_active_at` is only written when it's older than **5 minutes**. Search needs at least **2 characters** and returns at most **20** results.
- Placeholder name: `Gimme user`. Profiles with this name are excluded from search.
- localStorage key: `wishlisted:owned-lists`. Keep the old `wishlisted:` prefix.
- Mobile-first: screens wrap in `MobileScreen`, actions use bottom `Sheet`s. Never use `window.confirm` or `alert`.
- Copy must have no em dashes.
- **The Supabase project is shared by dev, e2e and production** (ref `kxicwfigzrtlmkkvkilu`). Before applying any migration with the Supabase MCP `apply_migration`, show the SQL to the user and get a yes in the current session. After applying, regenerate `lib/supabase/database.types.ts` and run the security and performance advisors.
- Work on a branch made from `main`: `git switch -c feat/follows-feed main`. The current branch is a spike.
- "Verify" in every task means all four pass: `npx tsc --noEmit`, `npm run lint`, `npm run build`, and the named Playwright specs (`npx playwright test <spec>`).

## Review Focus

1. **Search text with `%`, `_` or `\`:** it must match literally, not as a wildcard. Test: `search_profiles` escapes LIKE characters (Task 4).
2. **Tapping Follow twice, or following someone you already follow:** no error, still one row. Test: double follow is a no-op (Task 4).
3. **A followed person deletes or hides a list after creating it:** the feed entry disappears, with no broken card. Test: hidden and deleted lists leave the feed (Task 6).
4. **Owner signed in on their own link while a claim exists:** no claim count, no "Covered by", no claim buttons. Test: owner preview (Task 1).
5. **Webhook called with a bad or missing signature:** 400, nothing changes. Test (Task 7).

---

### Task 1: Owner preview when signed in

**Files:**
- Modify: `lib/wishlist-api.ts` (`fetchSharedList` return type)
- Modify: `app/w/[shareId]/SharedListView.tsx`
- Modify: `contexts/WishlistContext.tsx` (owned-lists set)
- Modify: `app/lists/page.tsx`, `app/list/[listId]/page.tsx` (record owned share ids)
- Modify: `components/ShareSheet.tsx` (tip line)
- Test: `e2e/surprise-mode.spec.ts`

**Interfaces:**
- Produces:
  - `fetchSharedList(shareId: string): Promise<SharedList | null>`, exported from `lib/wishlist-api.ts`, with `interface SharedList { list: Wishlist; isOwner: boolean }`.
  - From `useWishlists()`: `ownedShareIds: string[]` and `rememberOwnedLists(shareIds: string[]): void`. It stores a deduplicated set under `wishlisted:owned-lists`, using the existing `read`/`write` helpers.

- [ ] **Step 1: Rewrite the owner half of `surprise mode > a friend claims a gift...`**

  Replace the block after `// The owner, on the same share link` with:

```ts
await ownerPage.goto(`/w/${list.shareId}`)
await expect(ownerPage.getByText('This is your list. Claimed gifts are hidden from you.')).toBeVisible()
await expect(ownerPage.getByRole('link', { name: 'Edit your list' })).toHaveAttribute('href', `/list/${list.id}`)
await expect(itemCard(ownerPage, 'Ceramic Teapot')).toBeVisible()
await expect(ownerPage.getByRole('button', { name: /I bought this|Still available|All \(/ })).toHaveCount(0)
await expect(ownerPage.getByText(/Covered by|covering this|hidden from Erin/)).toHaveCount(0)
await expect(ownerPage.getByText('Gus Gifter')).toHaveCount(0)
```

  Keep the `/list/${list.id}` and raw-HTML checks as they are.

- [ ] **Step 2: Replace `the owner cannot claim their own gifts`**

  The UI no longer offers the claim button, so check the guard at the database:

```ts
test('the owner cannot claim their own gifts', async ({ lists, ownerDb }) => {
  const list = await lists.create('Own claim', [{ title: 'Board Game' }])
  const { error } = await ownerDb.rpc('claim_item', { p_item_id: list.items[0].id, p_gifter_name: 'Sneaky Owner' })
  expect(error?.message).toContain('own_list')
})
```

- [ ] **Step 3: Run `npx playwright test surprise-mode`. Expected: FAIL on the owner-preview text.**

- [ ] **Step 4: Implement**
  - `fetchSharedList` returns `{ list, isOwner: payload.is_owner }`.
  - When `isOwner` is true, `SharedListView` renders:
    - a bar with the exact text `This is your list. Claimed gifts are hidden from you.` and a link `Edit your list` to `/list/[id]`;
    - all items as `ItemCard mode="owner"` with no `onEdit` or `onRemove`.
  - In owner mode it does **not** render the "hidden from" banner, the filter bar, or the `ClaimSheet`.
  - On an owner load, it calls `rememberOwnedLists([shareId])`.
  - `/lists` calls `rememberOwnedLists` with all of the owner's share ids once lists load. `/list/[id]` does the same with its one id.
  - In `ShareSheet`, under the link box, add `Tip: open it while signed in to preview without spoilers.`

- [ ] **Step 5: Verify (`surprise-mode`, `public`, `owner`). Expected: PASS.**

- [ ] **Step 6: Commit** `feat: show owners a spoiler-free preview of their own share link`

### Task 2: Cover for signed-out owners on a known device

**Files:**
- Create: `components/OwnerCover.tsx`
- Modify: `app/w/[shareId]/SharedListView.tsx`
- Test: `e2e/surprise-mode.spec.ts`

**Interfaces:**
- Consumes: `ownedShareIds` (Task 1).
- Produces: `OwnerCover({ firstName, shareId, onContinue }: { firstName: string; shareId: string; onContinue: () => void })`.

- [ ] **Step 1: Write the test** `a signed-out owner on a device they used is covered before any items show`.
  - Create a list with a claim by a visitor named `Gus Gifter`.
  - Open a `newVisitor()` page and seed `localStorage['wishlisted:owned-lists'] = JSON.stringify([list.shareId])` via `page.addInitScript`.
  - Go to the link. Assert:
    - `Looks like this is your list. Claimed gifts are hidden to keep the surprise.` is visible;
    - `itemCard(page, 'Ceramic Teapot')` has count 0;
    - `Gus Gifter` has count 0.
  - Click `I'm not Erin`, then assert the heading `Erin's <title>` and `Still available (1)` are visible.

  Add a second check in the same test: a fresh `newVisitor()` with no seeded storage sees no cover.

- [ ] **Step 2: Run the test. Expected: FAIL (no cover).**

- [ ] **Step 3: Implement.**
  - Show the cover when Clerk's `useAuth().isSignedIn === false`, `ownedShareIds` includes the share id, and the visitor hasn't clicked continue in this page session (component state only).
  - The cover replaces the whole view, so no item renders behind it.
  - Primary button: `<SignInButton mode="modal" forceRedirectUrl={`/w/${shareId}`}>` labelled `Sign in to see your list`.
  - Secondary button: `I'm not {firstName}`.
  - While `isLoaded` is false, keep showing the existing loading skeleton. Never flash the items.

- [ ] **Step 4: Verify (`surprise-mode`). Expected: PASS.**

- [ ] **Step 5: Commit** `feat: cover share links for signed-out owners on their own device`

### Task 3: Profiles, follows, and the second e2e user

**Files:**
- Create: `supabase/migrations/20261124000000_profiles_follows.sql`
- Modify: `lib/supabase/database.types.ts` (regenerated)
- Modify: `lib/wishlist-api.ts` (`touchProfile`), `app/providers.tsx` (`ProfileSync`)
- Create: `components/ProfileSync.tsx`
- Modify: `e2e/support/users.ts` (`FRIEND`, `FRIEND_STATE`, `friendId()`), `e2e/global-setup.ts`, `e2e/auth.setup.ts`, `e2e/support/fixtures.ts` (`friendPage`, `friendDb`), the teardown file next to global setup
- Test: `e2e/people.spec.ts` (new)

**Interfaces:**
- Produces:
  - Tables `profiles(user_id text pk, display_name text not null, image_url text, last_active_at timestamptz not null default now(), created_at timestamptz not null default now())` and `follows(follower_id text, followee_id text, created_at timestamptz default now(), primary key (follower_id, followee_id), check (follower_id <> followee_id))`. Both id columns of `follows` reference `profiles(user_id) on delete cascade`. Add an index on `follows(followee_id)`.
  - Column `wishlists.hidden_from_followers boolean not null default false`.
  - `touch_profile() returns void`.
  - `useWishlistApi().touchProfile(): Promise<void>`.
  - `FRIEND = { email: 'e2e-friend+clerk_test@example.com', username: 'e2e_friend', firstName: 'Fran', lastName: 'Follower', fullName: 'Fran Follower' }`.
  - Fixtures `friendPage: Page` and `friendDb: Db` (worker-scoped, like `ownerDb`).

- [ ] **Step 1: Clerk dashboard (dev instance; ask the user to do this, or confirm it's done).**
  - Sessions, then Customize session token, then add `{"name": "{{user.full_name}}", "image_url": "{{user.image_url}}", "has_image": "{{user.has_image}}"}`.

- [ ] **Step 2: Write the tests in `e2e/people.spec.ts`.** Use `test.describe.configure({ mode: 'serial' })`, since tests share the owner and friend follow rows.
  - `touch_profile stores the name from the session token`: after `friendDb.rpc('touch_profile')`, `friendDb.rpc('get_profile', { p_user_id: friendId() })` has `display_name === 'Fran Follower'`. (`get_profile` lands in Task 4; until then assert through the Supabase MCP `execute_sql` in the step 5 check, and move this assertion over in Task 4.)
  - `profiles are not directly readable`: `friendDb.from('profiles').select()` returns an error or zero rows.
  - `you can only follow as yourself`: `friendDb.from('follows').insert({ follower_id: ownerId(), followee_id: friendId() })` errors.
  - `you cannot follow yourself`: inserting `{ follower_id: friendId(), followee_id: friendId() }` errors.

- [ ] **Step 3: Write the migration.**
  - RLS on both tables.
  - `revoke all on profiles from anon, authenticated`.
  - `follows`:
    - grant select, insert, delete to `authenticated`;
    - policies: select where you are the follower or the followee; insert `with check (follower_id = (select auth.jwt() ->> 'sub'))`; delete where you are the follower or the followee.
  - `touch_profile`:
    - name is the `name` claim, trimmed, if non-empty; otherwise the caller's latest `wishlists.owner_name`; otherwise the existing name; otherwise `Gimme user`;
    - `image_url` is the `image_url` claim only when `has_image` is `true`, else null;
    - upsert on `user_id`;
    - `last_active_at = now()` only when the stored value is older than 5 minutes.
  - Show the SQL to the user. Apply it once they approve, regenerate the types, and run the advisors.

- [ ] **Step 4: Wire it up.**
  - `ProfileSync` is a client component that renders nothing. When `useAuth().isSignedIn` is true, it calls `touchProfile()` once per mount and swallows errors.
  - Mount it inside `Providers`.
  - Global setup: `ensureUser(FRIEND)`, set `E2E_FRIEND_ID`, and call `touch_profile` for both users through `userDb`.
  - `auth.setup.ts` signs the friend in too and saves `FRIEND_STATE = 'e2e/.auth/friend.json'`.
  - Teardown deletes follows where either side is the friend.

- [ ] **Step 5: Verify (`people`, plus the full suite once, since global setup changed). Expected: PASS.**
  - Through `execute_sql`, confirm both e2e users have profile rows with the right names.

- [ ] **Step 6: Commit** `feat: add profiles and follows tables with token-based profile sync`

### Task 4: Search, person page, follow button, hide from followers

**Files:**
- Create: `supabase/migrations/20261124000100_people_functions.sql`
- Create: `types/people.ts`
- Modify: `lib/wishlist-api.ts`
- Create: `app/people/page.tsx`, `app/people/[userId]/page.tsx`, `components/PersonRow.tsx`, `components/FollowButton.tsx`
- Modify: `app/w/[shareId]/SharedListView.tsx` (follow button), `components/ListForm.tsx` (switch), `types/wishlist.ts` (`hiddenFromFollowers`), `proxy.ts` (`/people(.*)`)
- Test: `e2e/people.spec.ts`

**Interfaces:**
- Consumes: Task 3 tables, `friendPage`, `friendDb`.
- Produces:
  - In `types/people.ts`:
    - `PersonSummary { userId: string; name: string; imageUrl?: string; isFollowing: boolean }`
    - `ListSummary { title: string; occasion: string; eventDate?: string; cover: CoverKey; shareId: string; itemCount: number; createdAt: string }`
    - `PersonProfile extends PersonSummary { followerCount: number; followingCount: number; lists: ListSummary[] }`
  - SQL functions:
    - `search_profiles(p_query text) returns jsonb` (array)
    - `get_profile(p_user_id text) returns jsonb` (null when there's no profile)
  - API:
    - `searchProfiles(query: string): Promise<PersonSummary[]>`
    - `fetchProfile(userId: string): Promise<PersonProfile | null>`
    - `follow(userId: string): Promise<void>`
    - `unfollow(userId: string): Promise<void>`
  - `Wishlist.hiddenFromFollowers: boolean`, and `ListDetailsInput.hiddenFromFollowers?: boolean`.
  - `FollowButton({ userId, initialFollowing }: { userId: string; initialFollowing: boolean })`.

- [ ] **Step 1: Write the tests** (append to `people.spec.ts`).
  - `follow from a shared link`:
    - The owner creates a list.
    - `friendPage` opens `/w/<shareId>`, clicks `Follow Erin`, and the button reads `Following`.
    - On `/people/<ownerId>`, the list title is visible and links to `/w/<shareId>`.
  - `signed-out visitors are asked to sign in to follow`: a `newVisitor()` clicks `Follow Erin` and a Clerk sign-in dialog opens.
  - `no follow button on your own list`: `ownerPage` on the link has no `Follow Erin` button.
  - `hidden lists stay off person pages but the link still works`:
    - The owner toggles `Hide from followers` in the edit sheet.
    - The friend's `/people/<ownerId>` doesn't show the list.
    - The friend's `/w/<shareId>` still shows the list heading.
  - `search finds people by name, never yourself`:
    - `friendPage` on `/people` types `Endtoend` and sees `Erin Endtoend`.
    - Typing `Follower` doesn't show `Fran Follower`.
  - `search treats % and _ literally`: `friendDb.rpc('search_profiles', { p_query: '%%' })` returns `[]`.
  - `double follow is a no-op`: calling `follow(ownerId)` twice through `friendDb` (insert with `ignoreDuplicates`) gives no error, and `follower_count` stays the same.
  - `person pages never carry claim data`:
    - A visitor claims an item as `Gus Gifter`.
    - `JSON.stringify(await ownerDb.rpc('get_profile', { p_user_id: ownerId() }))` contains neither `Gus Gifter` nor `purchase`.
  - Move Task 3's display-name assertion onto `get_profile`.

- [ ] **Step 2: Run. Expected: FAIL.**

- [ ] **Step 3: Write and apply the migration (with the user's approval, as in Task 3).**
  - `search_profiles`:
    - trims the query and returns `[]` under 2 characters;
    - escapes `\`, `%` and `_` before `ilike '%' || q || '%'`;
    - excludes the caller and `Gimme user`;
    - orders by `display_name` and returns at most 20 rows with `is_following`.
  - Add the index `profiles (lower(display_name) text_pattern_ops)`, or a trigram index if the extension is on (builder's choice).
  - `get_profile`: follower and following counts, `is_following`, and lists where `hidden_from_followers = false`, newest first, with `item_count` from `wishlist_items` only.

- [ ] **Step 4: Implement the UI.**
  - `/people`: a search input with a 250ms debounce, `PersonRow` results, and an empty-state hint.
  - `/people/[userId]`: photo or `initials()`, the name, counts, a `FollowButton`, and list cards linking to `/w/[shareId]`. Show "This person hasn't shared any lists yet." when there are none, and a not-found state when the profile is null.
  - `FollowButton`:
    - optimistic toggle between `Follow` and `Following`, reverting on error;
    - signed out, it renders `SignInButton mode="modal"` with `forceRedirectUrl` set to the current path.
  - Shared list: `Follow {firstName}` below the header, hidden when `isOwner`.
  - `ListForm`: a `Hide from followers` switch with the hint `Only people with the link can see it.`. `createList` and `updateList` write `hidden_from_followers`.
  - `proxy.ts`: protect `/people(.*)`.

- [ ] **Step 5: Verify (`people`, `editing`, `owner`, `surprise-mode`). Expected: PASS.**

- [ ] **Step 6: Commit** `feat: find and follow people, and hide lists from followers`

### Task 5: Manage followers on the You page

**Files:**
- Create: `supabase/migrations/20261124000200_connections.sql`
- Modify: `lib/wishlist-api.ts`, `app/profile/page.tsx`
- Create: `app/profile/connections/page.tsx`, `components/RemoveFollowerSheet.tsx`
- Test: `e2e/people.spec.ts`

**Interfaces:**
- Consumes: `PersonSummary`, `PersonRow`, `FollowButton` (Task 4).
- Produces:
  - SQL `get_connections() returns jsonb` → `{ followers: PersonSummary-shaped[], following: PersonSummary-shaped[] }` for the caller.
  - API `fetchConnections(): Promise<{ followers: PersonSummary[]; following: PersonSummary[] }>` and `removeFollower(userId: string): Promise<void>`.

- [ ] **Step 1: Write the test** `remove a follower`.
  - The friend follows the owner.
  - `ownerPage` goes to `/profile`, then taps `Followers`.
  - `Fran Follower` is listed. Tap `Remove`; the sheet asks `Remove Fran Follower?`; tap `Remove`.
  - The row is gone.
  - `friendDb` `get_profile(ownerId)` has `is_following === false`.

- [ ] **Step 2: Run. Expected: FAIL.**

- [ ] **Step 3: Implement.**
  - The `/profile` page shows `Followers N` and `Following N`, linking to `/profile/connections?tab=followers|following`.
  - The connections page has two tabs. Followers rows get `Remove`, which opens `RemoveFollowerSheet`. Following rows get a `FollowButton`.
  - Apply the migration with the user's approval and regenerate the types.

- [ ] **Step 4: Verify (`people`, `profile`). Expected: PASS.**

- [ ] **Step 5: Commit** `feat: see and remove followers from the You page`

### Task 6: Activity feed

**Files:**
- Create: `supabase/migrations/20261124000300_feed.sql`
- Modify: `types/people.ts`, `lib/wishlist-api.ts`, `components/BottomNav.tsx`, `proxy.ts` (`/feed(.*)`)
- Create: `app/feed/page.tsx`, `components/FeedEntryRow.tsx`
- Test: `e2e/feed.spec.ts` (new, `mode: 'serial'`)

**Interfaces:**
- Consumes: `follows`, `profiles`, `PersonRow` styles.
- Produces:
  - Type `FeedEntry`:

```ts
type FeedEntry = {
  kind: 'active' | 'list_created' | 'followed'
  at: string
  actor: { userId: string; name: string; imageUrl?: string }
  list?: { shareId: string; title: string; cover: CoverKey }
  target?: { userId: string; name: string }
}
```

  - SQL `get_feed(p_before timestamptz default now()) returns jsonb` (array).
  - API `fetchFeed(before?: string): Promise<FeedEntry[]>`.

- [ ] **Step 1: Write the tests.**
  - `a followed person's new list shows in the feed and opens as a gifter`:
    - The friend follows the owner, and the owner creates a list.
    - `friendPage` on `/feed` sees `Erin Endtoend` and `created <title>`.
    - Tapping the entry lands on `/w/<shareId>`, and tapping the name lands on `/people/<ownerId>`.
  - `hidden and deleted lists leave the feed`:
    - Hiding the list removes the entry.
    - Unhiding it, then deleting the list, also removes it.
  - `followed entries`:
    - Insert a throwaway profile `e2e_target_<rand>` with `adminDb()` (Task 7 adds it; until then, insert through `execute_sql` in a manual check, and convert to `adminDb` in Task 7).
    - The owner follows it.
    - The friend's feed shows `Erin Endtoend followed <name>`.
  - `unfollowing empties the feed of that person`.
  - `the feed never carries claim data`: after a claim on the owner's list, `JSON.stringify(friendDb.rpc('get_feed'))` contains neither `Gus Gifter` nor `purchase`.
  - `empty state`: `ownerPage` (who follows no one at this point) sees `Find people` linking to `/people`.

- [ ] **Step 2: Run. Expected: FAIL.**

- [ ] **Step 3: Write and apply the migration (with the user's approval).** `get_feed` is a `union all` of three sets, limited to followees of the caller:
  - `active` from `profiles.last_active_at`;
  - `list_created` from `wishlists.created_at` where `hidden_from_followers = false`;
  - `followed` from `follows.created_at` where the follower is a followee, joined to the target's profile.

  Each set is filtered to `at > now() - interval '14 days' and at < p_before`, ordered by `at desc`, and limited to 50. Check the query plan with `explain` and add indexes for `wishlists(owner_id, created_at)` and `follows(follower_id, created_at)` if the plan scans.

- [ ] **Step 4: Implement the UI.**
  - Entry copy:
    - `active`: `{name} was active`
    - `list_created`: `{name} created {title}`
    - `followed`: `{name} followed {target}`
  - Each entry shows a relative time (reuse or add a helper in `utils/format.ts`).
  - `Load more` passes the last entry's `at` as `before`, and hides when a page returns fewer than 50 entries.
  - The header links to `/people`. The empty state reads `Follow the people you shop for to see their new lists here.` with a `Find people` link.
  - `BottomNav` order: Lists, Feed (`NewspaperIcon` or similar), New list, You.

- [ ] **Step 5: Verify (`feed`, `people`, full suite once). Expected: PASS.**

- [ ] **Step 6: Commit** `feat: add a 14-day activity feed of people you follow`

### Task 7: Account deletion webhook, admin client, backfill

**Files:**
- Create: `lib/supabase/admin.ts`, `app/api/webhooks/clerk/route.ts`, `scripts/backfill-profiles.mjs`, `e2e/webhook.spec.ts`
- Modify: `e2e/support/db.ts` (`adminDb()`), `e2e/support/env.ts` (`serviceRoleKey`, `webhookSecret`), `.env.local.example`, `package.json` (`"backfill:profiles"`), `CLAUDE.md`, `e2e/feed.spec.ts` (switch to `adminDb`)

**Interfaces:**
- Produces:
  - `createAdminClient(): SupabaseClient<Database>` in `lib/supabase/admin.ts`. Its first line is `import 'server-only'`, and it reads `SUPABASE_SERVICE_ROLE_KEY`.
  - `POST /api/webhooks/clerk` returns 200 `{ ok: true }` or 400.
  - `adminDb(): Db` for tests.

- [ ] **Step 1: Write the tests** in `webhook.spec.ts`, using Playwright `request`.
  - Sign each payload in Standard Webhooks format with `node:crypto`: HMAC-SHA256, keyed with the base64-decoded secret after `whsec_`, over `${id}.${timestamp}.${body}`, sent in the `svix-id`, `svix-timestamp` and `svix-signature: v1,<b64>` headers. Put this in a `signWebhook(body: string)` helper in `e2e/support/`.
  - `rejects unsigned and badly signed requests`: both return 400, and a seeded throwaway profile still exists.
  - `user.deleted removes the profile and its follows`:
    - Seed profile `e2e_gone_<rand>` and a follow from the owner to it, using `adminDb`.
    - POST `{ type: 'user.deleted', data: { id } }` and expect 200.
    - Both rows are gone.
  - `user.updated refreshes name and photo but not last_active_at`:
    - Seed a profile with a known `last_active_at`.
    - POST `user.updated` with `first_name`/`last_name` and `has_image: false`.
    - The name is updated, `image_url` is null, and `last_active_at` is unchanged.
  - `user.updated` for an unknown id doesn't create a profile.

- [ ] **Step 2: Run. Expected: FAIL (404).**

- [ ] **Step 3: Implement.**
  - The route uses `verifyWebhook(req)` from `@clerk/nextjs/webhooks`. Read `node_modules/@clerk/nextjs/dist/types/webhooks.d.ts` and the Next 16 route handler docs first.
  - It returns 400 on a verification error and ignores other event types with 200.
  - It is **not** added to the protected routes in `proxy.ts`.
  - `.env.local.example` gains `CLERK_WEBHOOK_SIGNING_SECRET=` and `SUPABASE_SERVICE_ROLE_KEY=` (server-only, with a comment).
  - `CLAUDE.md`: add `lib/supabase/admin.ts` as the third server-side exception. Note that it's used only by the Clerk webhook, may only write `profiles` and `follows`, and must never be imported from a client component.

- [ ] **Step 4: Write `scripts/backfill-profiles.mjs`.**
  - It's a dry run by default and writes only with `--apply`.
  - Reads `.env.local` via dotenv, like the seed script.
  - Selects distinct `owner_id` from `wishlists` using the service role.
  - Gets users in batches with `clerk.users.getUserList({ userId: [...] })`.
  - Builds the name from `firstName lastName`, falling back to the latest `owner_name`, then `Gimme user`.
  - Uses `imageUrl` only when `hasImage` is true.
  - Sets `last_active_at` from `lastActiveAt ?? lastSignInAt ?? now`.
  - Upserts, but never overwrites a newer `last_active_at`.
  - Prints the counts: found, created, updated, missing in Clerk.
  - Unlike the seed script, it allows live keys, because it has to run in production. The dry-run default is the guard.

- [ ] **Step 5: Verify (`webhook`, `feed`).**
  - Expected: PASS.
  - Also run `npm run backfill:profiles` (dry run) against dev and show the user the counts.

- [ ] **Step 6: Commit** `feat: clean up profiles when Clerk accounts are deleted, and backfill existing owners`

### Task 8: Privacy page, docs, final check

**Files:**
- Modify: `app/privacy/page.tsx`, `README.md` (routes, env vars), `e2e/README.md` (friend user, new specs table rows)

- [ ] **Step 1: Update the privacy page.** Add a section titled `Following and the activity feed` that says:
  - signed-in users can find you by name;
  - they can see your lists that aren't hidden from followers;
  - followers see when you were last active, lists you create, and who you follow;
  - claims never appear;
  - deleting your account removes your profile and follows.

- [ ] **Step 2: Update both READMEs** (new routes `/feed`, `/people`, `/people/[userId]`, `/profile/connections`, `/api/webhooks/clerk`, the new env vars, the second e2e user).

- [ ] **Step 3: Final verify.** Run `npx tsc --noEmit`, `npm run lint`, `npm run build` and `npm run test:e2e`, plus the security and performance advisors. Expected: all pass, and the advisors show no new warnings beyond the known `purchases` one.

- [ ] **Step 4: Commit** `docs: explain following and the feed in privacy and READMEs`

## Hand-off checklist (outside the repo)

| Step | Dev / e2e | Production |
| --- | --- | --- |
| Session token claims `name`, `image_url`, `has_image` | Clerk dev instance | Clerk prod instance |
| Migrations applied, types regenerated, advisors run | Shared Supabase project (once) | Same project |
| `CLERK_WEBHOOK_SIGNING_SECRET` | `.env.local` (from dev webhook endpoint) | Vercel env (from prod endpoint) |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.local` | Vercel env, server-only |
| Webhook endpoint `/api/webhooks/clerk` for `user.deleted`, `user.updated` | Clerk dev, via a tunnel or the dashboard's test event | Clerk prod, pointing to the prod domain |
| `npm run backfill:profiles -- --apply` | Once, with dev keys | Once, with prod Clerk key |
| Second e2e user | Created by global setup | n/a |
