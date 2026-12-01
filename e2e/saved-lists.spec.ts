import { randomBytes } from 'node:crypto'
import { setupClerkTestingToken } from '@clerk/testing/playwright'
import { test, expect } from './support/fixtures'
import { anonDb, type Db } from './support/db'
import { clerkBackend, GIFTER, OWNER } from './support/users'
import { signInWithCode, submitSignUpWithCode } from './support/clerk-form'

/**
 * Saved lists: a signed-in gifter keeps someone's list so they don't need the
 * link again. Parallel tests share one gifter, so every check looks for this
 * test's own list, never at counts or "nothing saved".
 */

interface SavedRow {
  share_id: string
  title: string
  owner_name: string
  occasion: string
  event_date: string | null
  cover: string
  item_count: number
  saved_at: string
}

async function savedLists(db: Db): Promise<SavedRow[]> {
  const { data, error } = await rpc(db, 'get_saved_lists')
  if (error) throw error
  return data as unknown as SavedRow[]
}

async function rpc(db: Db, name: string, args: Record<string, unknown> = {}) {
  // Loosely typed so the tests can also call functions that don't exist yet.
  return (db.rpc as unknown as (n: string, a: Record<string, unknown>) => ReturnType<Db['rpc']>)(name, args)
}

test.describe('saved lists: database', () => {
  test('anon cannot call the saved-list functions', async ({ lists }) => {
    const list = await lists.create('Anon', [{ title: 'Kite' }])
    const anon = anonDb()
    for (const [name, args] of [
      ['save_list', { p_share_id: list.shareId }],
      ['unsave_list', { p_share_id: list.shareId }],
      ['get_saved_lists', {}],
      ['is_list_saved', { p_share_id: list.shareId }],
    ] as const) {
      const { error } = await rpc(anon, name, args)
      // Permission denied, not "no such function": the function exists but anon has no grant.
      expect(error?.code, `${name} should refuse anon`).toBe('42501')
    }
  })

  test('a gifter saves, lists and unsaves a list', async ({ lists, gifterDb }) => {
    const list = await lists.create('Save me', [{ title: 'Kite' }, { title: 'Yo-yo' }])

    const saved = await rpc(gifterDb, 'save_list', { p_share_id: list.shareId })
    expect(saved.error).toBeNull()
    expect(saved.data).toBe(true)
    expect((await rpc(gifterDb, 'is_list_saved', { p_share_id: list.shareId })).data).toBe(true)

    const entry = (await savedLists(gifterDb)).find((row) => row.share_id === list.shareId)
    expect(entry).toBeDefined()
    expect(Object.keys(entry!).sort()).toEqual([
      'cover',
      'event_date',
      'item_count',
      'occasion',
      'owner_name',
      'saved_at',
      'share_id',
      'title',
    ])
    expect(entry).toMatchObject({ owner_name: OWNER.fullName, item_count: 2, title: list.title })

    const removed = await rpc(gifterDb, 'unsave_list', { p_share_id: list.shareId })
    expect(removed.data).toBe(true)
    expect((await savedLists(gifterDb)).some((row) => row.share_id === list.shareId)).toBe(false)
    expect((await rpc(gifterDb, 'is_list_saved', { p_share_id: list.shareId })).data).toBe(false)
  })

  test('newest save comes first', async ({ lists, gifterDb }) => {
    const a = await lists.create('Older', [])
    const b = await lists.create('Newer', [])
    await rpc(gifterDb, 'save_list', { p_share_id: a.shareId })
    await rpc(gifterDb, 'save_list', { p_share_id: b.shareId })
    const ids = (await savedLists(gifterDb)).map((row) => row.share_id)
    expect(ids.indexOf(b.shareId)).toBeGreaterThanOrEqual(0)
    expect(ids.indexOf(b.shareId)).toBeLessThan(ids.indexOf(a.shareId))
  })

  test('saving twice keeps one entry', async ({ lists, gifterDb }) => {
    const list = await lists.create('Twice', [])
    expect((await rpc(gifterDb, 'save_list', { p_share_id: list.shareId })).error).toBeNull()
    expect((await rpc(gifterDb, 'save_list', { p_share_id: list.shareId })).error).toBeNull()
    const matches = (await savedLists(gifterDb)).filter((row) => row.share_id === list.shareId)
    expect(matches).toHaveLength(1)
  })

  test('saved lists never carry claim data', async ({ lists, gifterDb }) => {
    const list = await lists.create('Claimed', [{ title: 'Teapot' }])
    await rpc(gifterDb, 'save_list', { p_share_id: list.shareId })
    const claim = await anonDb().rpc('claim_item', { p_item_id: list.items[0].id, p_gifter_name: 'Gus Gifter' })
    expect(claim.error).toBeNull()

    const entry = (await savedLists(gifterDb)).find((row) => row.share_id === list.shareId)
    const json = JSON.stringify(entry)
    for (const leak of ['Gus Gifter', 'gifter_name', 'purchase', 'claim']) {
      expect(json).not.toContain(leak)
    }
  })

  test('owner cannot save their own list', async ({ lists, ownerDb }) => {
    const list = await lists.create('Mine', [])
    const { error } = await rpc(ownerDb, 'save_list', { p_share_id: list.shareId })
    expect(error?.message).toContain('own_list')
  })

  test('unknown share id', async ({ gifterDb }) => {
    const { error } = await rpc(gifterDb, 'save_list', { p_share_id: 'e2e-missing' })
    expect(error?.message).toContain('list_not_found')
  })

  test('saves are private to the saver', async ({ lists, gifterDb, ownerDb }) => {
    const list = await lists.create('Private', [])
    await rpc(gifterDb, 'save_list', { p_share_id: list.shareId })
    expect((await savedLists(ownerDb)).some((row) => row.share_id === list.shareId)).toBe(false)
    // No grants on the table: nobody reads it directly, not even the saver.
    expect((await ownerDb.from('saved_lists' as never).select('*')).error).not.toBeNull()
    expect((await gifterDb.from('saved_lists' as never).select('*')).error).not.toBeNull()
  })

  test('deleting a list removes it from saved lists', async ({ lists, gifterDb, ownerDb }) => {
    const list = await lists.create('Doomed', [])
    await rpc(gifterDb, 'save_list', { p_share_id: list.shareId })
    const { error } = await ownerDb.from('wishlists').delete().eq('id', list.id)
    expect(error).toBeNull()
    expect((await savedLists(gifterDb)).some((row) => row.share_id === list.shareId)).toBe(false)
  })
})

