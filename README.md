# MedConnect 🩺

Platformă modernă de programări medicale și telemedicină (Web & Desktop) care conectează pacienții cu medicii calificați.

Aplicația oferă căutare de medici după specialitate, nume și oraș, programări la cabinet sau online cu prevenirea suprapunerilor la nivel de bază de date, videoconsultații integrate direct în platformă, notițe de consultație și două funcții inteligente bazate pe AI: **triaj de simptome** și **rezumat al consultației pe înțelesul pacientului**.

---

## 🏛️ Arhitectură și Structură Monorepo

Proiectul este organizat ca un **Monorepo cu npm workspaces**, decuplat pe straturi pentru a permite ambelor echipe (**Squad A** și **Squad B**) să lucreze în paralel din prima zi.

```text
MedConnect/
├── apps/
│   ├── web/                     # Frontend SPA (React + Vite + TypeScript)
│   │   ├── src/
│   │   │   ├── components/      # shadcn/ui primitives, common layouts, auth, doctor & patient widgets
│   │   │   ├── mocks/           # MSW (Mock Service Worker) pentru dezvoltare decuplată fără backend
│   │   │   ├── services/        # Client API cu suport pentru cookies httpOnly și React Query
│   │   │   └── styles/          # Tailwind CSS cu variabile CSS pentru Mod Întunecat (Dark Mode)
│   │   ├── vite.config.ts       # Proxy către API local (port 4000) și strictPort 5173 pentru Desktop
│   │   └── package.json
│   │
│   ├── api/                     # Backend API (NestJS + TypeScript)
│   │   ├── src/
│   │   │   ├── common/          # Guards (JwtAuthGuard, RolesGuard), filtre erori (PostgreSQL GiST -> 409)
│   │   │   ├── database/        # PrismaService
│   │   │   ├── modules/         # Auth, Users, Specialties, Doctors, Appointments, Video, AI, Admin
│   │   │   └── main.ts          # Swagger OpenAPI auto-generat la /api/docs și /api/docs-json
│   │   ├── prisma/              # Schemă PostgreSQL + script de seed (utilizatori demo, specialități)
│   │   └── package.json
│   │
│   ├── desktop-tauri/           # Container Desktop nativ Tauri (Rust + OS WebView)
│   │   ├── src-tauri/           # Configurație Tauri legată de apps/web (port 5173 și dist)
│   │   └── package.json
│   │
│   └── desktop-electron/        # Container Desktop alternativ Electron (Node.js + Chromium)
│       ├── src/main.ts          # Main process management
│       └── package.json
│
├── packages/
│   ├── shared/                  # Cod comun partajat (TypeScript Interfaces, Enums, Scheme Zod)
│   │   ├── src/enums/           # UserRole, AppointmentStatus, ConsultationType, DayOfWeek
│   │   ├── src/types/           # User, DoctorProfile, Appointment, Specialty, ConsultationNote
│   │   └── src/schemas/         # Scheme Zod: login, register, createAppointment, triage
│   │
│   └── tsconfig/                # Configurații TypeScript modulare (base, react, node)
│
├── docker/
│   ├── docker-compose.yml       # PostgreSQL 16 (cu extensia btree_gist) + Inbucket (email mock local)
│   └── init-db.sql              # Activare btree_gist și uuid-ossp
│
├── .github/workflows/           # CI GitHub Actions (Lint, Typecheck, Teste, Build)
└── package.json                 # Rădăcina monorepo cu scripturi unificate
```

---

## 🛠️ Tehnologii Alese

| Strat | Tehnologie | Justificare & Rol |
| :--- | :--- | :--- |
| **Limbaj** | **TypeScript** | Partajat între frontend și backend; tipuri și validări comune via `@medconnect/shared`. |
| **Frontend** | **React + Vite** | Ecosistem rapid, HMR instantaneu, integrat cu Tauri și Electron. |
| **UI & Teme** | **Tailwind CSS + shadcn/ui** | Variabile CSS HSL pentru suport nativ de Dark Mode încă din Sprintul 1. |
| **Stare & Formulare** | **React Hook Form + Zod + TanStack Query** | Validare automată pe baza schemelor Zod partajate, cache inteligent. |
| **Backend** | **NestJS** | Arhitectură modulară, `RolesGuard`, documentație Swagger/OpenAPI generată automat. |
| **Bază de date** | **PostgreSQL 16 + btree_gist** | Constrângere temporală GiST (`tstzrange` + `EXCLUDE USING gist`) ce interzice suprapunerea direct în DB. |
| **ORM** | **Prisma** | Migrații automate, tipare strictă, scripturi de seed inițiale. |
| **Autentificare** | **JWT în cookie httpOnly + Argon2** | Securitate de nivel bancar, rezistență la XSS și brute-force. |
| **Telemedicină** | **Jitsi Meet / Daily.co** | Interfață abstractă `VideoProvider` cu generare automată de cameră unică per programare. |
| **Emailuri** | **Inbucket (local) / Resend (prod)** | Server SMTP local inclus în Docker cu interfață Web la `http://localhost:9000`. |
| **Desktop** | **Tauri & Electron** | Împachetează aplicația de pe `http://localhost:5173` într-o aplicație de sine stătătoare desktop. |

