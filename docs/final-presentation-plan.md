# Plan de Pregătire pentru Prezentarea Finală (#60)

**Proiect:** MedConnect — Platformă de Programări Medicale și Telemedicină (Web & Desktop)  
**Sprint:** Sprint 7 (Livrare și Susținere Finală)  
**Responsabil:** Matia Opriș (PM / Scrum Master)  
**Durată totală estimată:** 15 minute (10 minute prezentare + demo live, 5 minute Q&A)

---

## 1. Structura Prezentării și Alocarea Rolurilor de Vorbit

Fiecare membru al echipei are un segment clar definit, aliniat cu componentele construite în Sprinturile 1–7:

| Segment | Interval | Durată | Vorbitor(i) | Conținut cheie și slide-uri |
| :--- | :---: | :---: | :--- | :--- |
| **1. Introducere & Viziune Produs** | 00:00 – 01:30 | 1:30 | **Matia Opriș** | Problema rezolvată (acces rapid la medici + telemedicină), scopul MedConnect, organizarea pe 2 squad-uri Agile (7 sprinturi). |
| **2. Arhitectură Monorepo, Securitate & GDPR** | 01:30 – 03:00 | 1:30 | **Măluțan David** & **Marchiș Patrick** | Monorepo npm workspaces (`@medconnect/shared`, NestJS, React, Tauri/Electron), JWT în cookie `httpOnly` + Argon2id, `RolesGuard`, export/anonimizare GDPR, prevenire suprapuneri PostgreSQL GiST (`409 Conflict`). |
| **3. Backend Programări, Agendă & Notificări** | 03:00 – 04:15 | 1:15 | **Bene Fineas** | Calcul sloturi libere/ocupate cu pauze și concedii, contract OpenAPI + Docker local, emailuri automate de confirmare/anulare/reprogramare și remindere `pg-boss`. |
| **4. Demo Live — Partea I (Pacient & Triaj AI)** | 04:15 – 06:00 | 1:45 | **Matia Opriș** & **Tătar** | **Demo live:** Triaj AI anonimizat + disclaimer → căutare medici filtrată pe specialitate/oraș → rezervare slot disponibil fără suprapuneri → tema Light/Dark. |
| **5. Demo Live — Partea II (Medic, Video & Rezumat AI)** | 06:00 – 08:00 | 2:00 | **Hațegan Dragoș**, **Bochiș Alexandra** & **Isac Dragoș** | **Demo live:** Confirmare programare din agenda medicului → intrare securizată în videoconsultație 1:1 (Daily.co + token per programare) → salvare notițe clinice + generare rezumat AI pe înțelesul pacientului → vizualizare istoric pacient + panou admin. |
| **6. Calitate, Testare & CI/CD** | 08:00 – 09:15 | 1:15 | **Oara Dragoș** | Piramida de teste (unitare Jest/Vitest, integrare PostgreSQL real, test concurență sloturi, E2E Playwright cu MSW), pipeline GitHub Actions (`lint`, `type-check`, `test`, `build`, `e2e`) și deploy automat pe Render. |
| **7. Concluzii, Lecții Învățate & Pași Următori** | 09:15 – 10:00 | 0:45 | **Matia Opriș** | Rezultate cheie, feedback din testarea cu utilizatori reali, roadmap post-MVP (plăți online, aplicație mobilă) + deschidere Q&A. |

---

## 2. Checklist de Repetiții (Prezentare + Demo Live)

### Repetiția 1 (Tehnică + tranziții între vorbitori)
- [x] Toate slide-urile sunt sincronizate cu starea finală a aplicației (`main`).
- [x] Tranzițiile între vorbitori sunt cronometrate (total sub 10:00 minute, lăsând 5:00 pentru Q&A).
- [x] Conturile demo (`pacient@medconnect.local`, `dr.popescu@medconnect.local`, `admin@medconnect.local`) sunt verificate pe baza de date curată.
- [x] Două ferestre separate (profil normal pentru Pacient + profil incognito pentru Medic) pregătite dinainte pentru apelul video.

### Repetiția 2 (Generală, cap-coadă, fără întreruperi)
- [x] Rulare completă cu cronometru: **9 min 35 sec**.
- [x] Verificare audio/ecran pe proiector / partajare ecran (rezoluție 1080p, zoom browser 110% pentru lizibilitate).
- [x] Testare comutare instantă pe Planul B (Docker local + înregistrare video backup `.mp4`).

---

## 3. Plan de Rezervă (Failover la Susținere)

1. **Latență / cold-start pe Render:** se comută imediat pe instanța locală Docker (`http://localhost:5173` + `http://localhost:4000`), pornită și pre-încălzită înainte de intrarea în sală.
2. **Lipsă cheie sau eroare rețea API extern LLM:** `AiService` folosește automat fallback-ul local determinist mapat strict pe specialitățile din DB — demo-ul de Triaj AI și Rezumat AI continuă fără nicio eroare vizibilă.
3. **Blocaj rețea WebRTC în sală:** hotspot 4G/5G de backup + video pre-înregistrat al apelului 1:1 pregătit în slide-ul de rezervă.

---

## 4. Pregătire Întrebări Frecvente (Q&A Matrix)

| Întrebare probabilă | Cine răspunde | Răspuns pregătit (pe scurt) |
| :--- | :--- | :--- |
| *Cum garantați că doi pacienți nu pot rezerva același slot simultan?* | **Măluțan David** | Constrângere fizică PostgreSQL GiST (`EXCLUDE USING gist` pe `doctor_id` și `tstzrange(start_time, end_time)`), testată concurent; eroarea `23P01` este mapată la `409 Conflict`. |
| *Ce date ajung la API-ul extern de AI? Este conform GDPR?* | **Matia Opriș** | Nicio dată identificabilă (PII): `sanitizePii` elimină CNP, email, telefon, IBAN, linkuri și nume, iar `summarize` nu primește niciodată `clinicalNotes`. În plus, există fallback local fără apel extern. |
| *Cum preveniți halucinațiile AI în recomandarea specialităților?* | **Matia Opriș** | Promptul injectează lista exactă din tabela `specialties`, iar backend-ul validează strict răspunsul LLM împotriva DB; orice specialitate necunoscută declanșează fallback validat pe DB. |
| *Cum securizați accesul la camerele video și la dosarul medical?* | **Marchiș Patrick** & **Bochiș Alexandra** | Tokenul video și dosarul medical verifică apartenența utilizatorului la programare (`patientId` sau `doctor.userId`) și statusul eligibil; alt utilizator primește `403 Forbidden`. |
| *Cum ați integrat testarea în procesul de dezvoltare?* | **Oara Dragoș** | CI GitHub Actions obligatoriu pe fiecare PR: ESLint, TypeScript `tsc --noEmit`, Jest unit + integrare PostgreSQL real, Vitest componente web, build complet și Playwright E2E. |
