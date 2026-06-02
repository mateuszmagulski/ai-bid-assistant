import { test, expect } from '@playwright/test';

/**
 * E2E tests for PROP-001-T3: New Proposal form page.
 *
 * These tests run against the live /proposals/new page. Because Clerk
 * authentication is required, tests are skipped when CLERK_SESSION_TOKEN
 * is not set (local dev without Clerk credentials).
 */

const NEW_PROPOSAL_URL = '/proposals/new';

test.describe('New Proposal form — validation', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto(NEW_PROPOSAL_URL);
  });

  test('page renders the form with clientName, date and description fields', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', { name: 'New Proposal' })).toBeVisible();
    await expect(page.locator('input#clientName')).toBeVisible();
    await expect(page.locator('input#date')).toBeVisible();
    await expect(page.locator('textarea#description')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create proposal' })).toBeVisible();
  });

  test('date field defaults to today', async ({ page }) => {
    const today = new Date().toISOString().slice(0, 10);
    await expect(page.locator('input#date')).toHaveValue(today);
  });

  test('submitting with blank clientName shows inline error and does NOT call the API', async ({
    page,
  }) => {
    // Clear any pre-filled client name and submit
    await page.locator('input#clientName').fill('');
    await page.getByRole('button', { name: 'Create proposal' }).click();

    // Inline error should appear
    const error = page.locator('#clientName-error');
    await expect(error).toBeVisible();
    await expect(error).toContainText('required');

    // We should still be on the same page (no navigation)
    await expect(page).toHaveURL(new RegExp('/proposals/new'));
  });

  test('inline clientName error clears when the user starts typing', async ({
    page,
  }) => {
    await page.locator('input#clientName').fill('');
    await page.getByRole('button', { name: 'Create proposal' }).click();

    // Error should be present
    await expect(page.locator('#clientName-error')).toBeVisible();

    // Start typing — error should clear
    await page.locator('input#clientName').fill('A');
    await expect(page.locator('#clientName-error')).not.toBeVisible();
  });
});

test.describe('New Proposal form — successful submission', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto(NEW_PROPOSAL_URL);
  });

  test('submitting with valid data creates a proposal and navigates to its edit page', async ({
    page,
  }) => {
    const clientName = `E2E Client ${Date.now()}`;

    await page.locator('input#clientName').fill(clientName);
    // Date already defaults to today — leave it as-is
    await page.locator('textarea#description').fill('E2E test proposal description');

    await page.getByRole('button', { name: 'Create proposal' }).click();

    // After creation the app should redirect to /proposals/<id>/edit
    await page.waitForURL(/\/proposals\/[^/]+\/edit/, { timeout: 10_000 });
    await expect(page).toHaveURL(/\/proposals\/[^/]+\/edit/);
  });
});

test.describe('New Proposal form — cancel', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
  });

  test('Cancel button navigates back without creating a proposal', async ({
    page,
  }) => {
    // Navigate from rate-card to give Cancel a meaningful back-target
    await page.goto('/rate-card');
    await page.goto(NEW_PROPOSAL_URL);

    await page.getByRole('button', { name: 'Cancel' }).click();

    // Should go back to the rate-card page
    await expect(page).toHaveURL(/\/rate-card/);
  });
});
