# Saved lists

Date: 2026-11-30
Status: builder check done, awaiting approval

## Why

Gifters reach a list only through the share link someone sent them. When they come back to shop, they have to dig that link out of iMessage again. Saved lists let a signed-in gifter save a list from its share page and open it later from the Lists tab.

This replaces the follows and activity feed design (`2026-11-24-follows-feed-owner-preview-design.md`). The user chose a plain "save this list" over a social layer. That spec's owner-preview fix is still wanted, but is tracked separately in `docs/backlog.md` and is not part of this work.

## Goals, non-goals, anti-goals

Goals:

- A signed-in visitor on `/w/[shareId]` can save the list and unsave it.
- A signed-out visitor who taps Save goes through sign-in or sign-up and lands back on the same list with the save completed, without tapping again.
- Saved lists appear in a "Shopping for" section on the Lists tab and open the share page.

Non-goals:

- Following people, person pages, search, feeds, notifications.
- Saving without an account (localStorage). The user chose sign-in required.
- Moving gifter claim tokens onto the account. Claims stay browser-based as today.
- The owner-preview fix for signed-out owners (separate backlog item).

Anti-goals (failure even if everything else works):

- **Any claim data in the new functions or on the Lists tab.** No purchase rows, no claimed counts, nothing derived from `purchases`. The new functions must not read `purchases` at all.
- **The owner learning who saved their list, or how many people did.** Nothing in the owner's views, list data or API exposes saves.
- A user reading another user's saved lists.

## Constraints

- Everything in `CLAUDE.md`: user ids are `auth.jwt() ->> 'sub'` (text); `lib/wishlist-api.ts` is the only client module that talks to Supabase; route protection lives in `proxy.ts`; migrations are re-runnable; regenerate `lib/supabase/database.types.ts` and run the security and performance advisors after the migration.
- `purchases` keeps no policies and no grants.
- `npx playwright test surprise-mode` must keep passing.
- Mobile-first: `MobileScreen`, bottom `Sheet`s for actions.

## Approaches considered

1. **`saved_lists` table plus two `security definer` functions (chosen).** A row per (user, list), referencing `wishlists(id)` with `on delete cascade`, so deleting a list removes it from every saved section. Signed-in users can't select other people's wishlists under current RLS, so saving and listing go through functions that return only card fields. One query fills the section; claim data can't leak because the functions never touch `purchases`.
2. **Store only `share_id`; load each list with `get_shared_list`.** One request per saved list on every Lists visit, orphaned rows after deletes, and it pulls claim data to draw a card. Rejected.
3. **Store saved share ids in Clerk user metadata.** No migration, but the same per-list loading as 2, and it splits app data between Clerk and Supabase. Rejected.

The user picked 1.

## Decisions made with the user

- Saving requires sign-in (option A). Gifters without accounts are prompted to sign up when they tap Save.
- Saved lists go in a section on the Lists tab, not a new nav tab. Nav stays Lists / New list / You.

## Proposed by Claude, not objected to

- The Save button toggles: tap again to unsave.
- No Save button on your own list's share page.
- The owner never sees who saved or how many.
- When an owner deletes a list, it silently disappears from saved sections (cascade). No "no longer available" tombstone.

## Design

### Database (`supabase/migrations/20261130000000_saved_lists.sql`)

`saved_lists`

- `user_id text not null default (auth.jwt() ->> 'sub')`
- `wishlist_id uuid not null references public.wishlists (id) on delete cascade`
- `saved_at timestamptz not null default now()`
- Primary key `(user_id, wishlist_id)`.
- Index on `wishlist_id` (for the cascade; the primary key covers lookups by user).
- RLS on. No policies and no grants to `anon`/`authenticated`: all access goes through the functions below, the same pattern as `purchases`. (Builder may instead add an owner-only select policy if it simplifies things, but must not grant insert directly, because inserting requires resolving a `share_id` the caller can't select.)

Functions, all `security definer`, `set search_path = ''`, `revoke all ... from public`, `grant execute ... to authenticated` only (not `anon`). Each raises `not_signed_in` when `auth.jwt() ->> 'sub'` is null.

- `save_list(p_share_id text) returns boolean`: looks up the wishlist by `share_id`. Raises `list_not_found` if missing, `own_list` if the caller owns it. Inserts with `on conflict do nothing`. Returns true.
- `unsave_list(p_share_id text) returns boolean`: deletes the caller's row for that list. Returns whether a row was deleted.
- `get_saved_lists() returns jsonb`: the caller's saved lists, newest save first, as an array of `{share_id, title, owner_name, occasion, event_date, cover, item_count, saved_at}`. `item_count` is `count(*)` from `wishlist_items`. Never joins `purchases`.
- `is_list_saved(p_share_id text) returns boolean`: whether the caller has saved it, for the button's initial state. (Builder may fold this into the share page some other way, but must not add it to `get_shared_list`'s anonymous payload in a way that changes what owners receive.)

