import { expect, test } from '@playwright/test';

/**
 * Test E2E de exemplu (#86): fluxul de login pe frontend, cu API-ul simulat de MSW.
 * Utilizatorii de test sunt cei din apps/web/src/mocks/handlers.ts.
 */
const PATIENT = { email: 'patient@medconnect.org', password: 'ValidPassword123' };

test.describe('Login (smoke)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('pacientul se loghează și ajunge pe dashboard', async ({ page }) => {
    await page.getByLabel('Email address').fill(PATIENT.email);
    await page.locator('#password').fill(PATIENT.password);
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Bun venit|Welcome back/)).toBeVisible();
  });

  test('parola greșită afișează eroare și rămâne pe login', async ({ page }) => {
    await page.getByLabel('Email address').fill(PATIENT.email);
    await page.locator('#password').fill('ParolaGresita123');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Authentication Error')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });
});
