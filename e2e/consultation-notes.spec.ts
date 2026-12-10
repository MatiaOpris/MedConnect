import { expect, test } from '@playwright/test';

test('medicul adaugă și editează notițe în contextul programării', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sunt de acord' }).click();
  await page.getByLabel('Email address').fill('doctor@medconnect.org');
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await page.locator('main a[href="/schedule/appointments"]').click();
  const appointment = page.getByRole('listitem').filter({ hasText: 'Confirmată' });
  await appointment.getByRole('button', { name: 'Notițe consultație', exact: true }).click();
  await appointment.getByLabel('Diagnostic', { exact: true }).fill('Control de rutină');
  await appointment.getByLabel('Notițe clinice (doar pentru medic)').fill('Observații de test');
  await appointment.getByLabel('Recomandări pentru pacient').fill('Revino la control peste o lună.');
  await appointment.getByRole('button', { name: 'Salvează notițele' }).click();
  await expect(page.getByText('Notițele consultației pentru Sarah Connor au fost salvate.')).toBeVisible();
  const saved = page.getByRole('listitem').filter({ hasText: 'Online' }).filter({ hasText: 'Finalizată' });
  await saved.getByLabel('Diagnostic', { exact: true }).fill('Diagnostic actualizat');
  await saved.getByRole('button', { name: 'Salvează notițele' }).click();
  await expect(saved.getByRole('button', { name: 'Salvează notițele' })).toBeEnabled();
  await saved.getByRole('button', { name: 'Ascunde notițele' }).click();
  await saved.getByRole('button', { name: 'Notițe consultație', exact: true }).click();
  await expect(saved.getByLabel('Diagnostic', { exact: true })).toHaveValue('Diagnostic actualizat');
});