---

## 🚀 Ghid de Pornire Rapidă

### Cerințe
- **Node.js 20 sau mai nou** (cu npm 10+)
- **Docker Desktop** pornit (pentru PostgreSQL și serverul de email local)
- Pentru aplicațiile desktop: Rust (Tauri) — opțional

### 1. Clonare și Instalare Dependențe
```bash
git clone https://github.com/MatiaOpris/MedConnect.git
cd MedConnect
npm run setup
```
`npm run setup` face trei lucruri:
1. `npm install` — instalează dependențele tuturor workspace-urilor;
2. `npm run build:shared` — compilează pachetul `@medconnect/shared` (API-ul și web-ul îl importă din `dist/`, deci fără acest pas nu pornesc);
3. `npm run setup:env` — creează `apps/api/.env` și `apps/web/.env.local` din șabloanele `.env.example`. Fișierele existente nu sunt suprascrise.

> Dacă preferi pașii manuali: `npm install`, apoi `npm run build:shared`, apoi copiază manual fiecare `.env.example`.

### 2. Start the Local Environment (Docker) - one command
```bash
npm run setup:local
```
It creates the missing `.env` files, starts PostgreSQL + Inbucket (and waits until they are healthy), generates the Prisma client, syncs the schema and runs the seed. You can run it again any time. The ports can be changed with env variables (`POSTGRES_PORT`, `SMTP_PORT`, `MAIL_UI_PORT`).

The steps one by one, if you want to do them by hand:
Porniți containerele de PostgreSQL și Inbucket SMTP:
```bash
npm run docker:up
```
> Interfața locală de vizualizare a emailurilor va fi accesibilă la: `http://localhost:9000`.

### 3. Migrații și Seed Bază de Date
Inițializați tabelele și populați baza de date cu datele demo inițiale (specialități și conturi de test):
```bash
npm run db:migrate
npm run db:seed
```

#### Conturi Demo Create la Seed:
- **Administrator**: `admin@medconnect.local` / Parolă: `Parola123!`
- **Medici aprobați** (parolă `Parola123!`, toți cu program săptămânal și tipuri de consultație):

  | Email | Medic | Specialitate | Oraș |
  |---|---|---|---|
  | `dr.popescu@medconnect.local` | Andrei Popescu | Cardiologie | București |
  | `dr.teodorescu@medconnect.local` | Mihai Teodorescu | Cardiologie | București |
  | `dr.ionescu@medconnect.local` | Elena Ionescu | Dermatologie | Cluj-Napoca |
  | `dr.enache@medconnect.local` | Raluca Enache | Dermatologie | București |
  | `dr.dumitrescu@medconnect.local` | Cristina Dumitrescu | Neurologie | Iași |
  | `dr.marin@medconnect.local` | Ana Marin | Pediatrie, Medicină Generală | Timișoara |
  | `dr.stan@medconnect.local` | Bogdan Stan | Medicină Generală | București |
  | `dr.rusu@medconnect.local` | Ioana Rusu | Oftalmologie | Cluj-Napoca |
  | `dr.georgiu@medconnect.local` | Laura Georgiu | Psihiatrie (doar online) | Iași |
  | `dr.moldovan@medconnect.local` | Victor Moldovan | Ortopedie (doar la cabinet) | Timișoara |

- **Medic Neurolog (În așteptare)**: `dr.vasilescu@medconnect.local` / Parolă: `Parola123!`
- Seed-ul sincronizează medicii la fiecare rulare: profilul, specialitățile, programul și tipurile de consultație revin la valorile din `apps/api/prisma/seed-doctors.ts`, deci modificările făcute din UI la aceste câmpuri se pierd. Se păstrează parola, programările și statusul de aprobare (o aprobare/respingere făcută de admin rămâne după reseed).
- Dacă unul dintre emailurile de mai sus există deja cu alt rol (pacient/admin), seed-ul se oprește cu eroare în loc să schimbe rolul contului.
- **Pacient**: `pacient@medconnect.local` / Parolă: `Parola123!`

---

## 💻 Rulare Aplicație

### Mod Web (Full-Stack):
Într-un terminal, porniți backend-ul NestJS:
```bash
npm run dev:api
```
*API-ul va rula la: `http://localhost:4000/api`*  
*Swagger Docs la: `http://localhost:4000/api/docs`*  
*OpenAPI JSON la: `http://localhost:4000/api/docs-json`*

În al doilea terminal, porniți frontend-ul React:
```bash
npm run dev:web
```
*Aplicația Web va fi accesibilă la: `http://localhost:5173`*

> `npm run dev:api` și `npm run dev:web` recompilează automat `@medconnect/shared` înainte de pornire. Dacă modifici pachetul `shared` cât timp serverele rulează, repornește-le sau rulează `npm run build:shared`.