test.describe('saved lists: share page', () => {
  test('a signed-in gifter saves and unsaves a list from its share page', async ({
    lists,
    gifterPage,
    gifterDb,
  }) => {
    const list = await lists.create('Toggle', [{ title: 'Kite' }])
    await gifterPage.goto(`/w/${list.shareId}`)
    const save = gifterPage.getByRole('button', { name: 'Save list' })
    await expect(save).toHaveAttribute('aria-pressed', 'false')

    await save.click()
    await expect(gifterPage.getByRole('status')).toHaveText('Saved to your lists')
    await expect(save).toHaveAttribute('aria-pressed', 'true')

    await gifterPage.reload()
    await expect(save).toHaveAttribute('aria-pressed', 'true')

    await save.click()
    await expect(gifterPage.getByRole('status')).toHaveText('Removed from your lists')
    await expect(save).toHaveAttribute('aria-pressed', 'false')
    expect((await gifterDb.rpc('is_list_saved', { p_share_id: list.shareId })).data).toBe(false)
  })

  test('the owner sees no Save button on their own list', async ({ lists, ownerPage }) => {
    const list = await lists.create('Own', [{ title: 'Kite' }])
    await ownerPage.goto(`/w/${list.shareId}`)
    await expect(ownerPage.getByRole('heading', { name: new RegExp(list.title) })).toBeVisible()
    await expect(ownerPage.getByRole('button', { name: 'Save list' })).toHaveCount(0)
  })

  test('a failed save shows an error and leaves the list unsaved', async ({ lists, gifterPage }) => {
    const list = await lists.create('Fails', [{ title: 'Kite' }])
    await gifterPage.route('**/rest/v1/rpc/save_list', (route) => route.fulfill({ status: 500, body: '{}' }))
    await gifterPage.goto(`/w/${list.shareId}`)
    const save = gifterPage.getByRole('button', { name: 'Save list' })
    await expect(save).toHaveAttribute('aria-pressed', 'false')
    await save.click()
    await expect(gifterPage.getByRole('status')).toHaveText("Couldn't save this list. Try again.")
    await expect(save).toHaveAttribute('aria-pressed', 'false')
  })
})

