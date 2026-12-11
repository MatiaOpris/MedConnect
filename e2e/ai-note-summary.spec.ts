import { expect, test, type Page, type Locator, type TestInfo } from '@playwright/test';

async function signIn(page: Page, role: 'doctor' | 'patient') {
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
  test.describe(`Rezumat AI — ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });
    test('medicul generează, previzualizează și editează înainte de salvare; pacientul vede textul revizuit', async ({ page }, info) => {
      await page.goto('/login'); await page.getByRole('button', { name: 'Sunt de acord' }).click(); await signIn(page, 'doctor');
      await page.getByRole('link').filter({ has: page.getByRole('heading', { name: 'Agenda Programărilor', exact: true }) }).click();
      const current = page.getByRole('listitem').filter({ has: page.getByText('Confirmată', { exact: true }) });
      await current.getByRole('button', { name: 'Notițe consultație', exact: true }).click();
      const editor = page.getByRole('region', { name: 'Notițe consultație', exact: true }).filter({ has: page.getByLabel('Diagnostic', { exact: true }) });
      const diagnosis = 'Control de verificare';
      const recommendations = 'Păstrează documentele consultației.\nRevino la data discutată cu medicul.';
      const privateNote = 'Informație clinică internă, exclusă din generare.';
      await editor.getByLabel('Diagnostic', { exact: true }).fill(diagnosis);
      await editor.getByLabel('Notițe clinice (doar pentru medic)').fill(privateNote);
      await editor.getByLabel('Recomandări pentru pacient').fill(recommendations);
      let noteSaves = 0;
      page.on('request', (request) => { if (request.method() === 'POST' && /\/appointments\/[^/]+\/notes$/.test(request.url())) noteSaves++; });
      const generation = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/api/ai/summarize'));
      await editor.getByRole('button', { name: 'Generează rezumat pentru pacient', exact: true }).click();
      const request = await generation;
      expect(request.postDataJSON()).toEqual({ appointmentId: 'demo-confirmed', diagnosis, recommendations });
      const preview = editor.getByLabel('Previzualizare rezumat pentru pacient');
      await expect(preview).toHaveValue(new RegExp(diagnosis));
      expect(await preview.inputValue()).not.toContain(privateNote);
      expect(noteSaves).toBe(0); await expect(current.getByText('Confirmată', { exact: true })).toBeVisible();
      const reviewed = 'Rezumat verificat și editat de medic.\nPăstrează documentele consultației și revino la data stabilită.';
      await preview.fill(reviewed);
      await editor.getByRole('button', { name: 'Ascunde notițele', exact: true }).click();
      await current.getByRole('button', { name: 'Notițe consultație', exact: true }).click();
      await expect(preview).toHaveValue(reviewed);
      await captureThemes(page, editor.getByRole('region', { name: 'Rezumat pentru pacient (AI)', exact: true }), 'ai-preview', info);
      await editor.getByRole('button', { name: 'Salvează notițele', exact: true }).click();
      await expect(page.getByText('Notițele consultației pentru Sarah Connor au fost salvate.')).toBeVisible();
      expect(noteSaves).toBe(1); await expect(preview).toHaveValue(reviewed);

      // Keep navigation within the SPA to retain the in-memory appointment mock.
      await page.getByRole('button', { name: 'Deconectare' }).click(); await signIn(page, 'patient');
      await page.getByRole('navigation', { name: 'Navigare principală' }).getByRole('link', { name: 'Programările Mele', exact: true }).click();
      await page.getByRole('button', { name: /Istoric & Anulate/ }).click();
      const patientSummary = page.getByRole('region', { name: 'Rezumat pe înțelesul tău (AI)', exact: true }).filter({ hasText: 'Rezumat verificat și editat de medic.' });
      await expect(patientSummary).toBeVisible(); expect(await patientSummary.locator('p').textContent()).toBe(reviewed);
      await expect(page.getByText(privateNote)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Generează rezumat pentru pacient', exact: true })).toHaveCount(0);
      await captureThemes(page, patientSummary, 'patient-summary', info);
    });
  });
}
