import { expect, test, type Page } from '@playwright/test';

/**
 * Fluxul demo (#26): pacientul caută medicul și rezervă un slot, medicul confirmă,
 * pacientul vede programarea confirmată. Rulează cu API-ul simulat de MSW.
 *
 * Programările simulate trăiesc în memoria paginii: după rezervare se navighează doar din
 * aplicație (fără page.goto sau reload), altfel programarea nouă se pierde.
 */
test.use({ timezoneId: 'Europe/Bucharest' });

async function signIn(page: Page, role: 'patient' | 'doctor') {
  await page.getByLabel('Email address').fill(`${role}@medconnect.org`);
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test('pacientul rezervă un slot, medicul confirmă, pacientul vede confirmarea', async ({ page }) => {
  const navigation = page.getByRole('navigation', { name: 'Navigare principală' });
  const signOut = page.getByRole('button', { name: 'Deconectare' });

  await page.goto('/login');
  await page.getByRole('button', { name: 'Sunt de acord' }).click();
  await signIn(page, 'patient');

  // Căutare → profil → slot liber
  await page.goto('/search');
  await page.getByLabel('Căutare după nume sau clinică').fill('Popescu');
  const card = page.getByRole('article', { name: 'Card medic Dr. Andrei Popescu' });
  await expect(page.getByRole('article')).toHaveCount(1);
  await card.getByRole('link', { name: 'Vezi profil' }).click();
  await expect(page.getByRole('heading', { name: 'Dr. Andrei Popescu', level: 1 })).toBeVisible();

  // La cabinet: consultația online ar cere un card Stripe.
  await page.getByRole('button', { name: /^La cabinet/ }).click();
  await page.getByRole('button', { name: 'Ora 09:30 - Liber' }).click();
  await page.getByRole('button', { name: 'Confirmă programarea' }).click();
  await expect(page.getByRole('heading', { name: 'Programare realizată cu succes!' })).toBeVisible();

  // Medicul confirmă exact programarea creată mai sus (cardiologie, la cabinet)
  await signOut.click();
  await signIn(page, 'doctor');
  await page.locator('main a[href="/schedule/appointments"]').click();
  await page.getByLabel('Stare', { exact: true }).selectOption('PENDING');
  const booked = page
    .getByRole('list', { name: 'Programări din agendă' })
    .getByRole('listitem')
    .filter({ hasText: 'Cardiologie · La cabinet' });
  await expect(booked).toHaveCount(1);
  await expect(booked).toContainText('09:30');
  const startTime = await booked.locator('time').first().getAttribute('datetime');
  await booked.getByRole('button', { name: 'Confirmă', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Programarea pentru Sarah Connor a fost confirmată.');

  await page.getByLabel('Stare', { exact: true }).selectOption('CONFIRMED');
  const confirmed = page.getByRole('listitem').filter({ has: page.locator(`time[datetime="${startTime}"]`) });
  await expect(confirmed.getByText('Confirmată', { exact: true })).toBeVisible();

  // Pacientul vede programarea confirmată
  await signOut.click();
  await signIn(page, 'patient');
  await navigation.getByRole('link', { name: 'Programările Mele', exact: true }).click();
  const mine = page
    .getByRole('article', { name: 'Programare cu Dr. Andrei Popescu' })
    .filter({ hasText: 'CardioMed Center' });
  await expect(mine).toContainText('09:30');
  await expect(mine.getByText('Confirmată', { exact: true })).toBeVisible();
});
