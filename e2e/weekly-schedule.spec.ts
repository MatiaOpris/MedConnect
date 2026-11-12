import { expect, test } from '@playwright/test';

test('medicul editează programul, corectează suprapunerile și reîncarcă datele salvate', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sunt de acord' }).click();
  await page.getByLabel('Email address').fill('doctor@medconnect.org');
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link').filter({ has: page.getByRole('heading', { name: 'Program de lucru' }) }).click();
  await expect(page).toHaveURL(/\/schedule$/);

  await page.getByRole('button', { name: 'Adaugă interval — Luni', exact: true }).click();
  await page.getByLabel('De la — Luni, intervalul 1', { exact: true }).fill('09:00');
  await page.getByLabel('Până la — Luni, intervalul 1', { exact: true }).fill('12:00');
  await page.getByRole('button', { name: 'Adaugă interval — Luni', exact: true }).click();
  await page.getByLabel('De la — Luni, intervalul 2', { exact: true }).fill('11:00');
  await page.getByLabel('Până la — Luni, intervalul 2', { exact: true }).fill('16:00');
  await page.getByRole('button', { name: 'Salvează programul' }).click();
  await expect(page.getByText('Intervalele din aceeași zi nu se pot suprapune')).toBeVisible();
  await page.getByLabel('De la — Luni, intervalul 2', { exact: true }).fill('13:00');
  await page.getByRole('button', { name: 'Salvează programul' }).click();
  await expect(page.getByText('Programul de lucru a fost salvat.')).toBeVisible();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByLabel('De la — Luni, intervalul 1', { exact: true })).toHaveValue('09:00');
  await expect(page.getByLabel('De la — Luni, intervalul 2', { exact: true })).toHaveValue('13:00');
});
