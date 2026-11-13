import { expect, test } from '@playwright/test';

for (const account of [
  { role: 'patient', path: '/appointments' },
  { role: 'doctor', path: '/schedule/appointments' },
]) {
  test(`${account.role} can request entry only for the active appointment`, async ({ page, isMobile }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Mai târziu' }).click({ force: true });
    await page.getByLabel('Email address').fill(`${account.role}@medconnect.org`);
    await page.locator('#password').fill('ValidPassword123');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator(`main a[href="${account.path}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${account.path}$`));

    const cards = account.role === 'patient'
      ? page.getByRole('article', { name: 'Programare cu Dr. Mara Ionescu' })
      : page.getByRole('listitem');
    const confirmed = cards.filter({ hasText: 'Confirmată' });
    const pending = cards.filter({ hasText: 'În așteptare' });
    await expect(pending.getByRole('button', { name: 'Intră în videoconsultație' })).toBeDisabled();
    const usesPopup = account.role === 'patient' && !isMobile;
    const popup = usesPopup ? page.waitForEvent('popup') : null;
    if (popup) await confirmed.getByRole('link', { name: 'Intră în videoconsultație' }).click();
    const callPage = popup ? await popup : page;
    if (popup) await expect(callPage).toHaveURL(/\/appointments\/demo-confirmed\/video$/);
    const call = popup ? callPage.getByRole('main') : confirmed;
    const join = call.getByRole('button', { name: 'Intră în videoconsultație' });
    await expect(join).toBeEnabled();
    const response = callPage.waitForResponse((value) => value.url().endsWith('/api/appointments/demo-confirmed/video-token'));
    await join.click();
    expect((await response).status()).toBe(503);
    await expect(call.getByRole('alert')).toHaveText('Videoconsultația reală necesită conectarea la API și Daily.');
    expect(await callPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
