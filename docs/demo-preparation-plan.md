# Pregătire Demo #1: Deploy Stabil, Repetiții, Plan B și Livrare Video (.mp4) (#127)

**Proiect:** MedConnect  
**Sprint:** Sprint 3 (Încheiere și Livrare Demo #1)  
**Responsabil:** Matia Opris (PM / Coordonator Demo)  
**Data limită:** Ziua 5 (Z5)  

---

## 1. Calendarul Operațional al Zilei Z5

Ziua a 5-a este dedicată exclusiv stabilizării, verificării și producției materialului video demonstrativ.

```text
 09:00 - 12:00    12:00 FIX         12:00 - 13:00      13:00 - 14:00    14:30 - 15:30    15:30 - 16:30    16:30 - 17:30    18:00
┌───────────────┬─────────────────┬──────────────────┬────────────────┬────────────────┬────────────────┬────────────────┬───────┐
│ Ultimele fixuri│  CODE FREEZE    │ Reset Bază Date  │   DRY RUN 1    │   DRY RUN 2    │  FILMARE OBS   │ Montaj & Audio │ UPLOAD│
│ & verificare  │ Niciun PR nou   │ & Deploy Render  │ Prima repetiție│ Repetiție gen. │ Înregistrare   │ Export H.264   │ .mp4  │
│ teste în CI   │ pe branch main  │ Verificare seed  │ cronometrată   │ fără pauze     │ oficială       │ 1080p sub 5 min│ Final │
└───────────────┴─────────────────┴──────────────────┴────────────────┴────────────────┴────────────────┴────────────────┴───────┘
```

---

## 2. Protocolul de Deploy Stabil (Staging & Producție)

1. **Deploy Principal (Cloud):**
   * Găzduit pe Render conform specificației din `render.yaml` și `docs/deploy-render.md`.
   * Endpoint API: `https://medconnect-api.onrender.com` (cu HTTPS automat).
   * Frontend: SPA servit dinamic sau static prin Render Web Service.
2. **Pregătirea și Resetarea Datelor (Data Seeding):**
   * Înainte de prima repetiție, baza de date PostgreSQL este curățată și adusă la starea inițială reproductibilă:
     ```bash
     # Aplicare migrații la zi
     npm run db:deploy --workspace=@medconnect/api
     
     # Rulare seed de bază (utilizatori, medici, specialități, orare)
     npm run db:seed --workspace=@medconnect/api
     
     # Rulare seed istoric (programări trecute, diagnostice, recomandări)
     npm run db:seed-history --workspace=@medconnect/api
     ```
3. **Verificare Health Check:**
   * Apel la `GET /api/health` ➔ trebuie să returneze `{ status: 'ok', timestamp: ... }` în sub 200ms.

---

## 3. Planul de Repetiții (Dry Runs)

### **Repetiția 1 (Dry Run 1) – Ora 13:00 (60 minute)**
* **Obiectiv:** Validare tehnică și cronometrare pe fiecare cadru din Shot List (`docs/demo-scenario-script.md`).
* **Checklist verificare în Dry Run 1:**
  - [ ] Login cu contul de pacient (Maria Ionescu) funcționează instant.
  - [ ] Căutarea după „Cardiologie” și „București” afișează Dr. Andrei Popescu.
  - [ ] Profilul medicului afișează tariful corect (200 RON) și tipurile de servicii.
  - [ ] Sloturile de disponibilitate din calendar sunt active și selectabile.
  - [ ] Crearea programării se realizează fără erori.
  - [ ] Login în a doua fereastră cu contul medicului (Dr. Andrei Popescu).
  - [ ] Programarea apare în lista de așteptare și poate fi confirmată.
  - [ ] Conexiunea WebRTC în camera Daily.co se stabilește în sub 3 secunde.
  - [ ] Notițele clinice și recomandările salvate de medic apar în contul pacientei.
* **Cronometrare totală:** Dacă durata depășește 4 minute și 45 secunde, se identifică timpii morți (ex: tastare lentă, ezitări) pentru a fi comprimați.

### **Repetiția 2 (Dry Run 2) – Ora 14:30 (45 minute)**
* **Obiectiv:** Simulare identică cu filmarea reală. Fără întreruperi, cu nararea rostită în timp real.
* **Înregistrare de siguranță:** Dry Run 2 este înregistrat local. Dacă la filmarea oficială intervine o problemă neprevăzută, fragmente din Dry Run 2 pot fi folosite ca backup la montaj.

---

## 4. Planul B – Scenarii de Urgență (Failover Protocol)

| Risc Identificat | Probabilitate | Impact | Plan B (Măsură Imediată de Rezervă) |
| :--- | :---: | :---: | :--- |
| **Latență mare sau Cold Start pe Render** | Medie | Mare | **Comutare pe mediul local Docker:** Aplicația pornește instant pe `http://localhost:5173` folosind `docker-compose.yml` (`npm run docker:up`). Demo-ul se continuă local pe ecran fără nicio diferență vizuală. |
| **Probleme de rețea / blocaj WebRTC pe Wi-Fi** | Medie | Critic | **Hotspot 4G/5G dedicat** activat pe telefonul coordonatorului (Matia). În caz extrem, utilizarea mock-ului video sau a camerei video prototype validate în #84. |
| **Date corupte sau testate greșit în baza de date** | Mică | Medie | **Resetare într-un singur minut:** Executarea scriptului de seed cu curățare completă (`npm run db:reset`). |
| **Microfon / Erori de înregistrare audio live** | Mică | Mare | **Captură video separată de audio:** Înregistrarea ecranului fără sunet, urmată de adăugarea vocii naratorului (*voiceover*) în etapa de montaj peste înregistrarea curată. |

---

## 5. Ghid Tehnic de Înregistrare și Montaj Video

1. **Software recomandat:**
   * **Înregistrare ecran:** OBS Studio (sau QuickTime Player pe macOS). Setări: Ecran întreg, 1920x1080, 30 fps, bitrate 8000 Kbps.
   * **Montaj:** DaVinci Resolve, Adobe Premiere sau CapCut Desktop.
2. **Reguli de montaj:**
   * Tăierea pauzelor de încărcare și a ezitărilor de cursor.
   * Adăugarea de subtitrări scurte (Lower Thirds) la schimbarea actorilor (*„Rol: Pacient (Maria Ionescu)”*, *„Rol: Medic (Dr. Andrei Popescu)”*).
   * Zoom discret (110%) pe formularele importante (selectare slot orar, notițe medic).
   * Durata finală obligatorie: **între 3:30 și 4:50 minute** (sub plafonul de 5:00).
3. **Formatul de export și predare:**
   * Nume fișier: `MedConnect_Demo1_Sprint1-3.mp4`
   * Container: `.mp4` (sau `.webm`)
   * Video Codec: H.264
   * Audio Codec: AAC Stereo 48kHz, 192 Kbps
   * Upload: Încărcare pe platforma facultății / Google Drive / OneDrive conform cerințelor de predare până la ora 18:00.
