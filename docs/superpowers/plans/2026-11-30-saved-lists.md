# Saved Lists Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in gifter can save someone's list from its share page (signing in first if needed) and reopen it from a "Shopping for" section on the Lists tab.

**Architecture:** A `saved_lists` table with RLS on and no grants, reached only through four `security definer` functions (`save_list`, `unsave_list`, `get_saved_lists`, `is_list_saved`), the same pattern `purchases` uses. Rows reference `wishlists(id) on delete cascade`, so deleted lists drop out on their own. The share page gets a Save toggle and a `?save=1` round trip through Clerk sign-in; the Lists tab gets a second section.

**Tech Stack:** Next.js 16 App Router, React 18, Tailwind 3, Clerk (`@clerk/nextjs` 7), Supabase Postgres with row-level security (RLS), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-saved-lists-design.md` (read it first; this plan argues from it).

## Global Constraints

- Follow `CLAUDE.md`. In particular: user id is `auth.jwt() ->> 'sub'` (text), never `auth.uid()`; `lib/wishlist-api.ts` is the only client-side module that talks to Supabase; migrations are re-runnable.
- **No new function may read `public.purchases`, and no new response may carry claim data**, including counts.
- `get_shared_list`, `claim_item`, `unclaim_item`, and all `purchases` grants and policies are untouched.
- New functions: `security definer`, `set search_path = ''`, `revoke all ... from public`, `grant execute ... to authenticated` only (not `anon`). Each raises `not_signed_in` when `auth.jwt() ->> 'sub'` is null.
- `saved_lists` gets RLS on and **no policies and no grants** to `anon`/`authenticated`.
- Owners never see who saved a list or how many did.
- Copy is fixed: section heading **"Shopping for"**; toasts **"Saved to your lists"** and **"Removed from your lists"**; saved card title **"{owner first name}'s {title}"**. Copy has no em dashes.
- Mobile-first: screens wrap in `MobileScreen`. Never use `window.confirm` or `alert`.
- **The Supabase project is shared by dev, e2e and production** (ref `kxicwfigzrtlmkkvkilu`). Before applying the migration with the Supabase MCP `apply_migration`, show the SQL to the user and get a yes in the current session. Check live migration state first (`list_migrations`), per `CLAUDE.md`. After applying, regenerate `lib/supabase/database.types.ts` (`generate_typescript_types`) and run the security and performance advisors.
- Work on a branch made from `main`: `git switch -c feat/saved-lists main`. The current branch (`spike/embeddings-ff`) is a spike. The untracked docs (`docs/backlog.md`, both specs, `docs/superpowers/plans/`) come along; commit them in Task 1.
- "Verify" in every task means all four pass: `npx tsc --noEmit`, `npm run lint`, `npm run build`, and the named Playwright specs (`npx playwright test <spec>`).
- E2E tests run in parallel and share one gifter user. Assert on the test's own list (by share id or title), never on section counts or "nothing saved".

## Review Focus

1. **A brand-new user taps Save and picks "Sign up" instead of "Sign in."** They should land back on the list with it saved, exactly like sign-in. Test: Task 3, `sign up from Save lands back with the list saved`.
2. **The person who signs in after tapping Save is the list's owner.** No error toast, `save=1` is removed, and no Save button appears. Test: Task 3, `owner who signs in from Save is not shown an error`.
3. **`?save=1` on a list that's already saved (reload, back button, double tap).** It stays saved with no error. Test: Task 1, `saving twice keeps one entry` (database) and Task 3, `reloading with save=1 on a saved list stays saved`.
4. **`?save=1` on a deleted list's link.** The existing "This link isn't working" page shows and nothing throws. Test: Task 3, `save=1 on a deleted list shows the broken-link page`.
5. **The save request fails.** The button stays unsaved and an error toast shows. Test: Task 2, `a failed save shows an error and leaves the list unsaved`.

---

### Task 1: Database, gifter test user, and database-level tests

**Files:**
- Create: `supabase/migrations/20261130000000_saved_lists.sql`
- Modify: `lib/supabase/database.types.ts` (regenerated)
- Modify: `e2e/support/users.ts`, `e2e/global-setup.ts`, `e2e/auth.setup.ts`, `e2e/support/fixtures.ts`
- Create: `e2e/saved-lists.spec.ts`
- Modify: `e2e/README.md` (spec table row), `CLAUDE.md` (surprise-mode section)

**Interfaces:**
- Produces (SQL, callable by `authenticated` only):
  - `save_list(p_share_id text) returns boolean`. Raises `list_not_found` or `own_list`. `on conflict do nothing`, returns true.
  - `unsave_list(p_share_id text) returns boolean`. Returns whether a row was deleted (false for an unknown share id; it doesn't raise).
  - `get_saved_lists() returns jsonb`. A JSON array ordered by `saved_at desc`, each element having exactly the keys `share_id, title, owner_name, occasion, event_date, cover, item_count, saved_at`. Returns `'[]'` when empty, never null.
  - `is_list_saved(p_share_id text) returns boolean`.
- Produces (e2e): `GIFTER` (email `e2e-gifter+clerk_test@example.com`, username `e2e_gifter`, first name `Gale`, last name `Giver`), `GIFTER_STATE = 'e2e/.auth/gifter.json'`, `gifterId()` reading `E2E_GIFTER_ID`. Fixtures `gifterPage: Page` (test scope, gifter storage state) and `gifterDb: Db` (worker scope), built the same way as `ownerPage` and `ownerDb`.

- [ ] **Step 1: Branch and commit the docs**

```bash
git switch -c feat/saved-lists main
git add docs/backlog.md docs/superpowers/specs/2026-11-30-saved-lists-design.md docs/superpowers/plans/2026-11-30-saved-lists.md
git commit -m "docs: saved lists design and plan"
```

- [ ] **Step 2: Add the gifter test user**

`GIFTER` and `GIFTER_STATE` in `users.ts`; `ensureUser(GIFTER)` in `global-setup.ts` setting `process.env.E2E_GIFTER_ID`; a second setup test in `auth.setup.ts` (`sign in as the e2e gifter`) that saves `GIFTER_STATE` after `clerk.signIn`. On `/lists` the gifter's heading is `Hi, Gale`. Add the `gifterPage` and `gifterDb` fixtures.

- [ ] **Step 3: Write the failing database tests in `e2e/saved-lists.spec.ts`**

All in `test.describe('saved lists: database', ...)`. Each uses `lists.create(...)` for its own list.

- `anon cannot call the saved-list functions`: `anonDb().rpc(...)` errors for each of `save_list`, `unsave_list`, `get_saved_lists`, `is_list_saved`.
- `a gifter saves, lists and unsaves a list`: create a list with 2 items. `gifterDb.rpc('save_list', { p_share_id })` returns `true`. `is_list_saved` returns `true`. In `get_saved_lists`, the entry for this `share_id` has `Object.keys(...).sort()` equal to `['cover','event_date','item_count','occasion','owner_name','saved_at','share_id','title']`, with `owner_name: OWNER.fullName`, `item_count: 2`, and `title: list.title`. `unsave_list` returns `true`, after which the entry is absent and `is_list_saved` is `false`.
- `newest save comes first`: save list A, then list B. In `get_saved_lists`, B's index is lower than A's.
- `saving twice keeps one entry`: `save_list` twice, both succeed. Exactly one entry has this `share_id`.
- `saved lists never carry claim data`: save the list. `anonDb().rpc('claim_item', { p_item_id: list.items[0].id, p_gifter_name: 'Gus Gifter' })`. `JSON.stringify(get_saved_lists result)` contains none of `Gus Gifter`, `gifter_name`, `purchase` or `claim`.
- `owner cannot save their own list`: `ownerDb.rpc('save_list', ...)` errors with a message containing `own_list`.
- `unknown share id`: `save_list({ p_share_id: 'e2e-missing' })` errors with a message containing `list_not_found`.
- `saves are private to the saver`: the gifter saves the list. Then `ownerDb.rpc('get_saved_lists')` has no entry with that `share_id`, `ownerDb.from('saved_lists').select('*')` returns an error, and so does `gifterDb.from('saved_lists').select('*')` (there are no grants).
- `deleting a list removes it from saved lists`: the gifter saves the list, the owner deletes it via `ownerDb.from('wishlists').delete().eq('id', list.id)`, and the entry is gone from the gifter's `get_saved_lists`.

- [ ] **Step 4: Run to verify they fail**

Run: `npx playwright test saved-lists`
Expected: FAIL. The RPC errors say the function doesn't exist.

- [ ] **Step 5: Write the migration**

The table is described in the spec (Database). Add `create index if not exists saved_lists_wishlist_id_idx on public.saved_lists (wishlist_id)`. To keep it re-runnable, use `create table if not exists` and `create or replace function`, then the revoke/grant lines. Add one line to `get_saved_lists`'s comment saying it never joins `purchases`.

- [ ] **Step 6: Apply the migration (needs the user's yes)**

Run `list_migrations` and show the SQL to the user. After their yes, run `apply_migration`, then `generate_typescript_types` into `lib/supabase/database.types.ts`, then `get_advisors` for security and performance. Expected: no new warnings except the known "RLS enabled, no policy" one, now also for `saved_lists`, which is intended.

- [ ] **Step 7: Run to verify they pass**

Run: `npx playwright test saved-lists surprise-mode`
Expected: PASS.

- [ ] **Step 8: Docs, verify and commit**

- `CLAUDE.md`, surprise-mode section: add a bullet saying `saved_lists` has no grants and is reached only through `save_list`, `unsave_list`, `get_saved_lists` and `is_list_saved`, which never read `purchases` and are `authenticated` only.
- `e2e/README.md`: add a `saved-lists.spec.ts` row to the table. Also mention the gifter user under "Test user".

Then verify and commit the migration, types, e2e changes and docs.

---

### Task 2: Client API and the Save toggle on the share page

**Files:**
- Modify: `types/wishlist.ts`, `lib/wishlist-api.ts`, `app/w/[shareId]/SharedListView.tsx`, `app/privacy/page.tsx`
- Test: `e2e/saved-lists.spec.ts`

**Interfaces:**
- Consumes: the Task 1 RPCs and fixtures.
- Produces:
  - `interface SavedList { shareId: string; title: string; ownerName: string; occasion: string; eventDate?: string; cover: CoverKey; itemCount: number; savedAt: string }` in `types/wishlist.ts`.
  - On `useWishlistApi()`: `saveList(shareId: string): Promise<void>`, `unsaveList(shareId: string): Promise<void>`, `fetchSavedLists(): Promise<SavedList[]>`, `isListSaved(shareId: string): Promise<boolean>`. Errors are mapped through a `SAVE_ERRORS` table like `CLAIM_ERRORS`: `list_not_found` → `This list was deleted.`, `own_list` → `This is your own list.`, `not_signed_in` → `Sign in to save lists.`, and anything else → `Couldn't save this list. Try again.`
  - Share page button: `aria-label="Save list"`, with `aria-pressed` reflecting the saved state and visible text `Save` / `Saved`. It's rendered only once Clerk has loaded, and never when `list.ownerId === userId`.

