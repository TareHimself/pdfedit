import { expect, type Page } from '@playwright/test'

export const IMPORT_REVIEW_TITLE = 'Check your pages'

export function importReviewDialog(page: Page) {
  return page.getByRole('dialog', { name: IMPORT_REVIEW_TITLE })
}

export async function acceptImportReview(page: Page): Promise<void> {
  const dialog = importReviewDialog(page)
  await dialog.getByRole('button', { name: /^Add \d+ pages?$/ }).click()
  await expect(dialog).toBeHidden()
}
