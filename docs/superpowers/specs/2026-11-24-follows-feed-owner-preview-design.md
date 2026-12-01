# Following, activity feed, and owner preview of share links

Date: 2026-11-24
Status: superseded by `2026-11-30-saved-lists-design.md`. Not built. The owner-preview fix is tracked in `docs/backlog.md`.

## Why

Gimme's goal is getting gifters in front of the lists they plan to buy from. Today the only way in is a share link someone sent you. Two additions make lists easier to reach:

- **Following:** gifters follow the people they buy for and can open their lists at any time.
- **Activity feed** (like Venmo's): a timeline of what the people you follow have done in the past 2 weeks, so new lists come to you instead of waiting for a link.

A third, smaller fix protects surprise mode:

- **Owner preview:** opening your own share link must never show you what's been claimed. Today that works only when you're signed in. Signed out (for example, tapping your link in iMessage, which opens a browser without your session), the owner sees every claim and who made it.

## Goals, non-goals, anti-goals

Goals:

- Any signed-in user can find another user by name and follow them (one-way, no approval).
- From a person's page you can see and open their lists, except any they've hidden from followers.
- A feed of activity by people you follow over the past 14 days, newest first, with three kinds of entry: was active, created a list, followed someone.
- Opening your own share link shows an owner preview, never claim data.

Non-goals:

- Approving followers, private accounts, blocking. The data model must allow "approve followers" to be added later without a rewrite, but it isn't built now.
- Likes, comments, or notifications on feed entries.
- Email or contact-book import to find friends.
- Feed entries for item adds or edits.

Anti-goals (a failure even if everything else works):

- **Any path that tells an owner which of their items are claimed, or by whom.** That includes the feed, person pages, list summaries, counts, and "X claimed something" entries. No claim data may appear in any new function or response.
- A list marked "Hide from followers" showing up on a person page or in the feed.
- Anyone being able to set another user's display name or photo.
- Strangers browsing lists while signed out. Person pages, search and the feed are signed-in only. Share links keep working signed out as today.

## Constraints

- Follow every rule in `CLAUDE.md`: Clerk is the only identity provider and user ids are `auth.jwt() ->> 'sub'` (text, not uuid); `lib/wishlist-api.ts` stays the only client-side module that talks to Supabase; route protection lives in `proxy.ts`; migrations are re-runnable; regenerate `lib/supabase/database.types.ts` and run the security and performance advisors after schema changes.
- `purchases` keeps no policies and no grants. Nothing in this work touches it, except that new functions must not read it at all.
- `npx playwright test surprise-mode` must keep passing, and gets new cases below.
- Mobile-first: screens use `MobileScreen`, actions use bottom `Sheet`s.

## Approaches considered

For the feed, the main decision:

- **A. Assemble the feed on read (chosen).** One `security definer` function, `get_feed`, builds the timeline from data that already exists or is added here: `profiles.last_active_at`, `wishlists.created_at`, and `follows.created_at`. It always reflects current privacy: hiding a list, unfollowing someone, or deleting a list removes the entry immediately. There's no event history to backfill, clean up, or re-check against privacy changes.
- **B. Store each activity as an event row.** An `activity_events` table written by triggers. It's a better fit if likes or comments come later, but every read must re-check old events against current privacy (hidden lists, unfollows, deletions), and that re-checking is where leaks happen. Rejected for now. If interactions on entries are added later, B can be introduced then.

The user picked A.

Other calls made in conversation (proposed by Claude, accepted by the user):

- One-way follows, like Venmo's public side, with two safety valves: **remove a follower**, and a per-list **"Hide from followers"** switch.
- Find people by **name search**, plus a **"Follow [name]" button on shared list pages** (the expected main way people follow).
- The feed gets its own tab in the bottom nav.
- Display name and photo come from the **Clerk session token**, not from the browser, so nobody can impersonate another user.
- "Added a friend" becomes "**[A] followed [B]**".
- Existing lists start visible to followers.

## Design

### 1. Data model (one new migration)

`profiles`
- `user_id text primary key` (Clerk id)
- `display_name text not null`
- `image_url text` (null when Clerk has no real photo, matching how the profile page uses `hasImage`)
- `last_active_at timestamptz not null default now()`
- `created_at timestamptz not null default now()`
- Index for name search (trigram or `lower(display_name)` prefix; builder's choice).
- RLS on, **no direct grants** to `anon` or `authenticated`. All reads and writes go through the functions below, the same pattern as `purchases`. This keeps `last_active_at` from being readable by every signed-in user.

`follows`
- `follower_id text not null`, `followee_id text not null`, `created_at timestamptz not null default now()`
- Primary key `(follower_id, followee_id)`, check `follower_id <> followee_id`, both reference `profiles(user_id)` on delete cascade.
- Index on `followee_id`.
- RLS on. Grant select, insert, delete to `authenticated`. Policies: select where you are the follower or the followee; insert only with `follower_id` = you, and only if the followee has a profile; delete where you are the follower (unfollow) or the followee (remove a follower).
- To support "approve followers" later, a `status` column can be added with a default of `accepted`. Don't add it now.

`wishlists`
- Add `hidden_from_followers boolean not null default false`. Owners already have update rights through the existing policy.

### 2. Profile sync and "last active"

- Clerk dashboard: customize the session token to include the user's full name and real image URL (claim names are the builder's choice, for example `name` and `image_url`; only include an image when the user has one).
- `touch_profile()` (security definer, `authenticated` only): upserts the caller's row from `auth.jwt()` claims: display name, image, and `last_active_at = now()`. It only writes `last_active_at` when the stored value is older than 5 minutes, so frequent calls are cheap.
- **Name fallback (Claude's call):** email sign-ups often have no Clerk name (see `app/create/page.tsx`). When the token has no name, use the caller's own most recent `wishlists.owner_name`. It's typed by the user, but only about themselves, so nobody can set another user's name. If there's neither, keep the existing name, or use "Gimme user" on first insert. Profiles named "Gimme user" are left out of search results.
- **Backfill (Claude's call):** owners who don't open the app after launch would have no profile, so they couldn't be followed from their shared link. A one-time script, `scripts/backfill-profiles.mjs`, creates a profile for every distinct `wishlists.owner_id`. It takes the name and photo from Clerk's backend API, falls back to the latest `owner_name`, and sets `last_active_at` to Clerk's `last_active_at` or `last_sign_in_at`. It's re-runnable (upsert) and run once per environment. After that, every list owner has a profile, because creating a list means opening the app.
- Called from the client once per page load while signed in (a small hook mounted in `app/providers.tsx`, going through `lib/wishlist-api.ts`). Failures are swallowed and must never block the page.
- "Was active" means the user opened the app while signed in, not a fresh Clerk sign-in. Clerk sessions last weeks, so actual sign-in times would miss most activity.

### 2b. Account deletion cleanup (user's decision)

When a Clerk account is deleted, its profile and follows are removed automatically.

- New route `app/api/webhooks/clerk/route.ts`, verified with Clerk's webhook signature helper (`verifyWebhook` from `@clerk/nextjs/webhooks`; check the installed version's docs). Unverified requests get a 400 and touch nothing. The route must stay public in `proxy.ts`, since Clerk calls it without a session.
- On `user.deleted`: delete the `profiles` row. The `follows` rows go with it through `on delete cascade`.
- On `user.updated` (Claude's call): refresh `display_name` and `image_url`, so names stay current for people who rarely open the app. It must not touch `last_active_at`.
- The route uses a server-side Supabase client with the service role key (`SUPABASE_SERVICE_ROLE_KEY`, server-only, never `NEXT_PUBLIC_`). It goes in its own module (for example `lib/supabase/admin.ts`), imported only by this route and the backfill script. This is a third server-side exception to "`lib/wishlist-api.ts` is the only module that talks to Supabase". Update `CLAUDE.md` to list it, with the rule that it may only write `profiles`.
- The deleted user's lists are left as they are today (Claude's call). Their share links keep working for gifters already shopping. They drop out of search, person pages and the feed, because those all join on `profiles`.
- The privacy page says that deleting your account removes your profile and follows.

### 3. Functions (all `security definer`, `set search_path = ''`, granted to `authenticated` only)

- `search_profiles(p_query text)`: returns up to 20 of `{user_id, display_name, image_url, is_following}`, excluding the caller. Minimum query length 2.
- `get_profile(p_user_id text)`: returns `{user_id, display_name, image_url, is_following, follower_count, following_count, lists}`. `lists` contains only lists where `hidden_from_followers = false`, each as `{title, occasion, event_date, cover, share_id, item_count, created_at}`. **No purchase or claim data, not even counts.** Returns null when there's no profile. It returns visible lists to any signed-in caller, not only followers. Following is for the feed, not access control. If this changes later, it changes here.
- `get_feed(p_before timestamptz default now())`: entries from people the caller follows, from the last 14 days and older than `p_before`, newest first, page size 50. Entry kinds:
  - `active`: one per followed person, at their `last_active_at`.
  - `list_created`: lists created by a followed person, only when not hidden from followers, with `share_id`, title and cover.
  - `followed`: a followed person followed someone, with that person's id and name.
  - Each entry includes the actor's `user_id`, `display_name`, `image_url`, and `at`.
- Follow, unfollow and remove follower are plain inserts and deletes on `follows` through RLS (wrapped in `lib/wishlist-api.ts`).

The earlier conversation mentioned "at most once per person per day" for active entries. Because the feed is assembled from a single `last_active_at`, each person shows up with one active entry at most, their latest. That's quieter, and it's Claude's call.

### 4. Screens and routes

All new routes are signed-in only (add them to `proxy.ts`).

- **Feed** (`/feed`): new bottom nav tab, nav order Lists / Feed / New list / You. Entries look like "[photo] **Maya** created *Birthday 2027* · 2h". Tapping the person opens their page, and tapping a list entry opens `/w/[shareId]`. "Load more" fetches the next page with `p_before`. When you follow nobody, an empty state points to Find people.
- **Find people** (`/people`): search box with results and Follow/Following buttons. Linked from the feed header and the empty state.
- **Person page** (`/people/[userId]`): photo or initials, name, follower and following counts, Follow/Unfollow button, and their visible lists as `ListCard`-style cards that open `/w/[shareId]`.
- **Your followers** (from the You page): the list of people following you, each with a "Remove" action, and the list of people you follow, each with "Unfollow". Remove asks for confirmation in a `Sheet`, not a browser dialog.
- **Follow button on shared lists** (`/w/[shareId]`): "Follow [first name]" near the header. If you're signed out, tapping it goes to sign-in and comes back to the same link. Hidden for the owner. It needs the owner's id, so `get_shared_list` adds `owner_id` (already in `to_jsonb(v_list)`) and the client maps it. Check that the payload sent to signed-out visitors doesn't gain anything sensitive.
- **List settings**: add a "Hide from followers" switch to `EditListSheet` and to the create form, with a one-line explanation: "Only people with the link can see it."

### 5. Owner preview of your own share link

Signed in as the owner (`is_owner` is already returned by `get_shared_list`, but the UI ignores it today):
- Replace the gifter chrome with an owner preview: a bar reading "This is your list. Claimed gifts are hidden from you." with a link to `/list/[id]`.
- No Claim buttons, no "Still available / All" filter, no claimed counts, no "hidden from [name]" banner, no Follow button.
- Items render in owner mode (read-only cards).

Signed out, on a device that has managed the list:
- When a signed-in owner loads `/lists`, `/list/[id]` or their own `/w/[shareId]`, store that list's `share_id` in localStorage (key with the existing `wishlisted:` prefix, for example `wishlisted:owned-lists`).
- On `/w/[shareId]`, if signed out and that `share_id` is in the stored set, show a cover **before any items render**: "Looks like this is your list. Claimed gifts are hidden to keep the surprise." Actions: "Sign in to see your list" (primary) and "I'm not [first name]" (continues to the normal gifter view, for shared family devices).
- The data still reaches the browser behind the cover. That's acceptable: the goal is preventing accidental spoilers, not stopping an owner who goes looking.
- Known gap: a device that has never been used to manage the list can't be detected. The Share sheet gets one line: "Tip: open it while signed in to preview without spoilers."

### 6. Privacy page

Update `/privacy` to say: signed-in users can find you by name, see your lists that aren't hidden from followers, and people who follow you see when you were last active, lists you create, and who you follow.

## Testing

End-to-end (Playwright), in addition to the existing suite:

- Follow from a shared link: a second user opens the owner's link, follows, and sees the owner's list on the person page and a `list_created` entry in the feed.
- A list marked "Hide from followers" appears in neither the person page nor the feed, and its share link still works.
- Unfollow removes entries from the feed. Remove follower removes the relationship from both sides.
- Search finds a user by name and doesn't return yourself.
- Owner preview signed in: no claim buttons, no counts, while a claim exists on the list.
- Signed-out cover: after the owner has visited the list on this device and signed out, the cover shows before items, and "I'm not ..." reveals the gifter view.
- Surprise mode: `surprise-mode.spec.ts` currently expects the owner to see "Still available (2)" and "I bought this" on their own link. Update those checks to the owner-preview behaviour (Claude's call: the invariant is what must keep passing, not the old UI). Also extend it to assert that `get_profile` and `get_feed` responses contain no claim data for a list with a claim, and that the owner path of `get_shared_list` still returns `purchase: null`.
- Deletion webhook: an unsigned or badly signed request returns 400 and changes nothing. A validly signed `user.deleted` for the e2e friend removes their profile and follows. Sign the test payload with the test secret, in the same style as the existing e2e helpers.
- Impersonation: calling `touch_profile` can't set a name other than the token's.

This needs a second dedicated e2e Clerk user (for example `e2e-friend+clerk_test@example.com`), created by global setup the same way as `OWNER`, with its follows and profile rows cleaned up in teardown.

## Order of work

1. Owner preview (section 5). It's independent and protects current users.
2. Profiles, follows, hide-from-followers, search, person page, follow button.
3. Feed.

Each step can ship on its own.

## Left to the builder

- Name-search index type, claim names in the Clerk token, exact copy beyond what's quoted here, the visual design of feed entries (within the existing look), and the shape of the localStorage set.
- How to structure the new functions inside one migration or several, as long as each is re-runnable.

## Outside the repo (for the checklist at hand-off)

- Clerk dashboard (dev and prod instances): add the name and image claims to the session token.
- Supabase: apply the migration(s), regenerate types, run advisors.
- Run `scripts/backfill-profiles.mjs` once per environment after the migration.
- Clerk dashboard (dev and prod): add a webhook endpoint pointing to `/api/webhooks/clerk` for `user.deleted` and `user.updated`. Put its signing secret in `CLERK_WEBHOOK_SIGNING_SECRET`.
- Vercel and `.env.local`: add `CLERK_WEBHOOK_SIGNING_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` (server-only). For local testing, the webhook needs a tunnel, or you can replay a signed test event from the Clerk dashboard.
- Create the second e2e Clerk user (global setup can do it with the test secret key).