- [ ] **Step 1: Write the failing UI tests** (`test.describe('saved lists: share page', ...)`)

- `a signed-in gifter saves and unsaves a list from its share page`: on `gifterPage` at `/w/${shareId}`, the `Save list` button has `aria-pressed="false"`. Click it: the `status` role shows `Saved to your lists` and `aria-pressed` is `"true"`. After a reload, it's still `"true"`. Click again: `Removed from your lists`, and it's `"false"`. `gifterDb` `is_list_saved` is `false`.
- `the owner sees no Save button on their own list`: on `ownerPage` at `/w/${shareId}`, the list heading is visible and the `Save list` button has count 0.
- `a failed save shows an error and leaves the list unsaved`: `gifterPage.route('**/rest/v1/rpc/save_list', (r) => r.fulfill({ status: 500, body: '{}' }))`. Click `Save list`: the status shows `Couldn't save this list. Try again.` and `aria-pressed` stays `"false"`.

- [ ] **Step 2: Run to verify they fail**

Run: `npx playwright test saved-lists -g "share page"`
Expected: FAIL. There's no `Save list` button.

- [ ] **Step 3: Implement**

Add the type and the four API functions (map rows snake_case → camelCase, and `event_date: null` → `undefined`). Add them to the `useMemo` return and its dependency array. In `SharedListView`, use `useAuth()` for `isLoaded`/`userId`, load `isListSaved` when signed in and not the owner, and toggle with the existing `showToast`. While a request is in flight, disable the button. Place it in the cover header; styling is the builder's call. In the signed-out branch, the button navigates to the sign-in URL from Task 3. Until Task 3 lands, have it call `router.push` to `/sign-in` so it isn't a dead control.