### Comenzi utile
| Comandă | Ce face |
| :--- | :--- |
| `npm run build` | Compilează `shared`, apoi web și API |
| `npm test` | Rulează testele din toate workspace-urile |
| `npm run type-check` | Verificare TypeScript pentru tot monorepo-ul |
| `npm run docker:down` | Oprește containerele locale |

### Probleme frecvente
- **`Cannot find module '@medconnect/shared'` sau erori de tipuri la build:** rulează `npm run build:shared`.
- **`Nu s-a putut stabili conexiunea la PostgreSQL`:** pornește Docker Desktop, apoi `npm run docker:up`.
- **Portul 5173 este ocupat:** Vite rulează cu `strictPort` (necesar pentru Tauri/Electron); oprește procesul care folosește portul.

---

### Mod Desktop (Tauri & Electron):

#### Opțiunea 1: Tauri (Recomandat - Consum redus de memorie)
Cu serverul Vite pornit (`npm run dev:web`), rulați:
```bash
npm run dev:tauri
```

#### Opțiunea 2: Electron
Cu serverul Vite pornit (`npm run dev:web`), rulați:
```bash
npm run dev:electron
```

---

## 🔒 Detalii Cheie de Arhitectură

### 1. Prevenirea Suprapunerilor de Programări (PostgreSQL GiST)
Pentru a garanta că două programări nu se pot suprapune niciodată pentru același medic (chiar și la acces concurent simultan):
```sql
ALTER TABLE appointments ADD CONSTRAINT no_overlapping_appointments
EXCLUDE USING gist (
  doctor_id WITH =,
  tstzrange(start_time, end_time) WITH &&
) WHERE (status NOT IN ('CANCELLED', 'REJECTED'));
```
Când baza de date aruncă codul de eroare `23P01` (`exclusion_violation`), filtrul global din NestJS (`HttpExceptionFilter`) îl interceptează și returnează automat `409 Conflict` cu un mesaj prietenos în limba română.

### 2. Lucru în Paralel cu MSW (Frontend-First)
Pentru ca echipa de frontend să nu fie blocată de backend, în `apps/web/src/mocks` este configurat un Mock Service Worker. Prin setarea `VITE_ENABLE_MSW=true` în `.env.local`, frontend-ul primește date mock realiste imediat.

### 3. API Contract and Mock Server
The OpenAPI contract for the demo flow is in `docs/openapi.yaml` (routes marked `x-status: planned` are not in the backend yet). The frontend can work without the backend by starting the mock:
```bash
npm run mock:api   # http://localhost:4010 (Prism, answers are built from the examples in the contract)
```
The backend is still the source of truth (`/api/docs-json`), so keep the contract in sync when routes change.

### 4. Mod Întunecat (Dark Mode)
Design system-ul folosește variabile CSS HSL în `apps/web/src/styles/globals.css`. Trecerea între modul luminos și întunecat se face instantaneu prin comutarea clasei `.dark` pe elementul `<html>`.

### 5. Mediu de test (Render)
Aplicația se publică automat, cu HTTPS, la fiecare merge în `main` (după ce CI-ul trece). Configurația este în `render.yaml`; pașii de pornire și limitările sunt în [docs/deploy-render.md](docs/deploy-render.md).

---

## 📚 Documentație de Proiect și Planificare Sprinturi

Documentele de guvernanță, strategie tehnică și planificare pentru primul demo (S1–S3) sunt organizate în directorul `docs/`:

* **Scrum & Planificare:**
  * [docs/workshop-backlog.md](docs/workshop-backlog.md) – Workshop de backlog, aliniere echipă și calea critică (#89)
  * [docs/scrum-workflow-calendar.md](docs/scrum-workflow-calendar.md) – Tablă GitHub Projects, ritualuri agile și calendarul celor 5 zile (#90)
  * [docs/sprint-3-refinement.md](docs/sprint-3-refinement.md) – Refinement Sprint 3, împărțire taskuri și ordinea de tăiere (#117)
  * [docs/demo-scenario-script.md](docs/demo-scenario-script.md) – Scenariu Demo #1: script narativ și shot list max. 5 minute (#124)
  * [docs/demo-preparation-plan.md](docs/demo-preparation-plan.md) – Plan de pregătire Demo #1: deploy stabil, 2 repetiții, plan B și livrare video (.mp4) (#127)
* **Inginerie & Calitate:**
  * [docs/definition-of-done.md](docs/definition-of-done.md) – Definition of Done agreat cu echipa (#87)
  * [docs/security-checklist.md](docs/security-checklist.md) – Checklist de securitate (#88)
  * [docs/testing.md](docs/testing.md) – Strategie de testare și ghid Playwright (#85, #86)
  * [docs/openapi.yaml](docs/openapi.yaml) – Contract OpenAPI 3.0 și mock API demo flow (#121)
  * [documentation/README.md](documentation/README.md) – Spike și decizie furnizor video: Daily vs Jitsi vs Twilio (#82, #83)

