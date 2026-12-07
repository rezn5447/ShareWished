import { randomBytes } from 'node:crypto'
import { test, expect } from './support/fixtures'
import { anonDb, deleteThrowawayUser, userDb, type Db } from './support/db'
import { clerkBackend, OWNER } from './support/users'

/**
 * Activity feed (beta). The feed is shared by every test and every real user,
 * so each check looks for this test's own list or account, never at counts.
 */

interface FeedRow {
  kind: 'joined' | 'list_created'
  at: string
  is_me: boolean
  actor_name: string | null
  actor_image: string | null
  share_id: string | null
  title: string | null
  cover: string | null
  occasion: string | null
  item_count: number | null
}

async function feed(db: Db): Promise<FeedRow[]> {
  const { data, error } = await db.rpc('get_feed', {})
  if (error) throw error
  return data as unknown as FeedRow[]
}

async function showInFeed(db: Db, listId: string, show: boolean) {
  const { error } = await db.from('wishlists').update({ show_in_feed: show }).eq('id', listId)
  if (error) throw error
}

test.describe('activity feed: database', () => {
  test('anon cannot call the feed functions', async () => {
    const anon = anonDb()
    const calls = [
      ['get_feed', {}],
      ['touch_profile', { p_display_name: 'Anon', p_image_url: null, p_joined_at: null }],
      ['delete_my_profile', {}],
    ] as const
    for (const [name, args] of calls) {
      const { error } = await (anon.rpc as unknown as (n: string, a: object) => ReturnType<Db['rpc']>)(name, args)
      // Permission denied, not "no such function".
      expect(error?.code, `${name} should refuse anon`).toBe('42501')
    }
  })

  test('only lists shown in the feed appear, with card fields and no claims', async ({ lists, ownerDb, gifterDb }) => {
    const shown = await lists.create('Feed shown', [{ title: 'Kite' }, { title: 'Yo-yo' }])
    const hidden = await lists.create('Feed hidden', [{ title: 'Kite' }])
    await showInFeed(ownerDb, shown.id, true)

    // A claim on the shown list must not leak through the feed to anyone.
    const claim = await anonDb().rpc('claim_item', { p_item_id: shown.items[0].id, p_gifter_name: 'Feed Spoiler' })
    expect(claim.error).toBeNull()

    for (const db of [ownerDb, gifterDb]) {
      const rows = await feed(db)
      const entry = rows.find((row) => row.share_id === shown.shareId)
      expect(entry).toBeDefined()
      expect(Object.keys(entry!).sort()).toEqual([
        'actor_image',
        'actor_name',
        'at',
        'cover',
        'is_me',
        'item_count',
        'kind',
        'occasion',
        'share_id',
        'title',
      ])
      expect(entry).toMatchObject({ kind: 'list_created', title: shown.title, actor_name: OWNER.fullName, item_count: 2 })
      expect(entry!.is_me).toBe(db === ownerDb)
      expect(rows.some((row) => row.share_id === hidden.shareId)).toBe(false)
      expect(JSON.stringify(rows)).not.toContain('Feed Spoiler')
    }

    // Taking it out of the feed removes it at once.
    await showInFeed(ownerDb, shown.id, false)
    expect((await feed(gifterDb)).some((row) => row.share_id === shown.shareId)).toBe(false)
  })

  test('a deleted list leaves the feed', async ({ lists, ownerDb, gifterDb }) => {
    const list = await lists.create('Feed deleted', [{ title: 'Kite' }])
    await showInFeed(ownerDb, list.id, true)
    expect((await feed(gifterDb)).some((row) => row.share_id === list.shareId)).toBe(true)
    await ownerDb.from('wishlists').delete().eq('id', list.id)
    expect((await feed(gifterDb)).some((row) => row.share_id === list.shareId)).toBe(false)
  })

  test('a new account is announced once; an old one is not', async ({ gifterDb }) => {
    const tag = randomBytes(5).toString('hex')
    const created = await clerkBackend().users.createUser({
      emailAddress: [`e2e-join-${tag}+clerk_test@example.com`],
      username: `e2e_join_${tag}`,
      firstName: 'Jo',
      lastName: `Joiner ${tag}`,
      skipPasswordRequirement: true,
    })
    const name = `Jo Joiner ${tag}`
    const { db, close } = await userDb(created.id)
    try {
      const touch = await db.rpc('touch_profile', {
        p_display_name: name,
        // Only Clerk-hosted photos are kept.
        p_image_url: 'https://tracker.example.com/pixel.png',
        p_joined_at: new Date(created.createdAt).toISOString(),
      })
      expect(touch.error).toBeNull()
      // A second call (every page load makes one) doesn't add a second entry.
      await db.rpc('touch_profile', { p_display_name: name, p_image_url: null as unknown as string, p_joined_at: new Date(created.createdAt).toISOString() })

      const joined = (await feed(gifterDb)).filter((row) => row.kind === 'joined' && row.actor_name === name)
      expect(joined).toHaveLength(1)
      expect(joined[0]).toMatchObject({ is_me: false, actor_image: null, share_id: null })
      expect((await feed(db)).find((row) => row.kind === 'joined' && row.actor_name === name)?.is_me).toBe(true)
    } finally {
      await close()
      await deleteThrowawayUser(created.id)
    }
    expect((await feed(gifterDb)).some((row) => row.actor_name === name)).toBe(false)
  })

  test('an account older than a day is not announced', async () => {
    const tag = randomBytes(5).toString('hex')
    const created = await clerkBackend().users.createUser({
      emailAddress: [`e2e-old-${tag}+clerk_test@example.com`],
      username: `e2e_old_${tag}`,
      firstName: 'Olden',
      lastName: tag,
      skipPasswordRequirement: true,
    })
    const name = `Olden ${tag}`
    const { db, close } = await userDb(created.id)
    try {
      // As if they signed up before the feed existed and just opened the app.
      await db.rpc('touch_profile', {
        p_display_name: name,
        p_image_url: null as unknown as string,
        p_joined_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      })
      expect((await feed(db)).some((row) => row.actor_name === name)).toBe(false)
    } finally {
      await close()
      await deleteThrowawayUser(created.id)
    }
  })
})