test.describe('saved lists: sign-in round trip', () => {
  test('signing in from Save lands back with the list saved', async ({ lists, newVisitor, gifterDb }) => {
    const list = await lists.create('Round trip', [{ title: 'Kite' }])
    const visitor = await newVisitor()
    await setupClerkTestingToken({ page: visitor })
    await visitor.goto(`/w/${list.shareId}`)
    await visitor.getByRole('button', { name: 'Save list' }).click()
    await signInWithCode(visitor, GIFTER.email)

    await expect(visitor).toHaveURL(new RegExp(`/w/${list.shareId}$`))
    await expect(visitor.getByRole('status')).toHaveText('Saved to your lists')
    await expect(visitor.getByRole('button', { name: 'Save list' })).toHaveAttribute('aria-pressed', 'true')
    expect((await gifterDb.rpc('is_list_saved', { p_share_id: list.shareId })).data).toBe(true)
    await gifterDb.rpc('unsave_list', { p_share_id: list.shareId })
  })

  test('sign up from Save lands back with the list saved', async ({ lists, newVisitor }) => {
    const list = await lists.create('Sign up', [{ title: 'Kite' }])
    const tag = randomBytes(5).toString('hex')
    const email = `e2e-new-${tag}+clerk_test@example.com`
    const visitor = await newVisitor()
    await setupClerkTestingToken({ page: visitor })
    try {
      await visitor.goto(`/w/${list.shareId}`)
      await visitor.getByRole('button', { name: 'Save list' }).click()
      await expect(visitor).toHaveURL(/\/sign-in/)
      await visitor.getByRole('link', { name: 'Sign up' }).click()
      await expect(visitor).toHaveURL(/\/sign-up/)

      // Fill whatever the Clerk instance asks for. isVisible doesn't wait, so
      // the form must be drawn first or every field is skipped.
      await expect(visitor.getByLabel('Email address', { exact: false }).first()).toBeVisible()
      for (const [label, value] of [
        ['First name', 'New'],
        ['Last name', 'Gifter'],
        ['Username', `e2e_new_${tag}`],
        ['Email address', email],
        ['Password', `Gm!${randomBytes(12).toString('hex')}`],
      ] as const) {
        const field = visitor.getByLabel(label, { exact: false }).first()
        if (await field.isVisible()) await field.fill(value)
      }
      await submitSignUpWithCode(visitor)

      await expect(visitor).toHaveURL(new RegExp(`/w/${list.shareId}$`))
      await expect(visitor.getByRole('button', { name: 'Save list' })).toHaveAttribute('aria-pressed', 'true')
    } finally {
      // The saved row goes with the list; the throwaway account goes here.
      const clerk = clerkBackend()
      const found = await clerk.users.getUserList({ emailAddress: [email] })
      for (const user of found.data) await clerk.users.deleteUser(user.id)
    }
  })

  test('owner who signs in from Save is not shown an error', async ({ lists, newVisitor }) => {
    const list = await lists.create('Owner trip', [{ title: 'Kite' }])
    const visitor = await newVisitor()
    await setupClerkTestingToken({ page: visitor })
    await visitor.goto(`/w/${list.shareId}`)
    await visitor.getByRole('button', { name: 'Save list' }).click()
    await signInWithCode(visitor, OWNER.email)

    await expect(visitor).toHaveURL(new RegExp(`/w/${list.shareId}$`))
    await expect(visitor.getByRole('heading', { name: new RegExp(list.title) })).toBeVisible()
    await expect(visitor.getByRole('button', { name: 'Save list' })).toHaveCount(0)
    await expect(visitor.getByRole('status').filter({ hasText: /own/ })).toHaveCount(0)
  })

  test('reloading with save=1 on a saved list stays saved', async ({ lists, gifterPage, gifterDb }) => {
    const list = await lists.create('Reload', [{ title: 'Kite' }])
    await gifterDb.rpc('save_list', { p_share_id: list.shareId })
    await gifterPage.goto(`/w/${list.shareId}?save=1`)
    await expect(gifterPage).toHaveURL(new RegExp(`/w/${list.shareId}$`))
    await expect(gifterPage.getByRole('button', { name: 'Save list' })).toHaveAttribute('aria-pressed', 'true')
    await expect(gifterPage.getByRole('status')).toHaveText('Saved to your lists')
  })

  test('save=1 on a deleted list shows the broken-link page', async ({ gifterPage }) => {
    await gifterPage.goto('/w/e2e-missing?save=1')
    await expect(gifterPage.getByRole('heading', { name: "This link isn't working" })).toBeVisible()
    await expect(gifterPage.getByRole('status')).toHaveCount(0)
  })
})

