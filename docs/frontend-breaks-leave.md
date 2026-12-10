# Pauze și concedii — frontend

Implementarea este în pagina **Program de lucru** (`/schedule`), accesibilă medicilor. Nu modifică backend-ul, schema bazei de date sau programările existente.

## Funcționalitate

- Pauze săptămânale: zi, oră de început și oră de final, în fusul Europe/Bucharest, în pași de 5 minute.
- Concedii: prima și ultima zi, inclusiv; aceeași dată pentru un concediu de o zi.
- Liste sortate, adăugare și ștergere cu confirmare contextuală. „Păstrează” sau Escape anulează ștergerea.
- Intervalele invalide sau suprapuse sunt respinse, cu mesaje lângă câmpuri. Pauzele adiacente sunt permise; concediile care au o zi comună se suprapun.
- La eșec, datele introduse și intervalele salvate rămân disponibile pentru reîncercare. Acțiunile sunt blocate cât timp se salvează sau se șterge.
- MSW salvează separat pentru fiecare medic, în datele mock din browser; reîncărcarea paginii păstrează intervalele. Ștergerea datelor browserului le elimină. Nu există sincronizare între dispozitive.

**Limitare:** aceste intervale nu blochează disponibilitatea sau rezervările. Pagina afișează această limitare. Când `VITE_ENABLE_MSW=false`, secțiunea afișează că funcția nu este disponibilă, fără a apela rute inexistente.

## Rulare și verificare

Pornește frontend-ul cu `VITE_ENABLE_MSW=true` în `apps/web/.env.local`, apoi `npm run dev:web`. Cont demo: `doctor@medconnect.org` / `ValidPassword123`. Deschide „Program de lucru”. Nu este necesar un backend sau PostgreSQL.

```powershell
npm run test --workspace=@medconnect/web
npm run type-check --workspace=@medconnect/web
npm run lint
npm run build:web
npm run test:e2e -- e2e/schedule-exceptions.spec.ts --project=chromium
```

Teste: adăugare și persistență, confirmare/anulare/Escape, date și ore invalide, suprapuneri, erori și reîncercare, prevenirea cererilor duplicate, acces pe roluri și izolare între medici. E2E verifică fluxul pe desktop și mobil, cu ambele teme.

PR-ul, review-ul unui coleg, CI-ul de pe GitHub și verificarea pe mediul de test rămân pași separați. Verificarea locală cu mock nu echivalează cu testarea pe Render.

## Contract propus pentru integrarea ulterioară

Aceste rute sunt implementate **doar de MSW**, în `apps/web/src/mocks/handlers.ts`. Clientul este separat în `scheduleExceptionsApi.ts`. Nu sunt rute existente în API-ul NestJS.

| Metodă | Rută | Răspuns |
| --- | --- | --- |
| GET | `/api/doctors/me/schedule-exceptions` | `200`, lista intervalelor medicului autentificat |
| POST | `/api/doctors/me/schedule-exceptions` | `201`, obiectul creat cu `id` |
| DELETE | `/api/doctors/me/schedule-exceptions/:id` | `200`, `{ "id": "..." }` |

Pauză: `{ "kind": "BREAK", "dayOfWeek": "MONDAY", "startTime": "12:00", "endTime": "13:00" }`.

Concediu: `{ "kind": "LEAVE", "startDate": "2027-01-14", "endDate": "2027-01-16" }`.

Erori mock: `400` date invalide, `401` neautentificat, `403` alt rol, `404` interval inexistent sau al altui medic, `409` suprapunere, `503` stocare indisponibilă. Corp: `{ "message": "..." }`.

Backend-ul va trebui să implementeze stocarea, autorizarea, validarea și blocarea intervalelor atât în disponibilitate, cât și la crearea sau reprogramarea consultațiilor. După integrare, se poate elimina restricția de mod demonstrativ din `ScheduleExceptionsPanel.tsx`.
