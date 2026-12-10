# S5 — generare și previzualizare rezumat în notițele medicului

## Funcționare

În **Agenda programărilor → Notițe consultație**, pentru o programare confirmată/finalizată care a început:

1. Completează diagnosticul și recomandările.
2. Apasă **Generează rezumat pentru pacient**.
3. Verifică și editează câmpul **Previzualizare rezumat pentru pacient**.
4. Apasă **Salvează notițele** pentru a salva nota și textul revizuit. Abia atunci modificările sunt vizibile pacientului în istoric.

Generarea validează cele două câmpuri publice și folosește `POST /api/ai/summarize` în modul draft:

```json
{
  "appointmentId": "<id-ul programării>",
  "diagnosis": "...",
  "recommendations": "..."
}
```

Nu se trimit notițele clinice private sau datele de identificare ale pacientului. Răspunsul trebuie să corespundă programării și să aibă `persisted: false`. Nu este folosit modul endpointului care generează și salvează direct din nota existentă.

Rezumatul revizuit este trimis ca `aiSummary` către `POST /api/appointments/:id/notes`. Este opțional și are maximum 2000 de caractere. Poate fi eliminat sau golit înainte de salvare. Un rezumat generat prea lung este afișat cu eroare și poate fi scurtat manual; nu este trunchiat automat.

Un rezumat salvat este încărcat la redeschiderea notei și se păstrează la modificarea exclusiv a notițelor private. Modificarea diagnosticului sau recomandărilor îl elimină din draft cu un mesaj de regenerare, pentru a nu salva un text învechit. Eliminarea din draft nu modifică nota de pe server până la salvare.

În timpul generării, câmpurile și salvarea sunt blocate pentru a preveni răspunsurile învechite și cererile duplicate. La eroare se păstrează nota și previzualizarea existentă, cu posibilitate de reîncercare. Cererea este anulată dacă editorul este demontat.

## Verificări

```powershell
npm run test --workspace=@medconnect/web
npm run lint
npm run type-check --workspace=@medconnect/web
npm run build:web
npm run test:e2e -- e2e/ai-note-summary.spec.ts e2e/doctor-admin-workflows.spec.ts --project=chromium
```

Testele de componentă verifică generarea fără salvare, corpul cererii fără date private, editarea și salvarea, păstrarea rezumatului existent, eliminarea și invalidarea la schimbarea sursei, erorile/reîncercarea, limitele de lungime, cererile duplicate și răspunsurile necorespunzătoare programării.

E2E verifică desktop și mobil în ambele teme, inclusiv citirea de către pacient a textului editat și lipsa notițelor private. Capturile sunt în `test-results/`.

## Pe mediul de test cu API real

- [ ] Generează dintr-o notă încă nesalvată; programarea și nota nu se modifică până la salvare.
- [ ] Editează rezumatul, salvează și reîncarcă nota; textul revizuit persistă.
- [ ] Pacientul vede în istoric rezumatul revizuit și nu vede notițele private.
- [ ] Schimbarea diagnosticului/recomandărilor invalidează rezumatul vechi; schimbarea notițelor private îl păstrează.
- [ ] Erorile de generare păstrează draftul și permit reîncercarea.
- [ ] Fluxul este utilizabil pe mobil și desktop, în mod luminos și întunecat.

Implementarea este frontend-only și folosește API-ul existent. Generatorul/modelul din backend nu este modificat. MSW simulează același contract pentru verificările locale; notițele mock sunt în memoria paginii. PR-ul, review-ul, CI-ul de pe GitHub și verificarea pe mediul de test rămân pași separați.