test.describe('saved lists: Lists tab', () => {
  const savedLink = (page: import('@playwright/test').Page, title: string) =>
    page.getByRole('link', { name: new RegExp(`^${OWNER.firstName}'s ${title}`) })

  test('a saved list shows under Shopping for and opens its share page', async ({
    lists,
    gifterPage,
    gifterDb,
  }) => {
    const list = await lists.create('Shop', [{ title: 'Kite' }, { title: 'Yo-yo' }])
    await gifterDb.rpc('save_list', { p_share_id: list.shareId })
    await gifterPage.goto('/lists')
    await expect(gifterPage.getByRole('heading', { name: 'Shopping for' })).toBeVisible()
    const link = savedLink(gifterPage, list.title)
    await expect(link).toContainText('2 items')
    await link.click()
    await expect(gifterPage).toHaveURL(new RegExp(`/w/${list.shareId}$`))
  })

  test('unsaving on the share page removes it from the Lists tab', async ({ lists, gifterPage, gifterDb }) => {
    const list = await lists.create('Unsave', [{ title: 'Kite' }])
    await gifterDb.rpc('save_list', { p_share_id: list.shareId })
    await gifterPage.goto(`/w/${list.shareId}`)
    const save = gifterPage.getByRole('button', { name: 'Save list' })
    await expect(save).toHaveAttribute('aria-pressed', 'true')
    await save.click()
    await expect(gifterPage.getByRole('status')).toHaveText('Removed from your lists')
    await gifterPage.goto('/lists')
    await expect(gifterPage.getByRole('heading', { name: /Hi, / })).toBeVisible()
    await expect(savedLink(gifterPage, list.title)).toHaveCount(0)
  })

  test('a deleted list disappears from Shopping for', async ({ lists, gifterPage, gifterDb, ownerDb }) => {
    const list = await lists.create('Gone', [{ title: 'Kite' }])
    await gifterDb.rpc('save_list', { p_share_id: list.shareId })
    await gifterPage.goto('/lists')
    await expect(savedLink(gifterPage, list.title)).toBeVisible()
    await ownerDb.from('wishlists').delete().eq('id', list.id)
    await gifterPage.reload()
    await expect(gifterPage.getByRole('heading', { name: 'Shopping for' }).or(gifterPage.getByRole('heading', { name: /Hi, / })).first()).toBeVisible()
    await expect(savedLink(gifterPage, list.title)).toHaveCount(0)
  })

  test('a gifter with no lists of their own gets a small Start your own list card', async ({
    lists,
    gifterPage,
    gifterDb,
  }) => {
    const list = await lists.create('Starter', [])
    await gifterDb.rpc('save_list', { p_share_id: list.shareId })
    await gifterPage.goto('/lists')
    await expect(savedLink(gifterPage, list.title)).toBeVisible()
    const start = gifterPage.getByRole('link', { name: /Start your own list/ })
    await expect(start).toBeVisible()
    await expect(start).toHaveAttribute('href', '/create')
    await expect(gifterPage.getByText('No lists yet')).toHaveCount(0)
  })

  test("the owner's Lists tab is unchanged when they have saved nothing", async ({ lists, ownerPage }) => {
    const list = await lists.create('Owner tab', [{ title: 'Kite' }])
    await ownerPage.goto('/lists')
    await expect(ownerPage.getByRole('link', { name: new RegExp(list.title) })).toBeVisible()
    await expect(ownerPage.getByRole('heading', { name: 'Shopping for' })).toHaveCount(0)
  })
})
