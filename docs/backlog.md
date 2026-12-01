# Backlog

Features we plan to add. Each gets a spec in `docs/superpowers/specs/` before it's built.

## Saved lists (replaces following and the activity feed)

Signed-in gifters can save someone else's list from its share page (`/w/[shareId]`), and it appears in their app so they don't have to find the link again.

- Replaces the follows and feed spec (`specs/2026-11-24-follows-feed-owner-preview-design.md`). No profiles, person pages, search or feed.
- Keep the **owner preview** fix from that spec: an owner who opens their own share link while signed out must never see claims.
- Likely shape: a `saved_lists` table (user id, `share_id`, saved at), a Save button on the share page, a Saved section or tab.
- Open: what a saved list shows after its owner deletes it (probably "no longer available"); saving requires sign-in.
- Must not expose any claim data, same as every other path (see Surprise mode in `CLAUDE.md`).

## Avatars

A reusable `Avatar` component used wherever a person appears (profile, list headers, share pages, saved lists).

- Shows the Clerk account photo when the user has one. Otherwise shows a generated **Open Peeps** character (decided 2026-11-30).
- Generated with DiceBear, installed from npm (`@dicebear/core`, `@dicebear/collection`) and rendered in the app. Don't call DiceBear's hosted API: it would send user ids to a third party on every view.
- Seeded by the Clerk user id so each person's character stays the same everywhere.
- License: Open Peeps artwork is CC0 1.0 (no credit required); DiceBear code is MIT. Checked against `@dicebear/open-peeps` 9.4.2's LICENSE file.
- Open: a "shuffle" button on the profile page so people can pick a different character (stores a seed).
