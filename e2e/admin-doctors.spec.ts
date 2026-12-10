import { expect, test } from '@playwright/test';

test('admin approves and suspends doctors from the protected panel', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Sunt de acord' }).click();
  await page.getByLabel('Email address').fill('admin@medconnect.org');
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Panou Admin' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const doctor = page.getByRole('listitem').filter({ hasText: 'Dr. Radu Vasilescu' });
  await doctor.getByRole('button', { name: 'Aprobă Medic' }).click();
  await expect(doctor.getByText('Aprobat', { exact: true })).toBeVisible();
  await doctor.getByRole('button', { name: 'Suspendă' }).click();
  await expect(doctor.getByText('Suspendat', { exact: true })).toBeVisible();
  await expect(page.getByText('Medicul a fost suspendat.')).toBeVisible();
});

for (const role of ['doctor', 'patient']) {
  test(`${role} cannot open admin routes or see admin navigation`, async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sunt de acord' }).click();
    await page.getByLabel('Email address').fill(`${role}@medconnect.org`);
    await page.locator('#password').fill('ValidPassword123');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('link', { name: 'Panou Admin', exact: true })).toHaveCount(0);
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Panou Administrator' })).toHaveCount(0);
  });
}