- [ ] **Step 4: Privacy page**

Add a line to `app/privacy/page.tsx` where it lists what's stored: lists you save are private to you, and a list's owner can't see who saved it.

- [ ] **Step 5: Verify and commit**

Run: `npx playwright test saved-lists surprise-mode` plus tsc, lint and build. Expected: PASS.

---

### Task 3: Signed-out Save round trip

**Files:**
- Modify: `app/w/[shareId]/SharedListView.tsx`
- Test: `e2e/saved-lists.spec.ts`

**Interfaces:**
- Consumes: `saveList`, `isListSaved` and the button from Task 2.
- Produces: signed-out Save goes to `` `/sign-in?redirect_url=${encodeURIComponent(`/w/${shareId}?save=1`)}` ``. When the page loads with `save=1`, Clerk has loaded and there's a `userId`, it calls `saveList` once (guarded by a ref so it doesn't run twice in Strict Mode), shows `Saved to your lists`, and calls `router.replace(`/w/${shareId}`)`. If the user is the owner, or the list is missing, it only removes the param.

- [ ] **Step 1: Write the failing tests** (`test.describe('saved lists: sign-in round trip', ...)`)

Signed-out pages come from `newVisitor()` and need `setupClerkTestingToken({ page })`. Sign in through the real form the way `sign-in.spec.ts` does (email, Continue, wait for `Resend`, type `424242`).

