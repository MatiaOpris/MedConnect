import { expect, test } from '@playwright/test';

for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test.describe(`Pauze și concedii — ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('medicul adaugă, reîncarcă și șterge intervalele numai după confirmare', async ({ page }, testInfo) => {
      await page.goto('/login');
      await page.getByRole('button', { name: 'Sunt de acord' }).click();
      await page.getByLabel('Email address').fill('doctor@medconnect.org');
      await page.locator('#password').fill('ValidPassword123');
      await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await page.goto('/schedule');
      const panel = page.getByRole('region', { name: 'Pauze și concedii', exact: true });

      await panel.getByLabel('Început pauză').fill('12:00');
      await panel.getByLabel('Sfârșit pauză').fill('13:00');
      await panel.getByRole('button', { name: 'Adaugă pauză', exact: true }).click();
      await expect(panel.getByRole('status')).toHaveText('Pauza a fost adăugată.');
      await panel.getByLabel('Prima zi de concediu').fill('2027-01-14');
      await panel.getByLabel('Ultima zi de concediu').fill('2027-01-16');
      await panel.getByRole('button', { name: 'Adaugă concediu', exact: true }).click();
      await expect(panel.getByRole('status')).toHaveText('Concediul a fost adăugat.');

      await page.reload();
      await expect(panel.getByRole('list', { name: 'Lista pauzelor' })).toContainText('Luni, 12:00–13:00');
      await expect(panel.getByRole('list', { name: 'Lista concediilor' })).toContainText('14.01.2027 – 16.01.2027');

      // Exercise both themes without relying on the browser's preferred theme.
      const toggle = page.getByRole('button', { name: 'Comută modul luminos/întunecat' });
      if (await toggle.getAttribute('aria-pressed') === 'true') await toggle.click();
      await panel.screenshot({ path: testInfo.outputPath('breaks-light.png') });
      await toggle.click();
      await panel.screenshot({ path: testInfo.outputPath('breaks-dark.png') });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      for (const kind of ['pauza', 'concediul']) {
        const remove = panel.getByRole('button', { name: new RegExp(`^Șterge ${kind}`) });
        await remove.click();
        const confirmation = panel.getByRole('group', { name: /^Confirmare ștergere/ });
        await confirmation.getByRole('button', { name: 'Păstrează' }).click();
        await expect(remove).toBeVisible();
        await remove.click();
        await confirmation.getByRole('button', { name: 'Confirmă ștergerea' }).click();
        await expect(remove).toHaveCount(0);
      }

      await page.reload();
      await expect(panel.getByText('Nu ai pauze adăugate.')).toBeVisible();
      await expect(panel.getByText('Nu ai concedii adăugate.')).toBeVisible();
    });
  });
}
