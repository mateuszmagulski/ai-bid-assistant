import { test, expect } from '@playwright/test';

/**
 * E2E tests for PROP-009-T2: "Duplicate" button in ProposalHistoryTable.
 *
 * These tests verify:
 * 1. The Duplicate button is visible for each proposal row in the history table.
 * 2. Clicking Duplicate shows a brief loading state ("Duplicating…") on the button.
 * 3. After duplication, the browser navigates to /proposals/<newId>/edit.
 * 4. The new (duplicated) proposal's edit page loads successfully.
 * 5. A full page refresh confirms the duplicate persists (it remains accessible).
 *
 * All tests skip gracefully when CLERK_SESSION_TOKEN is not set.
 */

const HISTORY_PAGE = '/proposals';
const NEW_PROPOSAL_PAGE = '/proposals/new';
const EDIT_PAGE_PATTERN = /\/proposals\/[^/]+\/edit/;

/**
 * Create a fresh proposal via the New Proposal form and return its id.
 */
async function createProposal(
  page: import('@playwright/test').Page,
  clientName: string,
): Promise<string> {
  await page.goto(NEW_PROPOSAL_PAGE);

  await page.locator('input#clientName').fill(clientName);
  await page.getByRole('button', { name: 'Create proposal' }).click();

  await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 15_000 });

  const url = page.url();
  const match = url.match(/\/proposals\/([^/]+)\/edit/);
  return match?.[1] ?? '';
}

test.describe('ProposalHistoryTable — Duplicate button visibility', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
  });

  test('Duplicate button is visible for each proposal row', async ({ page }) => {
    // Ensure at least one proposal exists
    await createProposal(page, `E2E Dup Visibility ${Date.now()}`);

    await page.goto(HISTORY_PAGE);
    await page.waitForLoadState('networkidle');

    const table = page.getByTestId('proposal-history-table');
    await expect(table).toBeVisible();

    // At least one Duplicate button must be visible
    const dupButtons = table.getByRole('button', { name: /Duplicate/i });
    await expect(dupButtons.first()).toBeVisible();
  });
});

test.describe('ProposalHistoryTable — Duplicate action', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
  });

  test('clicking Duplicate navigates to the new proposal edit page', async ({ page }) => {
    const clientName = `E2E Dup Navigate ${Date.now()}`;
    await createProposal(page, clientName);

    await page.goto(HISTORY_PAGE);
    await page.waitForLoadState('networkidle');

    const table = page.getByTestId('proposal-history-table');
    await expect(table).toBeVisible();

    // Capture the URL before clicking so we can compare after navigation
    const urlBefore = page.url();

    // Click the first Duplicate button
    const dupButton = table.getByRole('button', { name: /^Duplicate$/ }).first();
    await dupButton.click();

    // Wait for navigation to a new edit page
    await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 20_000 });

    const urlAfter = page.url();
    // The new URL must differ from the one we were on (proposals list)
    expect(urlAfter).not.toEqual(urlBefore);
    expect(urlAfter).toMatch(EDIT_PAGE_PATTERN);
  });

  test('duplicate button shows loading state while request is in flight', async ({ page }) => {
    const clientName = `E2E Dup Loading ${Date.now()}`;
    await createProposal(page, clientName);

    await page.goto(HISTORY_PAGE);
    await page.waitForLoadState('networkidle');

    const table = page.getByTestId('proposal-history-table');
    await expect(table).toBeVisible();

    // Intercept the duplicate API call to add a small delay so we can observe loading state
    await page.route('**/proposals/*/duplicate', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });

    const dupButton = table.getByRole('button', { name: /^Duplicate$/ }).first();
    await dupButton.click();

    // The button text should switch to "Duplicating…" while loading
    await expect(dupButton).toHaveText('Duplicating…', { timeout: 2_000 });

    // Let the navigation complete
    await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 20_000 });
  });

  test('duplicated proposal edit page loads successfully after navigation', async ({ page }) => {
    const clientName = `E2E Dup EditPage ${Date.now()}`;
    await createProposal(page, clientName);

    await page.goto(HISTORY_PAGE);
    await page.waitForLoadState('networkidle');

    const table = page.getByTestId('proposal-history-table');
    await expect(table).toBeVisible();

    const dupButton = table.getByRole('button', { name: /^Duplicate$/ }).first();
    await dupButton.click();

    await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 20_000 });

    // The edit page must render the proposal header form
    await expect(page.locator('input#clientName')).toBeVisible({ timeout: 10_000 });
  });

  test('duplicate persists after full page refresh', async ({ page }) => {
    const clientName = `E2E Dup Persist ${Date.now()}`;
    await createProposal(page, clientName);

    await page.goto(HISTORY_PAGE);
    await page.waitForLoadState('networkidle');

    const table = page.getByTestId('proposal-history-table');
    await expect(table).toBeVisible();

    const dupButton = table.getByRole('button', { name: /^Duplicate$/ }).first();
    await dupButton.click();

    await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 20_000 });

    // Extract new proposal id from the URL
    const newUrl = page.url();
    const match = newUrl.match(/\/proposals\/([^/]+)\/edit/);
    const newId = match?.[1] ?? '';
    expect(newId).not.toBe('');

    // Reload and confirm the duplicate's edit page is still accessible
    await page.goto(`/proposals/${newId}/edit`);
    await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 10_000 });

    await expect(page.locator('input#clientName')).toBeVisible({ timeout: 10_000 });
  });
});