- `signing in from Save lands back with the list saved`: a visitor at `/w/${shareId}` clicks `Save list`, which goes to a URL matching `/sign-in/`. They sign in as `GIFTER.email`. The URL becomes exactly `/w/${shareId}` (no `save=1`), the status shows `Saved to your lists`, and `Save list` has `aria-pressed="true"`. `gifterDb` `is_list_saved` is `true`. Clean up with `unsave_list`.
- `sign up from Save lands back with the list saved`: the visitor clicks `Save list`, then the sign-up link on the sign-in page. The test fills the fields the form shows: email `e2e-new-<random hex>+clerk_test@example.com`, username `e2e_new_<random hex>` and first/last name if present, then code `424242`. The visitor lands on `/w/${shareId}` with `aria-pressed="true"`. In `finally`, delete the Clerk user with `clerkBackend().users.deleteUser(id)`. Their saved row goes when the list fixture deletes the list.
- `owner who signs in from Save is not shown an error`: a visitor clicks `Save list` on the owner's list and signs in as `OWNER.email`. The URL is `/w/${shareId}`, the `Save list` count is 0, and no `status` contains `own`.
- `reloading with save=1 on a saved list stays saved`: the gifter saves via `gifterDb`. `gifterPage.goto(`/w/${shareId}?save=1`)` leads to URL `/w/${shareId}`, `aria-pressed="true"`, and the status shows `Saved to your lists`.
- `save=1 on a deleted list shows the broken-link page`: on `gifterPage` at `/w/e2e-missing?save=1`, the heading `This link isn't working` is visible, and no status shows an error.

