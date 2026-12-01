# Backlog

Features we plan to add. Each gets a spec in `docs/superpowers/specs/` before it's built.

## Owner preview on signed-out share links

An owner who opens their own share link while signed out (for example from iMessage, which opens a browser without their session) sees every claim and who made it. The privacy page already admits this. Fix: detect the owner without a session, or at least stop claim data reaching them. Carried over from the follows and feed spec, which was dropped in favour of saved lists.

## Owner can glimpse claims while sign-in is loading (surprise mode)

Found in the saved-lists review, pre-existing. On a hard load of `/w/<id>`, the first `get_shared_list` call can run before the Clerk session reaches the Supabase client, so it runs as `anon`, `is_owner` is false, and claim data comes back. A signed-in owner can briefly see "Covered by ..." until the signed-in refetch replaces it, or keep seeing it if the anon response arrives last. Fix idea: don't fetch until Clerk has loaded and the session is ready. Needs a failing e2e reproduction first (`surprise-mode.spec` can't catch a flash because its assertions retry).

## Avatars

A reusable `Avatar` component used wherever a person appears (profile, list headers, share pages, saved lists).

- Shows the Clerk account photo when the user has one. Otherwise shows a generated **Open Peeps** character (decided 2026-11-30).
- Generated with DiceBear, installed from npm (`@dicebear/core`, `@dicebear/collection`) and rendered in the app. Don't call DiceBear's hosted API: it would send user ids to a third party on every view.
- Seeded by the Clerk user id so each person's character stays the same everywhere.
- License: Open Peeps artwork is CC0 1.0 (no credit required); DiceBear code is MIT. Checked against `@dicebear/open-peeps` 9.4.2's LICENSE file.
- Open: a "shuffle" button on the profile page so people can pick a different character (stores a seed).
