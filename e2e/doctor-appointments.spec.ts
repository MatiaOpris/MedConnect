import { expect, test } from '@playwright/test';

test('medicul filtrează, confirmă și refuză programările', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sunt de acord' }).click();
  await page.getByLabel('Email address').fill('doctor@medconnect.org');
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.locator('main a[href="/schedule/appointments"]').click();
  await page.getByLabel('Stare', { exact: true }).selectOption('PENDING');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  const start = await page.getByRole('listitem').locator('time').first().getAttribute('datetime');
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Bucharest',
  }).formatToParts(new Date(start!)).map(({ type, value }) => [type, value]));
  await page.getByLabel('Data programării').fill(`${parts.year}-${parts.month}-${parts.day}`);
  await page.getByRole('button', { name: 'Confirmă', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Programarea pentru Sarah Connor a fost confirmată.');
  await expect(page.getByText('Nu există programări pentru filtrele selectate.')).toBeVisible();
  await page.getByLabel('Stare', { exact: true }).selectOption('CONFIRMED');
  await expect(page.getByRole('listitem')).toHaveCount(1);

  // Reload resets the existing in-memory appointment mocks.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByLabel('Stare', { exact: true }).selectOption('PENDING');
  await page.getByRole('button', { name: 'Refuză', exact: true }).click();
  await page.getByLabel('Motivul refuzului (opțional)').fill('Indisponibil în acest interval');
  await page.getByRole('button', { name: 'Confirmă refuzul' }).click();
  await expect(page.getByRole('status')).toHaveText('Programarea pentru Sarah Connor a fost refuzată.');
  await page.getByLabel('Stare', { exact: true }).selectOption('REJECTED');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('Motivul refuzului — Indisponibil în acest interval')).toBeVisible();
});
