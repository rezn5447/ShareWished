import type { Metadata } from 'next'
import { MobileScreen } from '@/components/MobileScreen'
import { TopBar } from '@/components/TopBar'

export const metadata: Metadata = {
  title: 'Privacy · Gimme',
  description: 'How surprise mode works, and who can open your lists.',
}

// Public on purpose: friends who got a share link may want to read it too.
// Keep every claim here true to how the app works (see CLAUDE.md, "Surprise mode").
const sections = [
  {
    heading: 'Surprise mode is always on',
    body: [
      "When a friend marks a gift as bought, we save it with the name they type. Other friends see it, so nobody doubles up.",
      "You never do. Your list, and your own share link while you're signed in, always look unclaimed. This is enforced in our database, not just hidden on screen.",
      "Signed out, we can't tell you apart from a friend, so a share link hides what's been bought until the visitor taps \"Show what's taken\". If you open your own link signed out, don't tap it. On a browser where you've used Gimme signed in, we recognise your lists and tell you so.",
    ],
  },
  {
    heading: 'Who can open your lists',
    body: [
      'Anyone with the share link. Friends don\'t need an account to view it or mark a gift as bought.',
      "Links end in a random code, so nobody guesses one. Share the link only with people you'd show the list to.",
      "If you turn on \"Show in the activity feed\" for a list, anyone signed in to Gimme can see it in the feed and open it. It's on by default for new lists, and you can turn it off any time in Edit list. Lists made before the feed existed stay link-only unless you turn it on.",
      'Visitors see your name, the list, its date and note, and every item with its link, price and note.',
    ],
  },
  {
    heading: 'What we keep',
    body: [
      'Your account (name and email) is handled by Clerk, our sign-in provider. Your lists and items are stored with Supabase.',
      "We don't sell your information, show ads, or share it with anyone beyond those services and the friends you send a link to.",
      'A friend\'s browser remembers the name they used and a private undo code for each gift they claimed. That stays on their device.',
      "Your browser also remembers which lists are yours, and which lists you asked to see claims on. That stays on your device too.",
      "When you sign up, people signed in to Gimme see your name and photo in the activity feed's \"joined\" entries for 30 days. The feed never shows what's been bought.",
      "If you save someone's list, only you can see that you saved it. The list's owner isn't told, and can't see who saved it or how many people did.",
      'When you paste a shop link, our server opens that page to read the product name, price and picture. Only the link is sent.',
      "We keep a record of each link you look up: the link, the shop, what we could read from it, and what you saved. Other people using Gimme can't see yours. We use it to measure how well item details fill in, so we can improve it.",
    ],
  },
  {
    heading: 'Signing in with Google',
    body: [
      'If you continue with Google, Google shares your name, email address and profile picture with us. We use them only to create your account, sign you in and show your name on lists you share.',
      "We don't ask for access to your contacts, Gmail, Drive or anything else in your Google account, and we don't use Google data for ads.",
    ],
  },
  {
    heading: 'Deleting',
    body: [
      'Removing an item, or deleting a list, removes it right away, along with any claims on it. A deleted list\'s link stops working, and it disappears from the saved lists of anyone who kept it.',
      "Removing an item also removes the record of the link lookup it came from. To have the records of links you looked up but never saved deleted, ask us.",
    ],
  },
]

export default function Privacy() {
  return (
    <MobileScreen padBottom={false}>
      {/* Back goes wherever the reader came from: Profile, the home page, or Google's sign-in screen. */}
      <TopBar title="Privacy" backTo="" />
      <main className="space-y-3 px-5 pb-10 pt-4">
        {sections.map(({ heading, body }) => (
          <section key={heading} className="rounded-xl2 border border-line bg-paper p-4">
            <h2 className="font-display text-base font-semibold text-ink">{heading}</h2>
            {body.map((paragraph) => (
              <p key={paragraph} className="mt-1.5 text-[13px] leading-relaxed text-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </main>
    </MobileScreen>
  )
}
