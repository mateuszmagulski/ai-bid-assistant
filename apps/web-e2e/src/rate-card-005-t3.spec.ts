import { test, expect } from '@playwright/test';

/**
 * E2E tests for RATE-005-T3: RateCardTable inline edit and deactivate actions.
 *
 * These tests run against the live /rate-card page. Because Clerk authentication
 * is required, the tests use a pre-authenticated session via CLERK_SESSION_TOKEN
 * (set in the CI environment). In local runs without auth they will be skipped.
 */

const RATE_CARD_URL = '/rate-card';

test.describe('RateCardTable — inline edit', () => {
  test.beforeEach(async ({ page }) => {
    // Skip if no auth token is available (local dev without Clerk credentials)
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto(RATE_CARD_URL);
  });

  test('table renders with Name, Description, Base Price, Status, Actions columns', async ({
    page,
  }) => {
    const headers = page.locator('table thead th');
    await expect(headers).toHaveCount(5);
    await expect(headers.nth(0)).toHaveText('Name');
    await expect(headers.nth(1)).toHaveText('Description');
    await expect(headers.nth(2)).toHaveText('Base Price');
    await expect(headers.nth(3)).toHaveText('Status');
    await expect(headers.nth(4)).toHaveText('Actions');
  });

  test('clicking Edit on an active row reveals a pre-populated inline form', async ({
    page,
  }) => {
    // Find the first active row's Edit button
    const editBtn = page
      .locator('table tbody tr')
      .filter({ has: page.locator('button', { hasText: 'Edit' }) })
      .first()
      .locator('button', { hasText: 'Edit' });

    await editBtn.click();

    // The inline form should appear with name, description and basePrice inputs
    const nameInput = page.locator('input[name="name"]');
    const basePriceInput = page.locator('input[name="basePrice"]');
    await expect(nameInput).toBeVisible();
    await expect(basePriceInput).toBeVisible();

    // Inputs should be pre-populated (not empty)
    await expect(nameInput).not.toHaveValue('');
    await expect(basePriceInput).not.toHaveValue('');
  });

  test('saving the edit form updates the row without a page reload', async ({
    page,
  }) => {
    const firstRow = page
      .locator('table tbody tr')
      .filter({ has: page.locator('button', { hasText: 'Edit' }) })
      .first();

    const originalName = await firstRow.locator('td').first().innerText();
    await firstRow.locator('button', { hasText: 'Edit' }).click();

    const nameInput = page.locator('input[name="name"]');
    await nameInput.fill(`${originalName} (edited)`);

    // Click Save
    await page.locator('button[type="submit"]', { hasText: 'Save' }).click();

    // Form should disappear and the row should show the updated name
    await expect(page.locator('input[name="name"]')).not.toBeVisible();
    await expect(
      page.locator('table tbody td', { hasText: `${originalName} (edited)` }),
    ).toBeVisible();
  });

  test('cancelling edit closes the form without changing the row', async ({
    page,
  }) => {
    const firstRow = page
      .locator('table tbody tr')
      .filter({ has: page.locator('button', { hasText: 'Edit' }) })
      .first();

    const originalName = await firstRow.locator('td').first().innerText();
    await firstRow.locator('button', { hasText: 'Edit' }).click();

    const nameInput = page.locator('input[name="name"]');
    await nameInput.fill('Should not be saved');
    await page.locator('button', { hasText: 'Cancel' }).click();

    await expect(nameInput).not.toBeVisible();
    await expect(
      page.locator('table tbody td', { hasText: originalName }),
    ).toBeVisible();
  });
});

test.describe('RateCardTable — deactivate', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto(RATE_CARD_URL);
  });

  test('Deactivate button shows a confirmation dialog', async ({ page }) => {
    const deactivateBtn = page
      .locator('table tbody tr')
      .filter({ has: page.locator('button', { hasText: 'Deactivate' }) })
      .first()
      .locator('button', { hasText: 'Deactivate' });

    // Set up dialog handler to dismiss it (cancel)
    page.once('dialog', (dialog) => dialog.dismiss());
    await deactivateBtn.click();

    // Row should still be visible and still active (dialog was dismissed)
    const activeBadge = page
      .locator('table tbody tr')
      .filter({ has: page.locator('button', { hasText: 'Deactivate' }) })
      .first()
      .locator('span', { hasText: 'Active' });
    await expect(activeBadge).toBeVisible();
  });

  test('confirming deactivation sets the row to visually inactive', async ({
    page,
  }) => {
    const firstActiveRow = page
      .locator('table tbody tr')
      .filter({ has: page.locator('button', { hasText: 'Deactivate' }) })
      .first();

    const rowName = await firstActiveRow.locator('td').first().innerText();

    // Accept the confirmation dialog
    page.once('dialog', (dialog) => dialog.accept());
    await firstActiveRow
      .locator('button', { hasText: 'Deactivate' })
      .click();

    // Find the row by name and check it is now inactive (no Deactivate button)
    const updatedRow = page
      .locator('table tbody tr')
      .filter({ has: page.locator('td', { hasText: rowName }) })
      .first();

    await expect(
      updatedRow.locator('button', { hasText: 'Deactivate' }),
    ).not.toBeVisible();
    await expect(updatedRow.locator('span', { hasText: 'Inactive' })).toBeVisible();
  });
});
