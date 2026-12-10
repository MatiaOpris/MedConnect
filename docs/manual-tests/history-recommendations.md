# Issue #41 — recomandări în istoric și polish medic/admin

## Verificări locale

```powershell
npm run test --workspace=@medconnect/web
npm run lint
npm run type-check --workspace=@medconnect/web
npm run build:web
npm run test:e2e -- e2e/history-recommendations.spec.ts e2e/admin-doctors.spec.ts --project=chromium
```

Testul E2E folosește MSW și verifică desktop (1280 px) și mobil (390 px), în ambele teme. Capturile sunt generate în `test-results/`. Se verifică salvarea recomandărilor de către medic, citirea de către pacient, lipsa notițelor private, lipsa depășirilor orizontale, dimensiunea butoanelor și acțiunile de aprobare/suspendare ale adminului.

## Mediu de test cu API real

- [ ] Medicul deschide o consultație confirmată care a început și salvează diagnosticul, notițele private și recomandări cu mai multe paragrafe.
- [ ] Pacientul acelei consultații deschide **Programările Mele → Istoric & Anulate**. Recomandările și diagnosticul sunt în cardul consultației corecte. Paragrafele se păstrează; textele lungi nu depășesc cardul.
- [ ] Notițele clinice private nu apar în istoricul pacientului.
- [ ] O consultație finalizată fără recomandări afișează mesajul că nu au fost adăugate încă. O anulare fără notițe nu afișează un raport gol.
- [ ] Cu istoricul deschis, medicul actualizează recomandările într-o altă sesiune. Pacientul vede actualizarea la următoarea reîmprospătare (30 secunde), la revenirea în fereastră sau când redeschide istoricul.
- [ ] Dacă reîmprospătarea eșuează, recomandările deja încărcate rămân lizibile, împreună cu eroarea și opțiunea de reîncercare.
- [ ] Agenda medicului și panoul adminului folosesc aceleași dimensiuni pentru titluri, carduri și butoane. Stările au etichete și culori coerente; confirmarea, refuzul, aprobarea și suspendarea păstrează feedback-ul și blocarea acțiunilor în timpul cererii.
- [ ] Verificările vizuale sunt repetate pe mobil și desktop, în mod luminos și întunecat.

## Limite și integrare

Modificările sunt exclusiv frontend. Sunt folosite rutele existente pentru programări și notițe; nu sunt adăugate endpointuri, migrații sau câmpuri API. Istoricul afișează explicit doar diagnosticul și recomandările din nota consultației.

În mock-ul existent, notițele sunt în memorie, în sesiunea paginii. E2E schimbă conturile prin navigarea aplicației, fără reîncărcare completă. Pentru verificarea persistenței după reload sau a sincronizării între sesiuni, folosește API-ul real.

PR-ul, review-ul, CI-ul de pe GitHub și verificarea pe mediul de test rămân de făcut după publicarea modificărilor. Testele locale nu înlocuiesc acești pași.
