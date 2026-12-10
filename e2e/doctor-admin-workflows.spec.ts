import { expect, test, type Page, type Locator, type TestInfo } from '@playwright/test';

async function signIn(page: Page, role: 'doctor' | 'patient' | 'admin') {
  await page.getByLabel('Email address').fill(`${role}@medconnect.org`);
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
async function captureThemes(page: Page, target: Locator, name: string, info: TestInfo) {
  const toggle = page.getByRole('button', { name: 'Comută modul luminos/întunecat' });
  if (await toggle.getAttribute('aria-pressed') === 'true') await toggle.click();
  await target.screenshot({ path: info.outputPath(`${name}-light.png`), animations: 'disabled' });
  await toggle.click();
  await target.screenshot({ path: info.outputPath(`${name}-dark.png`), animations: 'disabled' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test.describe(`Medic/admin — ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });
    test('notițe în programare, pauze/concedii și aprobare/suspendare', async ({ page }, info) => {
      await page.goto('/login'); await page.getByRole('button', { name: 'Sunt de acord' }).click(); await signIn(page, 'doctor');
      await page.getByRole('link').filter({ has: page.getByRole('heading', { name: 'Agenda Programărilor', exact: true }) }).click();
      const current = page.getByRole('listitem').filter({ has: page.getByText('Confirmată', { exact: true }) });
      await expect(current.getByRole('button', { name: 'Dosar medical' })).toBeVisible();
      await expect(current.getByRole('button', { name: 'Modifică data' })).toBeVisible();
      await current.getByRole('button', { name: 'Notițe consultație', exact: true }).click();
      const editor = page.getByRole('region', { name: 'Notițe consultație', exact: true }).filter({ has: page.getByLabel('Diagnostic', { exact: true }) });
      await editor.getByLabel('Diagnostic', { exact: true }).fill('Control de verificare');
      await editor.getByLabel('Notițe clinice (doar pentru medic)').fill('Observație privată');
      await editor.getByLabel('Recomandări pentru pacient').fill('Păstrează documentele consultației.');
      await captureThemes(page, editor, 'notes', info);
      await editor.getByRole('button', { name: 'Salvează notițele' }).click();
      await expect(page.getByText('Notițele consultației pentru Sarah Connor au fost salvate.')).toBeVisible();
      await editor.getByLabel('Notițe clinice (doar pentru medic)').fill('Observație privată editată');
      await editor.getByRole('button', { name: 'Salvează notițele' }).click();
      await expect(editor.getByRole('button', { name: 'Salvează notițele' })).toBeEnabled();

      // SPA navigation keeps the existing in-memory appointment mock intact.
      await page.getByRole('button', { name: 'Deconectare' }).click(); await signIn(page, 'patient');
      await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Programările Mele', exact: true }).click();
      await page.getByRole('button', { name: /Istoric & Anulate/ }).click();
      await expect(page.getByText('Păstrează documentele consultației.')).toBeVisible();
      await expect(page.getByText('Observație privată editată')).toHaveCount(0);

      await page.getByRole('button', { name: 'Deconectare' }).click(); await signIn(page, 'doctor');
      await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Program de Lucru', exact: true }).click();
      const timeOff = page.getByRole('region', { name: 'Pauze și concedii', exact: true });
      await timeOff.getByLabel('Început pauză').fill('12:00'); await timeOff.getByLabel('Sfârșit pauză').fill('13:00');
      await timeOff.getByRole('button', { name: 'Adaugă pauză', exact: true }).click(); await expect(timeOff.getByText('Pauza a fost adăugată.')).toBeVisible();
      await timeOff.getByLabel('Prima zi de concediu').fill('2099-01-14'); await timeOff.getByLabel('Ultima zi de concediu').fill('2099-01-16');
      await timeOff.getByRole('button', { name: 'Adaugă concediu', exact: true }).click(); await expect(timeOff.getByText('Concediul a fost adăugat.')).toBeVisible();
      await page.reload();
      await expect(timeOff.getByRole('list', { name: 'Lista pauzelor' })).toContainText('Luni, 12:00–13:00');
      await expect(timeOff.getByRole('list', { name: 'Lista concediilor' })).toContainText('14.01.2099 – 16.01.2099');
      await captureThemes(page, timeOff, 'time-off', info);
      for (const listName of ['Lista pauzelor', 'Lista concediilor']) {
        const list = timeOff.getByRole('list', { name: listName }); const remove = list.getByRole('button', { name: /^Șterge —/ });
        await remove.click(); await list.getByRole('button', { name: 'Păstrează' }).click(); await expect(remove).toBeVisible();
        await remove.click(); await list.getByRole('button', { name: 'Confirmă ștergerea' }).click(); await expect(list).toHaveCount(0);
      }

      await page.getByRole('button', { name: 'Deconectare' }).click(); await signIn(page, 'admin');
      await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Panou Admin', exact: true }).click();
      const doctor = page.getByRole('listitem').filter({ hasText: 'Dr. Radu Vasilescu' }); await captureThemes(page, doctor, 'admin', info);
      await doctor.getByRole('button', { name: 'Aprobă Medic' }).click(); await expect(doctor.getByText('Aprobat', { exact: true })).toBeVisible();
      await doctor.getByRole('button', { name: 'Suspendă' }).click(); await expect(doctor.getByText('Suspendat', { exact: true })).toBeVisible();
      await doctor.getByRole('button', { name: 'Aprobă Medic' }).click(); await expect(doctor.getByText('Aprobat', { exact: true })).toBeVisible();
    });
  });
}

test('guests and non-admins are redirected from nested admin routes', async ({ page }) => {
  await page.goto('/admin/users'); await expect(page).toHaveURL(/\/login$/); await page.getByRole('button', { name: 'Sunt de acord' }).click();
  for (const role of ['doctor', 'patient'] as const) {
    await signIn(page, role); await expect(page.getByRole('link', { name: 'Panou Admin', exact: true })).toHaveCount(0);
    await page.goto('/admin/analytics'); await expect(page).toHaveURL(/\/dashboard$/); await page.getByRole('button', { name: 'Deconectare' }).click();
  }
});
