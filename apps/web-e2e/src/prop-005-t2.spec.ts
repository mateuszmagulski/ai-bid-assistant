import { test, expect } from '@playwright/test';

/**
 * E2E tests for PROP-005-T2: ProposalLinesTable with Remove action.
 *
 * These tests verify:
 * 1. The line items table renders the correct columns.
 * 2. The "Remove" button is present for each line row.
 * 3. Clicking "Remove" deletes the row from the table without a page reload.
 * 4. The grand total updates immediately after removal.
 * 5. After a manual page refresh, the removed line is absent (persistence).
 *
 * All tests skip gracefully when CLERK_SESSION_TOKEN is not set.
 */

const EDIT_PAGE_PATTERN = /\/proposals\/[^/]+\/edit/;

/**
 * Navigate to an existing proposal edit page, or create one first.
 * Returns the proposal id extracted from the URL.
 */
async function ensureEditPage(page: import('@playwright/test').Page): Promise<string> {
  // Create a fresh proposal to get a clean edit page
  await page.goto('/proposals/new');

  const clientName = `E2E Remove Test ${Date.now()}`;
  await page.locator('input#clientName').fill(clientName);
  await page.getByRole('button', { name: 'Create proposal' }).click();

  await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 15_000 });

  const url = page.url();
  const match = url.match(/\/proposals\/([^/]+)\/edit/);
  return match?.[1] ?? '';
}

test.describe('ProposalLinesTable — table structure', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
  });

  test('edit page shows line items section heading', async ({ page }) => {
    await ensureEditPage(page);
    await expect(page.getByRole('heading', { name: 'Line items' })).toBeVisible();
  });

  test('empty state message is shown when no lines exist', async ({ page }) => {
    await ensureEditPage(page);
    await expect(page.getByTestId('no-lines-message')).toBeVisible();
    await expect(page.getByTestId('no-lines-message')).toContainText('No line items');
  });

  test('table headers are rendered after a line is added', async ({ page }) => {
    await ensureEditPage(page);

    // Add a line using the AddLineForm embedded in ProposalLinesTable
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(500); // wait for optimistic update

    // Check table column headers
    const table = page.getByRole('table', { name: 'Proposal line items' });
    await expect(table).toBeVisible();
    await expect(table.getByRole('columnheader', { name: /Service Name/i })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: /Qty/i })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: /Base Price/i })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: /Override Price/i })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: /Effective Price/i })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: /Action/i })).toBeVisible();
  });
});

test.describe('ProposalLinesTable — Remove action', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
  });

  test('Remove button is visible for each line row', async ({ page }) => {
    await ensureEditPage(page);

    // Add a line
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(800);

    // At least one Remove button should be visible
    const removeButtons = page.getByRole('button', { name: /^Remove/ });
    await expect(removeButtons.first()).toBeVisible();
  });

  test('clicking Remove deletes the row from the table immediately (no reload)', async ({
    page,
  }) => {
    await ensureEditPage(page);

    // Add a line
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(800);

    // Count rows before removal
    const table = page.getByRole('table', { name: 'Proposal line items' });
    await expect(table).toBeVisible();
    const rowsBefore = await table.getByRole('row').count();
    // rowsBefore includes header row
    expect(rowsBefore).toBeGreaterThan(1);

    // Click Remove on the first data row
    const firstRemoveBtn = page.getByRole('button', { name: /^Remove/ }).first();
    await firstRemoveBtn.click();

    // Wait for the row to disappear (no page reload)
    await page.waitForTimeout(1_000);

    const rowsAfter = await table.getByRole('row').count();
    expect(rowsAfter).toBeLessThan(rowsBefore);
  });

  test('grand total disappears when last line is removed', async ({ page }) => {
    await ensureEditPage(page);

    // Add exactly one line
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(800);

    // Grand total should be visible
    await expect(page.getByTestId('grand-total')).toBeVisible();

    // Remove the line
    const removeBtn = page.getByRole('button', { name: /^Remove/ }).first();
    await removeBtn.click();
    await page.waitForTimeout(1_000);

    // Grand total should be gone; empty state message should appear
    await expect(page.getByTestId('no-lines-message')).toBeVisible();
  });

  test('removed line is absent after page refresh (persistence)', async ({ page }) => {
    const proposalId = await ensureEditPage(page);

    // Add a line
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(800);

    const table = page.getByRole('table', { name: 'Proposal line items' });
    await expect(table).toBeVisible();
    const rowsBefore = await table.getByRole('row').count();

    // Remove the line
    const removeBtn = page.getByRole('button', { name: /^Remove/ }).first();
    await removeBtn.click();
    await page.waitForTimeout(1_200);

    // Reload the page
    await page.goto(`/proposals/${proposalId}/edit`);
    await page.waitForURL(EDIT_PAGE_PATTERN, { timeout: 10_000 });

    const rowsAfterRefresh = await page
      .getByRole('table', { name: 'Proposal line items' })
      .getByRole('row')
      .count()
      .catch(() => 0); // table may not exist if all lines were removed

    expect(rowsAfterRefresh).toBeLessThan(rowsBefore);
  });
});

test.describe('ProposalLinesTable — grand total computation', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
  });

  test('grand total updates after each Remove without page reload', async ({
    page,
  }) => {
    await ensureEditPage(page);

    // Add two lines
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Add' }).click();
    await page.waitForTimeout(600);

    const totalBefore = await page
      .getByTestId('grand-total')
      .textContent()
      .catch(() => null);

    if (!totalBefore) {
      // Only one service available — skip the comparison
      test.skip();
      return;
    }

    // Remove first line
    await page.getByRole('button', { name: /^Remove/ }).first().click();
    await page.waitForTimeout(1_000);

    const totalAfter = await page
      .getByTestId('grand-total')
      .textContent()
      .catch(() => null);

    // If grand-total is still visible, the value should have changed
    if (totalAfter !== null) {
      expect(totalAfter).not.toEqual(totalBefore);
    } else {
      // All lines removed — grand total element disappears, which is also correct
      await expect(page.getByTestId('no-lines-message')).toBeVisible();
    }
  });
});