test.describe('activity feed: app', () => {
  test('a new list shows in the feed and opens its share page', async ({ ownerPage, lists }) => {
    const title = `E2E feed ${randomBytes(3).toString('hex')}`
    await ownerPage.goto('/create')
    await ownerPage.getByLabel('List name').fill(title)
    // On by default for new lists, and says who can see it.
    await expect(ownerPage.getByRole('switch', { name: /Show in the activity feed/ })).toBeChecked()
    await expect(ownerPage.getByText('Anyone signed in to Gimme can see this list')).toBeVisible()
    await ownerPage.getByRole('button', { name: 'Create list' }).click()
    await expect(ownerPage).toHaveURL(/\/list\/[0-9a-f-]+$/)
    lists.track(ownerPage.url().split('/').pop()!)

    // The list page has no bottom nav; go through a tab that does.
    await ownerPage.goto('/lists')
    await ownerPage.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /Feed/ }).click()
    await expect(ownerPage).toHaveURL(/\/feed$/)
    await expect(ownerPage.getByRole('heading', { name: /Activity/ })).toContainText('Beta')
    const entry = ownerPage.getByRole('article').filter({ hasText: title })
    await expect(entry).toContainText('You started a list')
    await entry.getByRole('link', { name: new RegExp(title) }).click()
    await expect(ownerPage).toHaveURL(/\/w\//)
    await expect(ownerPage.getByRole('heading', { name: new RegExp(title) })).toBeVisible()
  })

  test('turning the switch off in Edit list takes it out of the feed', async ({ ownerPage, gifterPage, lists, ownerDb }) => {
    const list = await lists.create('Feed toggle', [{ title: 'Kite' }])
    await showInFeed(ownerDb, list.id, true)

    await gifterPage.goto('/feed')
    const entry = gifterPage.getByRole('article').filter({ hasText: list.title })
    await expect(entry).toContainText(`${OWNER.fullName} started a list`)

    await ownerPage.goto(`/list/${list.id}`)
    await ownerPage.getByRole('button', { name: /Edit list/ }).click()
    const toggle = ownerPage.getByRole('switch', { name: /Show in the activity feed/ })
    await expect(toggle).toBeChecked()
    // The input is visually hidden behind the drawn switch, so click its label.
    await ownerPage.getByText('Show in the activity feed').click()
    await expect(toggle).not.toBeChecked()
    await ownerPage.getByRole('button', { name: 'Save changes' }).click()
    await expect(ownerPage.getByRole('dialog')).toHaveCount(0)

    await gifterPage.reload()
    await expect(gifterPage.getByLabel('Loading activity')).toHaveCount(0)
    await expect(gifterPage.getByRole('article').filter({ hasText: list.title })).toHaveCount(0)
  })

  test('the feed needs sign-in', async ({ newVisitor }) => {
    const visitor = await newVisitor()
    await visitor.goto('/feed')
    await expect(visitor).toHaveURL(/\/sign-in/)
  })
})
