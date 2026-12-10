# Reimplementare frontend: notițe, admin, pauze și concedii

Modificările sunt în frontend, mock-uri și teste. Nu adaugă endpointuri, migrații sau modificări în backend. Problema duplicată pentru pauze/concedii este implementată o singură dată.

## #32 — notițe în contextul programării

În **Agenda programărilor**, medicul deschide editorul din cardul unei consultații confirmate/finalizate care a început. Editorul folosește `GET` și `POST /api/appointments/:id/notes` pentru citire, creare și editare. Salvarea marchează consultația ca finalizată, conform API-ului existent.

Diagnosticul și recomandările sunt pentru pacient; notițele clinice sunt private. Un draft se păstrează la închiderea/redeschiderea panoului și la eșecul salvării. Cererile de salvare duplicate sunt blocate. Rezumatul AI poate fi generat, previzualizat și editat înainte de salvare; schimbarea diagnosticului sau recomandărilor elimină rezumatul vechi din draft, cu mesaj explicit. Editarea exclusiv a notițelor private păstrează rezumatul.

Controalele existente pentru dosarul medical, confirmare/refuz, anulare, reprogramare și videoconsultație rămân în carduri.

## Acces admin și gestionarea medicilor

Toate rutele `/admin` și `/admin/*` sunt protejate în router. Se așteaptă restaurarea sesiunii înainte de verificarea rolului. Vizitatorii ajung la autentificare; celelalte roluri ajung la dashboard. Navigarea afișează „Panou Admin” doar administratorului.

Lista reutilizabilă din `/admin` și dashboard combină:

- `GET /api/admin/pending-doctors` pentru cereri;
- `GET /api/doctors/search?limit=50&page=…` pentru toți medicii aprobați, inclusiv paginile următoare.

Acțiunile folosesc `PATCH /api/admin/doctors/:id/status`, cu `APPROVED` sau `SUSPENDED`. Starea se schimbă după răspunsul API; toate acțiunile sunt blocate în timpul cererii. O suspendare făcută în panoul deschis rămâne vizibilă și poate fi anulată prin reaprobare. Indicatorii dashboard-ului sunt reîncărcați după acțiune, fără valori demonstrative în caz de eroare.

**Limitare a API-ului actual:** nu există listă de medici deja suspendați. Aceștia nu pot fi descoperiți prin endpointurile de listare existente. După reîncărcare, lista conține din nou cererile și medicii aprobați. O listă completă de suspendări ar necesita un endpoint suplimentar al echipei backend. Frontend-ul nu inventează date sau rute pentru aceasta.

## Pauze și concedii

Secțiunea este în **Program de lucru** (`/schedule`) și folosește API-urile reale existente:

| Resursă | Listare/adăugare | Ștergere |
| --- | --- | --- |
| Pauze | `GET` / `POST /api/doctors/me/breaks` | `DELETE /api/doctors/me/breaks/:id` |
| Concedii | `GET` / `POST /api/doctors/me/leaves` | `DELETE /api/doctors/me/leaves/:id` |

Se folosesc schemele comune `breakInputSchema` și `leaveInputSchema`. Pauzele au zi și ore locale în pași de 5 minute. Concediul include prima și ultima zi; motivul este opțional. Sunt respinse intervalele invalide, suprapunerile și concediile cu ultima zi în trecut. Pauzele adiacente sunt permise; concediile care au o zi comună se suprapun.

Ștergerea cere confirmare contextuală. „Păstrează” sau Escape anulează operația. Listele și câmpurile se păstrează la eșec pentru reîncercare. Programul săptămânal se salvează separat.

În modul MSW, pauzele/concediile sunt salvate separat pentru fiecare medic în browser și persistă după reload. Notițele și stările medicilor folosesc mock-ul existent în memorie și se resetează la reload complet. Pentru persistență pe server și blocarea disponibilității se verifică API-ul real.

## Verificări

```powershell
npm run test --workspace=@medconnect/web
npm run lint
npm run type-check --workspace=@medconnect/web
npm run build:web
npm run test:e2e -- e2e/doctor-admin-workflows.spec.ts e2e/weekly-schedule.spec.ts --project=chromium
```

E2E verifică desktop și mobil, cu capturi în ambele teme în `test-results/`. Testele includ salvarea/editarea notițelor și vizibilitatea recomandărilor pacientului, lipsa notițelor private, persistența pauzelor/concediilor, anularea și confirmarea ștergerii, acțiuni admin și redirecționări pentru roluri neautorizate. Testele de componentă acoperă validarea, erorile/reîncercarea, izolarea datelor și prevenirea cererilor duplicate.

### Pe mediul de test, după publicare

- [ ] Medicul adaugă și editează notițe într-o programare; pacientul vede doar câmpurile publice.
- [ ] Dosarul medical, confirmarea/refuzul, anularea și reprogramarea existente funcționează.
- [ ] Vizitatorii, pacienții și medicii sunt redirecționați din rutele admin, inclusiv prin URL direct.
- [ ] Adminul aprobă o cerere și suspendă un medic aprobat; starea și feedback-ul se actualizează.
- [ ] Medicul adaugă pauze și concedii; datele persistă după reload cu API real. Disponibilitatea respectă intervalele prin implementarea backend existentă.
- [ ] Ștergerea cere confirmare; anularea nu trimite cerere de ștergere.
- [ ] Fluxurile arată corect pe mobil și desktop, în ambele teme.

PR-ul, review-ul colegului, CI-ul de pe GitHub și verificarea pe mediul de test rămân pași separați. Verificarea locală cu mock nu echivalează cu testarea pe Render.
