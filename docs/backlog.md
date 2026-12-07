# Backlog

Features we plan to add. Each gets a spec in `docs/superpowers/specs/` before it's built.

## Avatars

A reusable `Avatar` component used wherever a person appears (profile, list headers, share pages, saved lists).

- Shows the Clerk account photo when the user has one. Otherwise shows a generated **Open Peeps** character (decided 2026-11-30).
- Generated with DiceBear, installed from npm (`@dicebear/core`, `@dicebear/collection`) and rendered in the app. Don't call DiceBear's hosted API: it would send user ids to a third party on every view.
- Seeded by the Clerk user id so each person's character stays the same everywhere.
- License: Open Peeps artwork is CC0 1.0 (no credit required); DiceBear code is MIT. Checked against `@dicebear/open-peeps` 9.4.2's LICENSE file.
- Open: a "shuffle" button on the profile page so people can pick a different character (stores a seed).

## Activity feed follow-ups (feed shipped as beta 2026-12-06)

- Deleting a Clerk account leaves its `profiles` row, so a "joined" entry can outlive the account for up to 30 days. Fix with a Clerk `user.deleted` webhook (needs `CLERK_WEBHOOK_SIGNING_SECRET` and a server-only service-role client), or call `delete_my_profile` from an in-app "delete account" flow.
- No way to opt out of the "joined" entry. Add a switch on the profile page if anyone asks.
- Feed entries are not clickable people; person pages and following are in the superseded spec `docs/superpowers/specs/2026-11-24-follows-feed-owner-preview-design.md`.
