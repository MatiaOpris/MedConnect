# Strategia de testare MedConnect

> Responsabil QA: Oara · Issue-uri: #8, #85, #86 · Ultima actualizare: Sprint 1

Un document scurt: **ce** testăm, **cu ce** unelte, **cine** răspunde și **ce nu** testăm încă.
Orice task intră în „Done” doar dacă respectă [Definition of Done](definition-of-done.md).

## 1. Piramida de teste

| Nivel | Ce verifică | Unelte | Unde stau testele | Cine le scrie |
| :--- | :--- | :--- | :--- | :--- |
| **Unit (backend)** | Servicii, validări Zod, guard-uri, utilitare; fără DB, fără rețea | Jest + ts-jest, `@nestjs/testing` | `apps/api/src/**/*.spec.ts`, lângă cod | Autorul codului |
| **API / integrare** | Endpointuri HTTP pe PostgreSQL real: coduri de status, cookie, roluri, constrângeri DB | Jest + Supertest + Prisma | `apps/api/src/**/*.integration.spec.ts` | Autorul codului; QA adaugă cazurile limită |
| **Unit / componente (frontend)** | Componente, formulare, hook-uri; API-ul e simulat cu MSW | Vitest + Testing Library + MSW | `apps/web/src/**/*.test.tsx` | Autorul codului |
| **E2E** | Fluxurile din demo, în browser real | Playwright | `e2e/*.spec.ts` (în rădăcină) | QA (Oara), cu ajutorul autorului ecranului |
| **Accesibilitate** | Etichete, focus, navigare cu tastatura, contrast, mod întunecat | Verificare manuală + `@axe-core/playwright` (din S4, #35) | `e2e/a11y.spec.ts` | QA + echipa de frontend |
| **Manual / explorator** | Video pe mobil, emailuri (Inbucket), demo | Checklist în PR | Descrierea PR-ului | Autorul + reviewer |

Regula: cât mai multe teste jos (unit), puține și stabile sus (E2E). Un E2E acoperă un flux de business, nu fiecare validare de câmp.

## 2. Cum rulez testele

Pregătire, o singură dată: `npm run setup:local` (pornește Docker, DB, schema și seed).

| Comandă | Ce rulează |
| :--- | :--- |
| `npm test` | Toate testele unit din toate workspace-urile (testele cu DB sunt sărite) |
| `RUN_DB_TESTS=1 npm test --workspace=@medconnect/api` | Și testele de integrare pe PostgreSQL local (`npm run docker:up` înainte) |
| `npm run test --workspace=@medconnect/web` | Doar testele frontend (Vitest) |
| `npm run test:e2e` | E2E Playwright; pornește singur Vite cu MSW, nu are nevoie de backend |
| `npm run test:e2e:ui` | E2E în modul interactiv (bun pentru scris și depanat teste) |
| `E2E_BASE_URL=https://<mediu> npm run test:e2e` | E2E pe un mediu deja pornit (local cu API real sau mediul de test) |

Prima dată pe un calculator nou: `npx playwright install chromium webkit`.

Fluxul de intrare în videoconsultație se poate verifica cu `npm run test:e2e -- --project=mobile-chrome --project=mobile-webkit`. Testele emulează telefoane și folosesc API-ul mock. Pentru o verificare completă, testează pe Chrome Android și Safari iOS cu aplicația servită prin HTTPS, o programare online confirmată aflată în intervalul curent și Daily configurat. Intră cu pacientul și medicul, verifică permisiunile pentru cameră și microfon, apoi ieși și reintră în apel.

Lista testelor manuale pentru accesul în camera video: [manual-tests/video-access.md](manual-tests/video-access.md).

Lista testelor manuale pentru accesul medicului la dosarul pacientului: [manual-tests/patient-record-access.md](manual-tests/patient-record-access.md).

Fluxurile din #26:

- concurență (API + PostgreSQL): `RUN_DB_TESTS=1 npm test --workspace=@medconnect/api -- appointments.concurrency`. Mai mulți pacienți cer simultan același slot: exact un 201, restul 409, o singură programare activă;
- E2E cu MSW: `npm run test:e2e -- booking-flow`. Căutare medic → rezervare la cabinet → confirmare de către medic → pacientul vede programarea confirmată. Nu trece prin backend-ul real.

În Windows PowerShell variabilele se setează așa: `$env:RUN_DB_TESTS='1'; npm test --workspace=@medconnect/api`.

## 3. Ce rulează în CI

Workflow-ul [`ci.yml`](../.github/workflows/ci.yml) rulează la fiecare PR spre `main`:

1. **Lint & Type-Check**
2. **Unit & Integration** cu un PostgreSQL 16 real (`CI=true` activează testele cu DB)
3. **Build** web + API
4. **E2E (Playwright)** pe frontend cu MSW; la eșec se încarcă raportul și trace-ul ca artifact
5. **CI status**: check-ul obligatoriu pentru merge; e roșu dacă oricare dintre cele de mai sus pică

Un PR nu se face merge cu CI roșu. Un test instabil („flaky”) nu se dezactivează în tăcere: se repară sau se marchează `test.fixme` cu un issue legat.

## 4. Convenții

- **Nume de fișiere:** `*.spec.ts` (API), `*.integration.spec.ts` (API + DB), `*.test.tsx` (web), `e2e/*.spec.ts` (Playwright).
- **Testele cu DB** folosesc garda existentă: `const describeDb = process.env.CI || process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;`
- **Date de test izolate:** fiecare test își creează datele cu un sufix unic (`randomUUID()`) și le șterge în `afterAll`. Emailuri pe domeniul `@test.invalid`. Nu ne bazăm pe datele din seed în testele de integrare.
- **Fără secrete reale** în teste; doar valori de test.
- **E2E:** selectori după rol și etichetă (`getByRole`, `getByLabel`), nu după clase CSS. Folosiți `data-testid` doar unde nu există altă variantă.
- **Un bug găsit = un test** care îl reproduce, adăugat în același PR cu fix-ul.

## 5. Ce testăm pe fiecare sprint (S1–S3)

| Sprint | Ce trebuie acoperit | Issue |
| :--- | :--- | :--- |
| S1 | Framework-uri configurate, câte un test de exemplu pe fiecare nivel, rulare în CI | #86 |
| S2 | Înregistrare și login (date valide și invalide, cookie `httpOnly`, mesaje de eroare) | #114 |
| S2 | Acces pe roluri: matrice pacient / medic / admin / anonim × endpointuri protejate (401 / 403 / 2xx) | #115 |
| S3 | **Concurență:** 2 pacienți rezervă simultan același slot → exact un 201, un 409 și o singură programare în DB | #26 |
| S3 | **E2E flux demo:** caută medic → rezervă → medicul confirmă → pacientul vede programarea confirmată | #26 |
| S5 | Medicul neaprobat nu apare în căutare | #116 |

## 6. Ce NU testăm acum (intenționat)

- Aplicațiile desktop (Tauri / Electron): doar împachetează frontend-ul web, deja testat.
- Furnizorul video (Daily) în E2E automat: testat prin interfața `VideoProvider` cu mock; apelul real e testat manual.
- Trimiterea reală de emailuri: verificată manual în Inbucket (`http://localhost:9000`).
- Teste de performanță și de încărcare: după MVP (S7).
- Pragul minim de acoperire (coverage): îl măsurăm (`npm run test:cov`), dar nu blocăm CI-ul pe un procent.

## 7. Raportarea bug-urilor

Issue cu eticheta `bug` care conține: pașii de reproducere, rezultatul așteptat vs. cel obținut, mediul (local / test, browser), captură de ecran sau trace Playwright. Bug-urile de securitate (vezi [checklistul](security-checklist.md)) se marchează prioritare.