- [ ] **Step 2: Run to verify they fail**

Run: `npx playwright test saved-lists -g "round trip"`
Expected: FAIL (the visitor's Save doesn't come back saved).

- [ ] **Step 3: Implement the round trip** as described under Produces. Use `useSearchParams` and `useRouter` from `next/navigation` (check `node_modules/next/dist/docs/` for any Next 16 changes to these). If `useSearchParams` requires a Suspense boundary in `app/w/[shareId]/page.tsx` for the build, add one there.

- [ ] **Step 4: Verify and commit**

Run: `npx playwright test saved-lists sign-in surprise-mode` plus tsc, lint and build. Expected: PASS.

---

### Task 4: "Shopping for" on the Lists tab, then wrap up

**Files:**
- Create: `components/SavedListCard.tsx`
- Modify: `app/lists/page.tsx`, `docs/backlog.md`, `docs/superpowers/specs/2026-11-24-follows-feed-owner-preview-design.md`, `docs/superpowers/plans/2026-11-24-follows-feed-owner-preview.md`
- Test: `e2e/saved-lists.spec.ts`

**Interfaces:**
- Consumes: `fetchSavedLists(): Promise<SavedList[]>`.
- Produces: `SavedListCard({ list }: { list: SavedList })` is a `Link` to `/w/${list.shareId}` in `ListCard`'s visual style, showing the cover emoji, `{first name}'s {title}`, the item count, the date and days-until (same rules as `ListCard`).

- [ ] **Step 1: Write the failing tests** (`test.describe('saved lists: Lists tab', ...)`)

- `a saved list shows under Shopping for and opens its share page`: the gifter saves via `gifterDb`. On `gifterPage` at `/lists`, the `Shopping for` heading is visible. Click the link named `` `Erin's ${list.title}` `` (it contains the text `2 items`): the URL is `/w/${shareId}`.
- `unsaving on the share page removes it from the Lists tab`: save via the DB, unsave via the UI toggle, then at `/lists` the link count is 0.
- `a deleted list disappears from Shopping for`: save via the DB, then delete via `ownerDb`. Reload `/lists` and the link count is 0.
- `a gifter with no lists of their own gets a small Start your own list card`: save via the DB. At `/lists`, the `Start your own list` link (href `/create`) is visible, and `No lists yet` has count 0.
- `the owner's Lists tab is unchanged when they have saved nothing`: on `ownerPage` with one created list, the list's card is visible and the `Shopping for` heading has count 0.

- [ ] **Step 2: Run to verify they fail**

Run: `npx playwright test saved-lists -g "Lists tab"`
Expected: FAIL.

- [ ] **Step 3: Implement**

Fetch own and saved lists with `Promise.all`; loading lasts until both have loaded. The layout follows the spec's Lists tab section:
- Own lists only: the page looks like today, plus a `Your lists` heading only when saved lists also exist.
- Saved lists only: `Shopping for` first, then a compact `Start your own list` card.
- Both: `Your lists` (with the New list button) and then `Shopping for`.
- Neither: today's empty state, unchanged.

If the saved fetch fails, log it and show own lists anyway. Rewrite the intro line so it fits a user who only has saved lists (copy is the builder's call).

- [ ] **Step 4: Wrap-up docs**

- Remove the Saved lists section from `docs/backlog.md`.
- Set `Status: superseded by 2026-11-30-saved-lists-design.md` on the follows spec, and add a matching note at the top of its plan. Its owner-preview fix stays as a backlog item: add a short "Owner preview on signed-out share links" section to `docs/backlog.md`.

- [ ] **Step 5: Full verification and commit**

Run: `npx tsc --noEmit && npm run lint && npm run build && npm run test:e2e`
Expected: everything passes, including `surprise-mode`.
