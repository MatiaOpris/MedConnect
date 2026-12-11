import { expect, test } from '@playwright/test';

/**
 * Test E2E pentru fluxul de triaj AI (#27, #36, #119) cu API-ul simulat de MSW.
 */
const PATIENT = { email: 'patient@medconnect.org', password: 'ValidPassword123' };

test.describe('Triaj AI', () => {
  test('pacientul primește recomandare de specialitate, disclaimer vizibil și link către căutare medici', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(PATIENT.email);
    await page.locator('#password').fill(PATIENT.password);
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto('/ai-triage');
    await expect(page.getByRole('heading', { name: /Triaj Asistat de AI/i })).toBeVisible();
    await expect(page.getByRole('note')).toContainText(/Sugestie orientativă, nu diagnostic/i);

    await page
      .getByLabel(/Simptomele tale/i)
      .fill('Am palpitații frecvente și dureri în piept la efort ușor de două zile.');
    await page.getByLabel(/Vârsta/i).fill('35');
    await page.getByLabel(/Durata în zile/i).fill('2');
    await page.getByRole('button', { name: /Analizează simptomele/i }).click();

    await expect(page.getByText('Specialitate recomandată')).toBeVisible();
    await expect(page.getByText('Cardiologie', { exact: true })).toBeVisible();

    const searchLink = page.getByRole('link', { name: /Caută medici de Cardiologie/i });
    await expect(searchLink).toHaveAttribute('href', '/search?specialtyId=spec-1');
  });
});
