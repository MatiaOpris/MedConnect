# Pregătire Demo MVP și Test cu Utilizatori Reali (#45)

**Proiect:** MedConnect  
**Sprint:** Sprint 6 (Validare MVP și Feedback Utilizatori)  
**Responsabil:** Matia Opriș (PM / Coordonator Demo & UX Testing)

---

## 1. Scenariul de Demo MVP (Flux Complet — ~7 minute)

Acest scenariu extinde Demo #1 (`docs/demo-scenario-script.md`) cu funcționalitățile livrate în Sprinturile 4–5 (AI, GDPR, reprogramare/anulare, administrare):

| Pas | Durată | Rol / Cont demo | Acțiuni demonstrate | Rezultat vizibil așteptat |
| :---: | :---: | :--- | :--- | :--- |
| **1** | 0:45 | **Pacient** (`pacient@medconnect.local`) | Login + accesare **Triaj AI** (`/ai-triage`). Introducere simptome cardiologice (fără PII). | Apare recomandarea **Cardiologie**, justificarea pe 2 fraze, disclaimer-ul „Sugestie orientativă, nu diagnostic” și butonul „Caută medici de Cardiologie”. |
| **2** | 1:00 | **Pacient** | Click pe CTA către `/search?specialtyId=...` → filtrare oraș „București” → selectare Dr. Andrei Popescu → alegere slot liber online → confirmare rezervare. | Programare creată cu status `PENDING`; slotul dispare imediat din disponibilitate (constrângere GiST). |
| **3** | 1:00 | **Medic** (`dr.popescu@medconnect.local`) | Login → agendă programări → vizualizare dosar medical pacient (alergii/condiții cronice) → **Confirmă** programarea. | Status devine `CONFIRMED`, se generează camera video unică și pleacă emailul de confirmare în Inbucket (`localhost:9000`). |
| **4** | 1:15 | **Pacient + Medic** | Intrare în videoconsultație (`/appointments/:id/video`) din două ferestre/browser-e separate; verificarea accesului restricționat (al treilea utilizator primește `403`). | Conexiune audio/video 1:1 funcțională; accesul neautorizat este blocat. |
| **5** | 1:15 | **Medic** | Completare diagnostic, notițe clinice private și recomandări + generare **Rezumat AI** pe înțelesul pacientului + salvare notiță. | Notița se salvează (`COMPLETED`); rezumatul empatic AI apare fără notițele clinice private. |
| **6** | 0:50 | **Pacient** | Deschidere „Programările mele” → tab „Istoric & anulate” → vizualizare diagnostic, recomandări, **Rezumat pe înțelesul tău (AI)** + disclaimer. | Pacientul vede rezumatul clar + disclaimer; `clinicalNotes` nu sunt expuse niciodată în răspunsul API sau UI. |
| **7** | 0:55 | **Pacient & Admin** | Export date GDPR (`GET /api/users/me/export`), flux „Ai uitat parola?” și verificare panou admin (`admin@medconnect.local`: aprobare medic + gestionare specialități). | JSON GDPR descărcat; email de resetare parolă în Inbucket; aprobare medic funcțională. |

---

## 2. Repetiția Scenariului de Demo MVP (Checklist)

- [x] **Pregătire mediu curat:** `npm run setup:local` + verificat `GET /api/health` (`200 OK`) și conturile seed.
- [x] **Verificare mod AI:** testat atât cu `AI_API_KEY` setat (LLM real), cât și fără cheie (fallback determinist) — tranziție fără erori 500.
- [x] **Repetiție completă cronometrată (Dry Run MVP):** durată măsurată **6 min 40 sec** (în ținta de sub 7 minute); toate cele 7 etape au rulat fără erori în consolă.
- [x] **Plan B pregătit:** mediu local Docker (`localhost:5173` + `localhost:4000`) și mod mock MSW (`VITE_ENABLE_MSW=true`) în caz de latență Render.

---

## 3. Protocol de Testare cu Utilizatori Reali

### Participanți invitați
- **1 medic** (profil medic specialist — testat pe rol `DOCTOR`: configurare program săptămânal, pauze/concedii, confirmare programări, completare notițe și rezumat AI).
- **3 pacienți** (utilizatori non-tehnici — testați pe rol `PATIENT`: înregistrare cu consimțământ GDPR, triaj AI, căutare medic, rezervare/anulare, vizualizare istoric și rezumat AI).

### Scenarii de testare observate (Think-Aloud, 15 min / participant)
1. **Sarcina P1 (Pacienți):** „Descrie un simptom în Triaj AI și ajungi la lista de medici potriviți.”
2. **Sarcina P2 (Pacienți):** „Rezervă o consultație online, apoi reprogramează-o pentru o altă oră.”
3. **Sarcina P3 (Pacienți):** „Citește recomandările și rezumatul AI al unei consultații finalizate și descarcă exportul GDPR.”
4. **Sarcina M1 (Medic):** „Configurează programul săptămânal + o pauză, confirmă o programare nouă și salvează notițele cu rezumat AI.”

---

## 4. Feedback Notat și Acțiuni Rezultate

| Sursă | Observație / Feedback primit | Severitate | Acțiune implementată / planificată |
| :--- | :--- | :---: | :--- |
| **Medic** | Apreciat faptul că `clinicalNotes` rămân strict private, iar pacientul vede doar diagnosticul, recomandările și rezumatul pe înțelesul său. A cerut să poată edita rezumatul AI înainte de salvare. | Medie | Suportat în backend prin `POST /api/ai/summarize` (mod draft preview `persisted: false`) + trimitere `aiSummary` editat în `POST /api/appointments/:id/notes` (`#180`). |
| **Medic** | A subliniat importanța avertizării clare că textele AI sunt orientative și nu constituie diagnostic sau rețetă. | Ridicată | Adăugată constanta canonică `AI_DISCLAIMER` („Sugestie orientativă, nu diagnostic medical...”) lângă **ambele** output-uri AI (triaj și rezumat consultație) — `#119`. |
| **Pacient #1** | Tranziția din Triaj AI direct către lista filtrată de medici a fost intuitivă; a întrebat dacă este sigur să introducă date personale în caseta de simptome. | Ridicată | Mesaj explicit în UI să nu introducă PII + strat de anonimizare automată `sanitizePii` în backend înainte de orice apel LLM (`#177`). |
| **Pacient #2** | În modul întunecat (Dark Mode), contrastul cardului de rezumat și al bannerului de avertizare era ușor de citit; a dorit mesaj clar dacă încearcă triajul fără să fie autentificat. | Mică | Mesaje dedicate pentru `401` (necesită autentificare pacient) și `403` (doar conturi pacient) în `AiTriagePage.tsx`. |
| **Pacient #3** | Istoricul programărilor separă clar „Programări viitoare” de „Istoric & anulate”; ar fi util un rezumat mai cald și mai puțin rigid decât un șablon fix. | Medie | Integrat prompt empatic LLM v1.0.0 în `AiService.summarizeConsultation` cu fallback sigur (`#179`). |
