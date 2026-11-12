# Workshop de Backlog cu Echipa – Aliniere și Cale Critică (#89)

**Proiect:** MedConnect – Platformă de Programări Medicale și Telemedicină  
**Sprint:** Sprint 1 (Fundație)  
**Responsabil:** Matia Opris (PM / Scrum Master)  
**Participanți:** Toată echipa (Măluțan, Marchiș, Bene, Tătar, Hațegan, Isac, Bochiș, Oara, Matia)  
**Data:** Ziua 1 (Z1) – Sesiune Kickoff și Backlog Refinement  

---

## 1. Obiectivele Workshop-ului

1. **Alinierea pe viziunea produsului:** MedConnect rezolvă problema accesului rapid la asistență medicală prin programări online fără suprapuneri și telemedicină directă în browser.
2. **Definirea scopului pentru Primul Demo (MVP în 5 zile):** Livrarea unui flux clinic complet funcțional cap-coadă (S1–S3), constând în:
   - Înregistrare și autentificare securizată cu roluri (Pacient, Medic).
   - Căutare medici după specialitate, nume și oraș, cu vizualizarea profilului complet.
   - Calculul intervalelor disponibile din programul săptămânal al medicului.
   - Crearea unei programări fără suprapuneri (garantată de constrângerea PostgreSQL GiST).
   - Confirmarea programării de către medic și notificare email.
   - Videoconsultație 1:1 securizată integrată în platformă (Daily.co WebRTC).
   - Salvarea diagnosticului, a notițelor clinice și a recomandărilor vizibile pacientului.
3. **Stabilirea regulilor de colaborare și independență între echipe:** Separarea pe două squad-uri cu interfețe bine definite (contract OpenAPI și mock MSW).

---

## 2. Structura Echipei și Responsabilități

| Persoană | Squad | Rol principal | Responsabilitate cheie în S1–S3 |
| :--- | :--- | :--- | :--- |
| **Matia Opris** | Ambele | PM / Scrum Master | Organizare backlog, calendar 5 zile, ritualuri, scenariu & regie Demo #1 |
| **Măluțan** | Squad A | Backend Engineer | Monorepo setup, CI/CD, Guard roluri, Constrângere DB programări, Seed istoric |
| **Marchiș** | Squad A | Backend Engineer | Auth (tabele, înregistrare hash, login cookie JWT), Agendă medic, Notițe consultație |
| **Bene** | Squad B | Backend Engineer | Docker local, Contract OpenAPI, Specialități, Serviciu email, Confirmare programări |
| **Tătar** | Squad A | Frontend Engineer | Layout general, Ecrane Auth (Login/Register), Căutare medici, Calendar rezervare |
| **Hațegan** | Squad B | Frontend Engineer | Variabile CSS, Design tokens, Agendă săptămânală, UI Medic (confirmare, notițe) |
| **Isac** | Squad B | Frontend / Video | Tailwind & shadcn/ui, GDPR UI, Profil medic, Istoric pacient, UI intrare video |
| **Bochiș** | Squad B | Telemedicină / Video | Spike furnizori video, Provider Daily.co, Camere unice per programare |
| **Oara** | Ambele | QA / Testing | Framework teste (Playwright, Jest), DoD, Securitate, Teste auth, Test concurență sloturi |

---

## 3. Calea Critică pentru Demo #1 (S1 – S3)

Echipa a identificat și mapat succesiunea strictă a dependențelor critice:

```mermaid
flowchart TD
    subgraph S1 ["Sprint 1: Fundație"]
        M61["#61: Tabele Users & Roluri (Marchiș)"] --> M62["#62: Endpoint Înregistrare (Marchiș)"]
        M62 --> M63["#63: Endpoint Login JWT Cookie (Marchiș)"]
        M63 --> M64["#64: Roles Guard & 403 (Măluțan)"]
        M77["#77: Setup Tailwind & shadcn (Isac)"] --> M78["#78: Layout General & Navigare (Tătar)"]
        M78 --> M72["#72 & #73: Ecrane Login/Register (Tătar)"]
        NOU1["NOU-2: Contract OpenAPI + Mock (Bene)"] -.->|Permite lucru paralel| M72
    end

    subgraph S2 ["Sprint 2: Medici & Agendă"]
        M95["#95: CRUD Profil Medic (Bene)"] --> M97["#97: Agendă Program Săptămânal (Marchiș)"]
        M97 --> M101["#101: Tipuri Consultații & Durate (Măluțan)"]
        M101 --> M21["#21: Calcul Intervale Libere/Ocupate (Bene)"]
        M68["#68: Tabel Programări + GiST (Măluțan)"]
        M99["#99: Căutare Medici (Măluțan)"] --> M102["#102: Pagină Căutare (Tătar)"]
        M104["#104: Pagină Profil Medic (Isac)"]
    end

    subgraph S3 ["Sprint 3: Flux Clinic Complet"]
        M21 --> M19["#19: Creare Programare fără suprapunere (Măluțan)"]
        M68 --> M19
        M19 --> M20["#20: Confirmare/Refuz Medic (Bene)"]
        M20 --> M69["#69 & #28: Email Confirmare (Bene)"]
        M19 --> M113["#113 & #25: Cameră Video per Programare (Bochiș)"]
        M20 --> M25["#25: Conectare Video în Programare (Bochiș)"]
        M25 --> M30["#30: Notițe Consultație & Recomandări (Marchiș)"]
        M30 --> M24["#24: Istoric Programări Pacient (Isac)"]
    end

    M64 --> S2
    S2 --> S3
```

---

## 4. Reguli de Aur Stabilite în Workshop

1. **Regula Dependenței Secvențiale:** Nimeni nu preia un task din sprintul viitor dacă sprintul curent are taskuri nerezolvate. S1 alimentează S2, iar S2 alimentează S3.
2. **Decuplarea Frontend/Backend prin Mock Server:** Pentru ca frontend-ul să nu fie blocat de finalizarea endpoint-urilor backend, contractul `docs/openapi.yaml` și handler-ele MSW din `apps/web/src/mocks/handlers.ts` sunt sursa unică de adevăr.
3. **Tranzacții Atomice și Constrângeri în Baza de Date:** Prevenirea suprapunerilor la programări se face atât logic în API, cât și fizic prin indexul PostgreSQL GiST pe `tsrange(startTime, endTime)`.
4. **Scenariul de Demo guvernează prioritățile:** Orice funcționalitate care nu apare în scriptul video de 5 minute (de exemplu: resetare parolă, administrare conturi admin, recenzii, plăți online) este amânată pentru Sprinturile 4–7.

---

## 5. Concluzii și Acțiuni Imediate

- **Branching Model:** Branch-uri scurte de feature din `main` (`feature/issue-<nr>-<scop>`), verificate prin CI GitHub Actions înainte de merge.
- **Canale de comunicare:** Discuții rapide pe standup și sync direct pe Slack/Discord pentru deblocarea imediată a calei critice.
