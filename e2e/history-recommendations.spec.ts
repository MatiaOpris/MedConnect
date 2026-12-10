import { expect, test, type Page, type Locator, type TestInfo } from '@playwright/test';

async function signIn(page: Page, role: 'doctor' | 'patient' | 'admin') {
  await page.getByLabel('Email address').fill(`${role}@medconnect.org`);
  await page.locator('#password').fill('ValidPassword123');
  await page.locator('form').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function captureThemes(page: Page, target: Locator, name: string, testInfo: TestInfo) {
  const toggle = page.getByRole('button', { name: 'Comută modul luminos/întunecat' });
  if (await toggle.getAttribute('aria-pressed') === 'true') await toggle.click();
  await target.screenshot({ path: testInfo.outputPath(`${name}-light.png`), animations: 'disabled' });
  await toggle.click();
  await target.screenshot({ path: testInfo.outputPath(`${name}-dark.png`), animations: 'disabled' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test.describe(`Istoric și medic/admin — ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('recomandările salvate de medic apar pacientului; panoul admin păstrează stilurile comune', async ({ page }, testInfo) => {
      await page.goto('/login');
      await page.getByRole('button', { name: 'Sunt de acord' }).click();
      await signIn(page, 'doctor');
      await page.getByRole('link').filter({ has: page.getByRole('heading', { name: 'Agenda Programărilor', exact: true }) }).click();
      await expect(page).toHaveURL(/\/schedule\/appointments$/);
      const doctorTitleStyle = await page.getByRole('heading', { level: 1 }).evaluate((node) => {
        const style = getComputedStyle(node);
        return { fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight };
      });
      const pendingAppointment = page.getByRole('listitem').filter({ has: page.getByText('În așteptare', { exact: true }) });
      const confirmBounds = await pendingAppointment.getByRole('button', { name: 'Confirmă', exact: true }).boundingBox();
      expect(confirmBounds?.height).toBeGreaterThanOrEqual(44);
      await captureThemes(page, pendingAppointment, 'doctor', testInfo);

      const appointment = page.getByRole('listitem').filter({ has: page.getByText('Confirmată', { exact: true }) });
      await appointment.getByRole('button', { name: 'Notițe consultație', exact: true }).click();
      const diagnosis = 'Consultație de verificare — istoric';
      const privateNote = 'Această notiță clinică este privată.';
      const recommendations = `Păstrează documentele consultației.\n\nRevino la data discutată cu medicul.\nhttps://example.test/${'document'.repeat(40)}`;
      await appointment.getByLabel('Diagnostic', { exact: true }).fill(diagnosis);
      await appointment.getByLabel('Notițe clinice (doar pentru medic)').fill(privateNote);
      await appointment.getByLabel('Recomandări pentru pacient').fill(recommendations);
      await appointment.getByRole('button', { name: 'Salvează notițele' }).click();
      await expect(page.getByRole('status')).toHaveText('Notițele consultației pentru Sarah Connor au fost salvate.');

      // Use SPA navigation so the existing in-memory mock keeps the saved consultation.
      await page.getByRole('button', { name: 'Deconectare' }).click();
      await signIn(page, 'patient');
      await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Programările Mele', exact: true }).click();
      await page.getByRole('button', { name: /Istoric & Anulate/ }).click();
      const report = page.getByRole('region', { name: 'Recomandări medicale', exact: true }).filter({ hasText: diagnosis });
      await expect(report).toBeVisible();
      expect(await report.locator('p').textContent()).toBe(recommendations);
      await expect(page.getByText(privateNote)).toHaveCount(0);
      await captureThemes(page, report, 'history', testInfo);

      await page.getByRole('button', { name: 'Deconectare' }).click();
      await signIn(page, 'admin');
      await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Panou Admin', exact: true }).click();
      const adminTitleStyle = await page.getByRole('heading', { level: 1 }).evaluate((node) => {
        const style = getComputedStyle(node);
        return { fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight };
      });
      expect(adminTitleStyle).toEqual(doctorTitleStyle);
      const doctor = page.getByRole('listitem').filter({ hasText: 'Dr. Radu Vasilescu' });
      const approveBounds = await doctor.getByRole('button', { name: 'Aprobă Medic' }).boundingBox();
      expect(approveBounds?.height).toBeGreaterThanOrEqual(44);
      await captureThemes(page, doctor, 'admin', testInfo);
      await doctor.getByRole('button', { name: 'Aprobă Medic' }).click();
      await expect(doctor.getByText('Aprobat', { exact: true })).toBeVisible();
      await doctor.getByRole('button', { name: 'Suspendă' }).click();
      await expect(doctor.getByText('Suspendat', { exact: true })).toBeVisible();
      await expect(page.getByRole('status')).toHaveText('Medicul a fost suspendat.');
    });
  });
}