Do not change `get_shared_list`, `claim_item`, `unclaim_item`.

### Client API (`lib/wishlist-api.ts`)

Add `saveList(shareId)`, `unsaveList(shareId)`, `fetchSavedLists()`, `isListSaved(shareId)`. Map errors to friendly messages the way `CLAIM_ERRORS` does. Add a `SavedList` type in `types/wishlist.ts` with the card fields (not a full `Wishlist`, since it has no items).

### Share page (`app/w/[shareId]/SharedListView.tsx`)

- A Save button in the header area, for everyone except the owner (`list.ownerId === user.id`).
- Signed in: shows "Save" or "Saved" from `isListSaved`; tapping toggles, with a toast ("Saved to your lists" / "Removed from your lists").
- Signed out: tapping sends the visitor to `/sign-in?redirect_url=/w/<shareId>?save=1` (sign-up must carry the same redirect). On return, the page sees `save=1` and a signed-in user, calls `saveList`, shows the toast, and removes `save=1` from the URL with `router.replace`. If the returning user turns out to be the owner, drop the param and do nothing.
- The share page stays public. Nothing about viewing or claiming changes.

### Lists tab (`app/lists/page.tsx`)

- Fetch own lists and saved lists in parallel.
- Sections: "Your lists" (existing cards, "New list" button) and "Shopping for" (saved lists). Each section is shown only when it has entries, except:
  - No own lists and no saved lists: today's "No lists yet" empty state, unchanged.
  - Saved lists but no own lists: "Shopping for" first, then a compact "Start your own list" card in place of the big empty state.
- Saved card: new component (or a `ListCard` variant) showing cover emoji, "{owner first name}'s {title}", item count, date and days-until, linking to `/w/[shareId]`. Unsaving from the card isn't required; it's done on the share page.
- The intro copy ("Start a list and share it...") should still make sense for a user who only has saved lists. Builder's call on wording.

### Tests

- New `e2e/saved-lists.spec.ts`:
  - Signed-out visitor taps Save, signs in, lands back on the list with it saved; it shows on the Lists tab under "Shopping for" and opens the share page.
  - Unsave from the share page removes it from the Lists tab.
  - Owner sees no Save button on their own share page.
  - Owner deletes the list; it disappears from the saver's Lists tab.
  - Database checks: `get_saved_lists` output contains no purchase or claim fields after a claim exists; anon cannot call any of the new functions; one user can't see another's saved lists.
- This needs a second signed-in Clerk test user besides the e2e owner (for example `e2e-gifter+clerk_test@example.com`), created in `global-setup.ts` the same way, with its own saved auth state.
- Add `saved-lists.spec.ts` to the table in `e2e/README.md`.
- Run the full suite, including `surprise-mode`.

### Docs

- `CLAUDE.md`: list `saved_lists` and the four functions alongside the surprise-mode functions, with the rule that they never read `purchases`.
- Mark the follows/feed spec as superseded by this one.
- Remove the Saved lists entry from `docs/backlog.md` once shipped.

## Rollout

- Apply the migration to the Supabase project (check live migration state first, per `CLAUDE.md`), regenerate types, run advisors.
- No env vars, no Clerk dashboard changes, no backfill.

## Calls made after the builder check (Claude's)

- Lists whose event date has passed stay in "Shopping for". No filtering or archiving for now; easy to add later.
- `app/privacy/page.tsx` gets a line: saved lists are private to the person who saved them, and owners can't see who saved their lists.
- E2E tests run in parallel and share one gifter user, so every saved-list assertion is scoped to that test's own list title, never to section counts.
- No cleanup of `saved_lists` on Clerk account deletion: there's no in-app account deletion or Clerk webhook today. Revisit if either is added.

## Left to the builder

- Exact button placement and styling in the share page header.
- Saved card component shape.
- Copy for toasts, section headings beyond "Shopping for", and the intro line.
- Whether `is_list_saved` is its own function or the page derives saved state from `get_saved_lists`.
