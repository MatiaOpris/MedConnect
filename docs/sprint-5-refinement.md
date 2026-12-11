# Refinement Sprint 5: Împărțire Taskuri, Estimări și Integrare Triaj AI în UI (#36)

**Proiect:** MedConnect  
**Sprint:** Sprint 4 ➔ Pregătire și planificare Sprint 5  
**Responsabil:** Matia Opriș (PM / Scrum Master)  
**Obiectiv Sprint 5:** „Funcționalități complete de produs: AI real (triaj + rezumat), GDPR, resetare parolă, panou admin și finalizare profile medici.”

---

## 1. Context și Stadiu la Intrarea în Sprint 5

După stabilizarea fluxului clinic de bază (S1–S4: autentificare, căutare medici, disponibilitate, programări fără suprapuneri, videoconsultații, notițe și anulare/reprogramare cu emailuri), Sprintul 5 aduce aplicația la nivelul complet de MVP demonstrabil:
- **Triaj AI integrat complet în UI** (`/ai-triage` accesibil din header, pagina principală și dashboard pacient, validare Zod partajată, afișare disclaimer oficial `#119`, link direct către `/search?specialtyId=...` și suport mock MSW + E2E Playwright).
- **Integrare LLM reală** în backend pentru triaj (`#177`) și rezumatul consultației (`#179`), cu anonimizare PII și fallback sigur.
- **GDPR & securitate cont:** export date, ștergere/anonimizare cont, resetare parolă (`#37`, `#70`).
- **Administrare și configurare completă medici:** panou admin aprobare/specialități (`#15`, `#110`), formular complet înregistrare și editare profil medic (`#136`, `#188`), pauze/concedii (`#98`).

---

## 2. Backlog Rafinat și Estimat pentru Sprint 5

| Issue | Task / Livrabil | Estimare (SP) | Zona | Responsabil | Dependențe |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **#177** | Backend Triaj AI: integrare LLM real (prompt anonimizat) + validare strictă specialități DB + fallback | 3 (L) | Backend / AI | Matia Opriș | `#118`, `#119` |
| **#179** | Integrare LLM pentru generare rezumat consultație pe înțelesul pacientului (fără PII) | 2 (M) | Backend / AI | Matia Opriș | `#180` |
| **#180** | Persistență `aiSummary` pe `ConsultationNote` și autorizare `POST /api/ai/summarize` (medic/pacient) | 3 (L) | Backend | Marchiș Patrick | `#30` |
| **#181** | UI buton generare / previzualizare rezumat AI în notițele medicului | 2 (M) | Frontend | Hațegan Dragoș | `#180`, `#32` |
| **#182** | UI afișare rezumat AI și diagnostic în istoricul programărilor pacientului | 2 (M) | Frontend | Isac Dragoș | `#180`, `#24` |
| **#37** | GDPR: consimțământ cu dată, `GET /api/users/me/export` (`#185`) și `DELETE /api/users/me` (`#186`) | 3 (L) | Backend | Măluțan David | Auth / Users |
| **#70** | Flux complet resetare parolă (`forgot-password` / `reset-password` cu token SHA-256 și rate limit) | 2 (M) | Backend | Măluțan David | Email service |
| **#98** | Pauze și concedii medic (model DB, CRUD, excludere din sloturile libere) | 3 (L) | Backend | Bene Fineas | `#21` |
| **#134** | CRUD complet specialități medicale (admin) | 2 (M) | Backend | Bene Fineas | `#10` |
| **#15 & #110** | UI panou admin (aprobare/suspendare medici, gestionare specialități) + protejare rute admin | 3 (L) | Frontend | Hațegan Dragoș | `#10`, `#134` |
| **#136 & #188** | UI formular înregistrare medic și editare profil medic (specialitate, clinică, experiență, tarif) | 3 (L) | Frontend | Isac Dragoș | `#95`, `#96` |
| **#116** | Test QA automat: medicul neaprobat nu apare în căutare | 1 (S) | QA | Oara Dragoș | `#10`, `#99` |

**Total efort Sprint 5 estimat:** **29 story points** (încadrat în capacitatea echipei cu buffer de 15% pentru code review și fixuri de integrare).

---

## 3. Verificare Integrare Completă Triaj AI în UI

- **Navigare și descoperire:** ruta `/ai-triage` este expusă în `Header.tsx`, în secțiunea hero din `App.tsx` și în `DashboardPage.tsx`.
- **Validare și UX:** formular cu simptome (min. 10 caractere via `aiTriageSchema`), vârstă opțională și durată în zile, mesaje de eroare diferențiate (`401` neautentificat, `403` rol non-pacient, `500` eroare server).
- **Siguranță și transparență:** banner de avertizare cu `AI_DISCLAIMER` („Sugestie orientativă, nu diagnostic medical...”) vizibil permanent înainte de trimitere și imediat lângă rezultatul AI.
- **Tranziție către programare:** buton CTA `Caută medici de <Specialitate>` legat direct la `/search?specialtyId=<id>` pentru continuitatea fluxului pacientului.
- **Testare:** teste de componentă (`AiTriagePage.test.tsx`), handler MSW (`/api/ai/triage`) și test E2E Playwright (`e2e/ai-triage.spec.ts`).

---

## 4. Ordinea de Tăiere (Cut List) pentru Sprint 5

Dacă apar blocaje la finalul Sprintului 5, se amână în ordine către Sprint 6:
1. Editarea avansată de profil medic (`#136`) — profilul de bază rămâne funcțional din seed și înregistrare.
2. Previzualizarea draft AI în UI-ul medicului (`#181`) — pacientul și medicul pot genera rezumatul din notița salvată.
3. **Nu se taie:** integrarea LLM cu fallback (`#177`, `#179`), GDPR (`#37`), resetarea parolei (`#70`) și aprobarea medicilor de către admin (`#15`).
