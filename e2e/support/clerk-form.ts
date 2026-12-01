import { expect, type Page } from '@playwright/test'

/**
 * Drives Clerk's real email-code forms. `+clerk_test` addresses accept 424242.
 *
 * Typing the code before Clerk has finished sending it fails with "You need to
 * send a verification code before attempting to verify". The Resend countdown
 * can show before that request returns when many tests run at once, so wait
 * for the request itself.
 */
function codeSent(page: Page) {
  return page.waitForResponse(
    (response) =>
      /\/(prepare_first_factor|prepare_verification)\b/.test(response.url()) && response.ok(),
  )
}

async function typeCode(page: Page) {
  await expect(page.getByRole('heading', { name: /Check your email|Verify your email/ })).toBeVisible()
  await page.getByRole('textbox', { name: 'Enter verification code' }).click()
  await page.keyboard.type('424242')
}

/** On the sign-in page: email, Continue, then the code. */
export async function signInWithCode(page: Page, email: string) {
  await expect(page).toHaveURL(/\/sign-in/)
  await page.getByLabel('Email address').fill(email)
  const sent = codeSent(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await sent
  await typeCode(page)
}

/** After the sign-up form is filled: Continue, then the code. */
export async function submitSignUpWithCode(page: Page) {
  const sent = codeSent(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await sent
  await typeCode(page)
}
