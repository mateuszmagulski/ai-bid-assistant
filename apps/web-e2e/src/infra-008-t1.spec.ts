import { test, expect } from '@playwright/test';

/**
 * E2E tests for INFRA-008-T1: App shell sidebar + dashboard redesign.
 *
 * Tests run against the live /dashboard page. Because Clerk authentication
 * is required, tests are skipped when CLERK_SESSION_TOKEN is not set.
 */

test.describe('Sidebar — structure', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto('/dashboard');
  });

  test('sidebar renders brand name', async ({ page }) => {
    await expect(page.getByText('AI Bid Assistant')).toBeVisible();
  });

  test('sidebar renders all nav links', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rate Card' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Proposals' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'New Proposal' })).toBeVisible();
  });

  test('Dashboard link is active when on /dashboard', async ({ page }) => {
    const dashboardLink = page.getByRole('link', { name: 'Dashboard' });
    await expect(dashboardLink).toHaveClass(/bg-slate-800/);
  });

  test('sidebar is visible on /rate-card page', async ({ page }) => {
    await page.goto('/rate-card');
    await expect(page.getByText('AI Bid Assistant')).toBeVisible();
  });

  test('sidebar is visible on /proposals/new page', async ({ page }) => {
    await page.goto('/proposals/new');
    await expect(page.getByText('AI Bid Assistant')).toBeVisible();
  });
});

test.describe('Sidebar — navigation', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto('/dashboard');
  });

  test('clicking Rate Card nav link navigates to /rate-card', async ({ page }) => {
    await page.getByRole('link', { name: 'Rate Card' }).click();
    await expect(page).toHaveURL(/\/rate-card/);
  });

  test('clicking New Proposal nav link navigates to /proposals/new', async ({ page }) => {
    await page.getByRole('link', { name: 'New Proposal' }).click();
    await expect(page).toHaveURL(/\/proposals\/new/);
  });

  test('Rate Card link becomes active when on /rate-card', async ({ page }) => {
    await page.goto('/rate-card');
    const rateCardLink = page.getByRole('link', { name: 'Rate Card' });
    await expect(rateCardLink).toHaveClass(/bg-slate-800/);
  });
});

test.describe('Dashboard page — content', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env['CLERK_SESSION_TOKEN']) {
      test.skip();
    }
    await page.goto('/dashboard');
  });

  test('shows Dashboard heading and Welcome back subtitle', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Welcome back')).toBeVisible();
  });

  test('shows New Proposal quick-action card', async ({ page }) => {
    await expect(page.getByRole('link', { name: /New Proposal/ }).first()).toBeVisible();
  });

  test('shows Manage Rate Card quick-action card', async ({ page }) => {
    await expect(page.getByRole('link', { name: /Manage Rate Card/ })).toBeVisible();
  });

  test('New Proposal card links to /proposals/new', async ({ page }) => {
    // The quick-action card (not the sidebar link) — find by its description text
    const card = page.locator('a[href="/proposals/new"]').filter({ hasText: 'Create a new client proposal' });
    await expect(card).toBeVisible();
  });

  test('Manage Rate Card card links to /rate-card', async ({ page }) => {
    const card = page.locator('a[href="/rate-card"]').filter({ hasText: 'Manage Rate Card' });
    await expect(card).toBeVisible();
  });

  test('does not show raw userId text', async ({ page }) => {
    const body = await page.textContent('body');
    // userId looks like "user_..." — ensure no raw Clerk user ID is rendered
    expect(body).not.toMatch(/Logged in as user_/);
  });

  test('does not show API status debug output', async ({ page }) => {
    await expect(page.getByText(/API status:/)).not.toBeVisible();
  });
});
