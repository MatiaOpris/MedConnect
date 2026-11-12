import { expect, test } from '@playwright/test';

for (const account of [
  { role: 'patient', path: '/appointments' },
  { role: 'doctor', path: '/schedule' },
]) {
  test(`${account.role} can request entry only for the active appointment`, async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Mai târziu' }).click();
    await page.getByLabel('Email address').fill(`${account.role}@medconnect.org`);
    await page.locator('#password').fill('ValidPassword123');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator(`main a[href="${account.path}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${account.path}$`));

    const confirmed = page.getByRole('listitem').filter({ hasText: 'Confirmată' });
    const pending = page.getByRole('listitem').filter({ hasText: 'În așteptare' });
    await expect(pending.getByRole('button', { name: 'Intră în videoconsultație' })).toBeDisabled();
    const join = confirmed.getByRole('button', { name: 'Intră în videoconsultație' });
    await expect(join).toBeEnabled();
    const response = page.waitForResponse((value) => value.url().endsWith('/api/appointments/demo-confirmed/video-token'));
    await join.click();
    expect((await response).status()).toBe(503);
    await expect(confirmed.getByRole('alert')).toHaveText('Videoconsultația reală necesită conectarea la API și Daily.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
