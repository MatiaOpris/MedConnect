# MedConnect — Documentation Bundle

Combined on 2026-12-10 from the repository documentation files listed below. Each section is the content of its source file. The OpenAPI specification is included as YAML.

## Contents

- `README.md`
- `documentation/README.md`
- `apps/web/README.md`
- `apps/desktop-electron/README.md`
- `apps/desktop-tauri/README.md`
- `docs/definition-of-done.md`
- `docs/demo-preparation-plan.md`
- `docs/demo-scenario-script.md`
- `docs/deploy-render.md`
- `docs/frontend-reimplementation.md`
- `docs/manual-tests/ai-note-summary.md`
- `docs/manual-tests/patient-record-access.md`
- `docs/manual-tests/video-access.md`
- `docs/openapi.yaml`
- `docs/payment-requirements.md`
- `docs/scrum-workflow-calendar.md`
- `docs/security-checklist.md`
- `docs/sprint-3-refinement.md`
- `docs/testing.md`
- `docs/workshop-backlog.md`

---

## Source: `README.md`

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

---

## Source: `documentation/README.md`

# Video Call Options: Jitsi vs Daily vs Twilio

Comparison of video call providers for a 1:1 feature in a web and desktop app.

## Cost

| Provider | Pricing | Notes |
| --- | --- | --- |
| **Daily** | $0.004 per participant-minute for video and audio after 10,000 free minutes each month. Volume pricing falls to $0.0015 per participant-minute at 50M+ minutes per month. | The free tier covers roughly 160 hours of 1:1 calls because both participants count toward usage. |
| **Twilio Video** | $0.004 per participant-minute. | No ongoing free tier, but a trial credit is available. Track recording costs an additional $0.004 per participant-minute. |
| **Jitsi Meet, self-hosted** | Free software. | You pay for servers, TURN, and maintenance. |
| **JaaS (managed Jitsi by 8x8)** | Developer: free up to 25 monthly active users (MAU); Basic: $99/month for 300 MAU; Standard: $499/month for 1,500 MAU; Business: $999/month for 3,000 MAU. Overage is $0.99 per MAU. | Priced by monthly active users rather than minutes. |
| **Public meet.jit.si** | Public service. | Not appropriate for a product. |

### Example monthly usage

1,000 calls per month at 30 minutes each equals 60,000 participant-minutes. Daily costs about $200 after its free 10,000 minutes; Twilio costs about $240. JaaS costs $99 if there are fewer than 300 unique users, so its flat fee can be cheaper at higher call volumes with a small user base.

## Complexity

- **Daily:** The easiest option. Daily Prebuilt provides an embeddable interface; the alternative is a custom call object API. TURN is included, and rooms are created through a REST API.
- **Jitsi:** Its iFrame API is easy to embed, but customization is limited and the full meeting UI may be more than a 1:1 call needs. Self-hosting is the most operationally demanding option, involving Docker, Jitsi Videobridge (JVB), TURN, scaling, and certificates. The `lib-jitsi-meet` API supports custom interfaces but is poorly documented.
- **Twilio:** The most implementation work. It has no prebuilt UI, so the application must build one with the JavaScript SDK. Access tokens must be generated on the backend. Its documentation and sample apps are good.

## Web and desktop support

All three use WebRTC and can run in Electron or a Tauri webview with the same code as the web version. Screen sharing in Electron requires extra work with each provider. Jitsi has a dedicated Electron SDK; Daily and Twilio require a manual source picker.

## Limitations and risks

- **Twilio:** Twilio announced the end of Twilio Video in March 2024, then reversed that decision on October 21, 2024. It remains a standalone product. Some sources describe it as being in maintenance mode, while Twilio's FAQ says it is fully supported and under active development. Third-party pricing trackers have shown conflicting information, so confirm current rates on Twilio's pricing page before committing.
- **Daily:** It is proprietary, which creates vendor lock-in. HIPAA mode requires the $500/month Healthcare add-on.
- **Jitsi:** Self-hosted quality depends on how well the service is operated. JaaS is HIPAA compatible, and 8x8 can provide a Business Associate Agreement (BAA). The code is open source, so there is no vendor lock-in.
- **Compliance:** For medical or other sensitive applications, check GDPR and data-region requirements, and whether a BAA is needed for US users. Compliance requirements should guide the choice when applicable.

## Recommendation

For a 1:1 call in a student or early-stage project, Daily is the best fit because it has a generous free tier, a simple integration, and an embeddable prebuilt interface. Choose Jitsi to avoid vendor lock-in or when call volume is high and the user base is small. Avoid Twilio unless it is already in use, since it costs about the same as Daily without the free tier and takes more work to build.

| Priority | Pick |
| --- | --- |
| Fastest to ship and lowest cost at low volume | **Daily** |
| Predictable flat cost, open source, no lock-in | **Jitsi** - start with JaaS, self-host later |
| Full UI control and an existing Twilio stack | **Twilio** |

> Pricing, product status, and compliance offerings can change. Verify current provider terms before making a production decision.

---

## Source: `apps/web/README.md`

# MedConnect UI — S1

The web app keeps Tailwind CSS 3 and React 18. shadcn/ui components live in source,
not in an opaque component package. `components.json` configures the shadcn CLI;
`src/lib/utils.ts` provides `cn()`. Button uses Radix Slot and
class-variance-authority. Input, Card and Alert follow the shadcn composition
pattern with MedConnect styling. ErrorMessage is our small field-error component.

Configuration reference: https://ui.shadcn.com/docs/components-json
For additional components, run the shadcn CLI from `apps/web` and review its diff
for Tailwind 3 compatibility. Do not overwrite these customized primitives blindly.

## Use components

```tsx
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/text-input';
import { ErrorMessage } from '@/components/ui/error-message';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/feedback-alert';

<Card>
  <CardHeader><CardTitle>Autentificare</CardTitle></CardHeader>
  <CardContent>
    <label htmlFor="email">Email</label>
    <Input id="email" name="email" type="email" autoComplete="email"
      aria-invalid={!!error} aria-describedby={error ? 'email-error' : undefined} />
    <ErrorMessage id="email-error">{error}</ErrorMessage>
    <Button type="submit">Intră în cont</Button>
  </CardContent>
</Card>
```

`error` is a string provided by the consuming form's validation logic. Input is
a native input: standard props, refs and react-hook-form `register()` work.
Always provide a label. Set `aria-invalid` and connect error IDs as above.
ErrorMessage renders nothing without content and otherwise announces `role="alert"`.
Use Alert with a title and description for page-level failures.

Button variants: default, secondary, outline, ghost, link, destructive.
Sizes: default, sm, lg, icon. Icon-only actions need `aria-label`.
Buttons default to `type="button"`; opt into `type="submit"` in forms.
Use `<Button asChild><a href="/search">Caută</a></Button>` for links instead of
nesting interactive elements. Use native buttons for disabled actions; `disabled`
does not disable an anchor rendered with `asChild`.

Card exports Header, Title, Description, Content and Footer. Pass `className`
to customize layout; `cn()` resolves conflicting Tailwind utilities.

## Theme

`src/styles/globals.css` contains the light/dark tokens. Light-mode values follow
Demo 1: primary #136754, page #F6F9F8, border #DCE6E3, text #152522, muted text
#50625E, secondary #E7F4EF. Cards use white surfaces, 12px corners and no shadow.
Default buttons and inputs are 40px high with 8px corners. These are shared
primitives; screen layouts still belong to their feature tickets.

## Verify locally

Run from the repository root, on `dragos-s1-tailwind-setup`:

```powershell
git branch --show-current
npm install
npm run build:shared
npm run type-check --workspace=@medconnect/web
npm run test --workspace=@medconnect/web
npm run build:web
npm run dev:web
```

Open http://localhost:5173/ui. This is a component showcase, not a real booking
or registration page; it sends no data and needs no backend.

1. Compare the green buttons, background, card borders and corners with the SVG.
2. Resize to 375px and desktop width: cards should stack and controls should wrap.
3. Tab through controls: focus is visible, disabled controls are skipped; Enter
   activates buttons and submits the demo form.
4. Click the Email label: focus moves to the field. Submit an empty/invalid email:
   its error appears and the field is invalid. Enter `ana@example.com` and submit:
   the success message appears and the error clears.
5. The password masks input; the disabled input cannot be edited.
6. Click "Trimite cererea demo": the conflict alert appears and submission is
   disabled. "Resetează exemplul" restores the initial state.
7. Toggle light/dark mode in the header; verify readable text, inputs and focus.

Unit tests cover keyboard/click behavior, disabled controls, form submission,
link composition, input refs/labels/error association, card composition,
general alerts and the interactive showcase. They do not replace browser QA.

## Definition of Done and handoff

- **PR:** push this branch and open a PR against main. Summarize the components,
  theme and tests; include `/ui` screenshots. Request a teammate's review and
  follow up within 24 hours. A local implementation cannot supply peer approval.
- **CI:** `.github/workflows/web-ui.yml` runs web type-checks, tests and build,
  and uploads `web-ui-preview`. The existing repository CI must also be green.
  Check actual GitHub Actions results; local success is not a remote CI result.
- **Test environment:** deploy `apps/web/dist` through the team's existing staging
  process. Configure SPA fallback to `index.html` so `/ui` works on refresh.
  Repeat the browser checklist at the staging URL and record URL, commit, date,
  browser and result in the PR. No staging target is configured by this ticket.
- **Local production preview:** `npm run preview --workspace=@medconnect/web`;
  visit the printed URL with `/ui`. This checks the build locally, not staging.

---

## Source: `apps/desktop-electron/README.md`

# MedConnect Desktop (Electron)

Acest modul oferă o alternativă de containerizare Desktop bazată pe [Electron](https://www.electronjs.org/).

## Rulare în mod Dezvoltare:
Asigurați-vă că serverul Vite din `apps/web` rulează la `http://localhost:5173`:
```bash
npm run dev:web
```
Apoi într-un alt terminal:
```bash
npm run dev:electron
```

## Rulare în mod Producție / Compilare executabil:
```bash
npm run build:web
npm run build --workspace=@medconnect/desktop-electron
```
Executabilele rezultate vor fi plasate în `apps/desktop-electron/dist/`.

---

## Source: `apps/desktop-tauri/README.md`

# MedConnect Desktop (Tauri)

Acest modul împachetează aplicația web (`apps/web`) într-un executabil nativ de desktop ultra-rapid folosind [Tauri](https://tauri.app).

## Cum funcționează:
- **Mod Dezvoltare (`npm run dev:tauri`)**: Deschide o fereastră nativă care încarcă automat aplicația de pe `http://localhost:5173`.
- **Mod Producție (`npm run build:tauri`)**: Rulează build-ul frontend-ului (`apps/web/dist`) și îl compilează într-un binar nativ `.app` (macOS), `.exe` (Windows) sau `.AppImage` (Linux).

## Cerințe prealabile pentru compilare binară:
- Rust & Cargo (`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`)
- Pe macOS: Xcode Command Line Tools
- Pe Windows: Microsoft Visual Studio C++ Build Tools
- Pe Linux: `libwebkit2gtk-4.0-dev`, `build-essential`, `curl`, `libssl-dev`

---

## Source: `docs/definition-of-done.md`

# Definition of Done (DoD)

> Responsabil: Oara (QA) · Issue: #87 · **Propunere — de aprobat de echipă** la următorul daily / refinement.

Un task (issue) e **Done** doar când toate punctele care se aplică sunt bifate. Dacă un punct nu se aplică (ex. „teste UI” la un task de backend), se scrie „n/a” în PR.

## Pentru fiecare task

1. **Cod în PR** spre `main`, legat de issue (`Closes #<nr>` în descriere). Nimic direct pe `main`.
2. **Review** de la cel puțin un coleg, în maximum 24h de la deschiderea PR-ului. Comentariile sunt rezolvate.
3. **Teste scrise** pentru codul nou, conform [strategiei de testare](testing.md):
   - backend: unit, plus integrare/API pentru endpointuri noi (inclusiv 401/403 pe rutele protejate);
   - frontend: test de componentă pentru formulare și stări de eroare;
   - bug fix: un test care reproduce bug-ul.
4. **CI verde** (check-ul `CI status`: lint, type-check, teste, build, E2E).
5. **Checklistul de securitate** verificat pentru punctele relevante ([security-checklist.md](security-checklist.md)).
6. **Criteriile de acceptare** din issue sunt toate bifate.
7. **Testat pe mediul de test** (Render) după merge, de autor: fluxul funcționează cap-coadă.
8. **UI** (dacă e cazul): arată corect în mod luminos și întunecat, pe desktop și pe mobil; textele sunt în română; câmpurile au etichete.
9. **Documentație** actualizată, dacă se schimbă contractul API (`docs/openapi.yaml` / Swagger), variabilele de mediu (`.env.example`) sau pașii de pornire (README).
10. **Issue mutat în „Done”** pe tablă și închis.

## Pentru un sprint

- Toate taskurile din sprint sunt Done sau mutate explicit la refinement în sprintul următor.
- Fluxul de demo al sprintului merge pe mediul de test.
- Nu există bug-uri critice deschise pe fluxul de demo.

---

## Source: `docs/demo-preparation-plan.md`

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

---

## Source: `docs/demo-scenario-script.md`

# Scenariu Demo #1: Script și Shot List (Max. 5 Minute) (#124)

**Proiect:** MedConnect  
**Sprint:** Sprint 2 (Pregătire livrabil Demo)  
**Responsabil:** Matia Opris (PM / Regizor Demo)  
**Durată maximă:** 5 minute (300 secunde)  
**Format video:** 1080p (1920x1080), 30 fps, format `.mp4` (codec H.264), audio AAC stereo clar.  

---

## 1. Personaje și Date de Test (Pre-încărcate din Seed)

Pentru a garanta un flux cursiv, folosim conturile create prin `seed.ts` și `seed-history.ts`:

* **Medicul:** Dr. Andrei Popescu
  * Email: `andrei.popescu@medconnect.ro` | Parolă: `Parola123!`
  * Specialitate: **Cardiologie** | Oraș: **București**
  * Servicii: Consultație Cabinet (250 RON, 45 min), Consultație Online Video (200 RON, 30 min)
  * Program de lucru: Luni–Vineri, 09:00 – 17:00
* **Pacientul 1 (Principal):** Maria Ionescu
  * Email: `maria.ionescu@gmail.com` | Parolă: `Parola123!`
* **Pacientul 2 (Test concurență):** Ion Georgescu
  * Email: `ion.georgescu@gmail.com` | Parolă: `Parola123!`

---

## 2. Scriptul Narativ Minut cu Minut

### **0:00 – 0:30 | Intro & Arhitectura Sistemului (30s)**
- **Ecran:** Pagina principală MedConnect (Landing Page), urmată de o scurtă prezentare a structurii monorepo (React SPA + NestJS API + PostgreSQL deployat pe Render cu HTTPS).
- **Narator (Voiceover):**  
  > *„Bună ziua! Vă prezentăm MedConnect, o platformă modernă de programări medicale și telemedicină dezvoltată în primele 3 sprinturi. Astăzi vom parcurge scenariul clinic complet: de la căutarea unui medic specialist și rezervarea fără riscul de suprapunere orară, până la confirmarea de către medic, consultația video live și emiterea notițelor medicale.”*

### **0:30 – 1:15 | Autentificare Pacient & Căutare Medic (45s)**
- **Ecran:** Pacientul Maria Ionescu este autentificată. Navighează pe pagina de căutare. Selectează specialitatea *Cardiologie* și orașul *București*.
- **Acțiune:** Se filtrează instantaneu lista; apare cardul doctorului Andrei Popescu cu badge-ul „Verificat”, calificative și tarife. Se dă click pe card pentru profilul complet.
- **Narator:**  
  > *„Maria are nevoie de o consultație cardiologică. Folosind filtrele rapide, găsește medicul potrivit în București. În pagina de profil, Maria poate consulta experiența medicului, clinica, recenziile și tipurile de consultație disponibile, alături de tarifele aferente.”*

### **1:15 – 2:00 | Selectare Slot și Rezervare Programare (45s)**
- **Ecran:** În pagina medicului, Maria deschide calendarul de disponibilitate. Intervale libere calculate automat din orarul săptămânal al doctorului.
- **Acțiune:** Alege data de mâine, intervalul **10:00 – 10:30 (Consultație Online)**. Trimite cererea de programare. Apare dialogul de succes cu statusul *În așteptare (PENDING)*.
- **Demonstrație Tehnică (Opțional / Scurt):** Prezentarea prevenirii suprapunerii orare garantată la nivel de bază de date prin PostgreSQL GiST exclusion constraint (niciun alt pacient nu poate rezerva același slot).
- **Narator:**  
  > *„Platforma calculează în timp real intervalele libere, excluzând programările deja existente. Maria selectează ora 10:00 pentru o consultație online. Tranzacția este salvată atomic în baza de date cu starea 'În așteptare'.”*

### **2:00 – 2:45 | Dashboard Medic & Confirmare (45s)**
- **Ecran:** Fereastră nouă de browser (incognito/al doilea profil): Dr. Andrei Popescu autentificat pe dashboard-ul de medic.
- **Acțiune:** Deschide tab-ul *Programări*. Vede cererea Mariei Ionescu pentru ora 10:00. Apasă butonul **„Confirmă Programarea”**.
- **Rezultat:** Statusul devine *CONFIRMAT*. Sistemul generează automat camera video privată și trimite emailul de confirmare prin serviciul SMTP.
- **Narator:**  
  > *„Trecem în rolul medicului. Dr. Popescu deschide agenda zilei, observă noua solicitare și o confirmă cu un singur click. În acel moment, backend-ul generează o cameră video privată unică pentru această programare și trimite confirmarea pe email.”*

### **2:45 – 3:45 | Videoconsultația Live 1:1 (60s)**
- **Ecran:** Split-screen (Maria în stânga, Dr. Popescu în dreapta).
- **Acțiune:** Ambii participanți apasă butonul **„Intră în Consultație”**. Se deschide interfața WebRTC Daily.co integrată direct în aplicație. Se observă conexiunea video și audio bidirecțională, controalele de microfon, cameră și încheiere apel.
- **Narator:**  
  > *„La ora stabilită, atât pacienta, cât și medicul intră în camera video securizată, accesibilă exclusiv participanților autorizați. Conexiunea WebRTC oferă calitate audio-video HD și latență redusă, permițând o interacțiune medicală fluidă direct din browser, fără softuri suplimentare.”*

### **3:45 – 4:30 | Notițe Clinice, Diagnostic și Recomandări (45s)**
- **Ecran:** Fereastra medicului după finalizarea apelului. Formularul de consultație.
- **Acțiune:** Dr. Popescu introduce:
  - *Diagnostic:* „Hipertensiune arterială stadiul 1, monitorizare de rutină”.
  - *Notițe clinice:* „Tensiune stabilă, fără simptome acute declarate”.
  - *Recomandări:* „Regim hiposodat, exercițiu fizic moderat zilnic 30 min, repetare profil lipidic peste 3 luni”.
  Apasă **„Salvează Notițele”**.
- **Narator:**  
  > *„După încheierea apelului, medicul înregistrează fișa consultației: diagnosticul, observațiile clinice și schema de recomandări terapeutice. Acestea sunt salvate securizat în baza de date.”*

### **4:30 – 5:00 | Istoricul Pacientului & Concluzii (30s)**
- **Ecran:** Maria Ionescu deschide secțiunea *Istoric Programări*.
- **Acțiune:** Consultația apare marcată ca *Finalizată*. Maria deschide detaliile și vede recomandările transmise de Dr. Popescu.
- **Narator:**  
  > *„Revenind la pacient, Maria găsește în istoricul său raportul complet al consultației, cu toate indicațiile medicului mereu la îndemână. Am demonstrat astfel fluxul clinic complet MedConnect din primele 3 sprinturi. Vă mulțumim!”*

---

## 3. Shot List Tabelar pentru Regie

| Cadru # | Interval Timp | Scenă / Fereastră | Utilizator / Rol | Acțiune pe ecran | Audio / Voce Narator | Elemente Grafice / Subtitrări |
| :---: | :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | 0:00 – 0:15 | Landing Page & Header | Vizitator | Prezentare vizuală, comutare Dark/Light mode | Prezentare platformă MedConnect | Titlu: MedConnect MVP (Sprint 1–3) |
| **2** | 0:15 – 0:30 | Diagramă Arhitectură / Swagger | Admin / Dev | Prezentare scurtă NestJS API + PostgreSQL + Render | Arhitectura monorepo decuplată | Badge: HTTPS + Render Deploy |
| **3** | 0:30 – 0:50 | Pagina Căutare Medici | Pacient (Maria) | Selectare „Cardiologie”, „București” în formulare | Căutare medici specializați | Filtre reactive |
| **4** | 0:50 – 1:15 | Profil Medic Dr. Popescu | Pacient (Maria) | Click pe card medic, derulare bio, tarife | Vizualizare detalii medic | Badge „Medic Aprobat” |
| **5** | 1:15 – 1:40 | Calendar Rezervare | Pacient (Maria) | Selectare dată, alegere slot 10:00 (Online) | Calcul automat intervale libere | Slot orar: 10:00 – 10:30 |
| **6** | 1:40 – 2:00 | Confirmare Rezervare | Pacient (Maria) | Click „Rezervă Programare”, notificare succes | Prevenire suprapuneri (GiST) | Status: PENDING |
| **7** | 2:00 – 2:25 | Agenda Medicului | Medic (Dr. Popescu) | Autentificare, vizualizare cerere nouă în listă | Medicul verifică agenda | Notificare: Solicitare nouă |
| **8** | 2:25 – 2:45 | Acțiune Confirmare | Medic (Dr. Popescu) | Click buton „Confirmă Programare” | Generare cameră video + email | Status: CONFIRMAT |
| **9** | 2:45 – 3:45 | Apel Video WebRTC | Split Pacient / Medic | Ambii intră în apel, dialog video 1:1 live | Conexiune video HD privată Daily.co | WebRTC 1:1 Telemedicină |
| **10** | 3:45 – 4:25 | Formular Notițe Medic | Medic (Dr. Popescu) | Completare diagnostic & recomandări, salvare | Înregistrare raport medical | Diagnostic & Recomandări salvate |
| **11** | 4:25 – 4:50 | Istoric Consultații | Pacient (Maria) | Deschidere istoric, vizualizare recomandări | Pacientul accesează recomandările | Consultație Finalizată |
| **12** | 4:50 – 5:00 | Outro / GitHub Repo | Toți | Prezentare finală echipă, link repository | Mulțumiri și concluzii | MedConnect – Demo #1 Finalizat |

---

## Source: `docs/deploy-render.md`

# Mediu de test pe Render (#67)

Aplicația se publică pe [Render](https://render.com) cu HTTPS, la fiecare merge în `main`.
Tot ce ține de infrastructură este în [`render.yaml`](../render.yaml) (Render Blueprint).

## Cum funcționează

- **Un singur serviciu web `medconnect`**: API-ul NestJS servește și frontend-ul construit
  (`SERVE_WEB=true`). Rezultat: **un singur URL public cu HTTPS**, fără CORS între web și API,
  iar cookie-ul de autentificare (`httpOnly`, `Secure`) rămâne pe același origin.
  - frontend: `https://<serviciu>.onrender.com/`
  - API: `https://<serviciu>.onrender.com/api` (Swagger la `/api/docs`)
- **Baza de date**: PostgreSQL gestionat de Render (`medconnect-db`, conexiunea se leagă automat prin `DATABASE_URL`).
- **Build**: `npm ci`, apoi `shared`, clientul Prisma, web și API (vezi `buildCommand`).
- **Pornire**: la fiecare start se rulează `prisma migrate deploy`, apoi API-ul. Migrațiile noi ajung în baza de date odată cu deploy-ul.
- **Deploy automat**: `autoDeployTrigger: checksPass` — Render publică un commit nou pe `main` doar după ce verificările CI din GitHub trec.
- **Health check**: `GET /api/health` (nu atinge baza de date).

## Pornire inițială (o singură dată, o face un membru al echipei cu acces la repo)

Crearea contului Render și conectarea la GitHub nu se pot face din cod.

1. Intră pe <https://dashboard.render.com> și autentifică-te (se poate cu contul GitHub).
2. **New → Blueprint**, alege repository-ul `MatiaOpris/MedConnect` (Render îți cere să instalezi aplicația GitHub „Render" pe repo) și branch-ul `main`.
3. Render găsește `render.yaml`. Verifică resursele (`medconnect` + `medconnect-db`) și apasă **Apply**.
4. Primul deploy durează câteva minute (instalare, build, migrații). Urmărește logurile din dashboard.
5. Când statusul e **Live**, deschide URL-ul serviciului (`https://medconnect.onrender.com` sau cu un sufix, dacă numele era ocupat).

### Verificare

| Ce | Așteptat |
| :--- | :--- |
| `https://<url>/` | pagina aplicației (HTTPS valid) |
| `https://<url>/api/health` | `{"status":"ok"}` |
| `https://<url>/api/docs` | Swagger |
| merge în `main` cu CI verde | Render pornește singur un deploy nou |

## Date demo (opțional)

Implicit baza de date este goală (`SEED_DEMO_DATA=false`). Pentru un demo:

1. Render → serviciul `medconnect` → **Environment** → `SEED_DEMO_DATA=true` → **Save**, apoi **Manual Deploy**.
2. Seed-ul creează specialități, conturi demo și istoricul pacientului (idempotent: nu dublează datele la redeploy).
3. **Conturile demo au parola publică din README** (inclusiv administrator). Pe un URL accesibil tuturor, pune înapoi `SEED_DEMO_DATA=false` după demo și șterge/schimbă parolele dacă nu mai e nevoie de ele.

## Limitări ale planului gratuit

- Serviciul **adoarme după 15 minute fără trafic**; prima cerere după aceea durează ~1 minut.
- Baza de date gratuită **expiră după 30 de zile** (apoi 14 zile de grație). Pentru un mediu de test de durată, treci `medconnect-db` pe un plan plătit sau recreeaz-o.
- Porturile SMTP sunt blocate; emailurile sunt momentan doar loguri (`EmailService` este un schelet), deci nu e nevoie de configurare.
- Disc efemer: fișierele locale se pierd la redeploy (aplicația nu scrie fișiere).

## Variabile de mediu

Setate în `render.yaml`; le poți schimba din dashboard.

| Variabilă | Rol |
| :--- | :--- |
| `NODE_ENV=production` | cookie `Secure`, `trust proxy` |
| `SERVE_WEB=true` | API-ul servește și frontend-ul (`WEB_DIST_DIR` poate suprascrie folderul, implicit `apps/web/dist`) |
| `DATABASE_URL` | legat automat la `medconnect-db` |
| `JWT_SECRET` | generat de Render; **în producție API-ul nu pornește fără el** |
| `JWT_EXPIRES_IN` | valabilitatea token-ului și a cookie-ului (`7d`; acceptă `15m`, `2 hours` etc.). O valoare invalidă oprește pornirea |
| `COOKIE_SECURE` | opțional, `true`/`false` suprascrie regula „`Secure` doar în producție” |
| `LOGIN_RATE_LIMIT` | opțional, încercări de login pe IP pe minut (implicit `10`); IP-ul real vine prin `trust proxy` |
| `SEED_DEMO_DATA` | `true` creează datele demo la pornire |
| `FRONTEND_URL` | opțional, adaugă un origin extra în CORS (necesar doar dacă frontend-ul rulează pe alt domeniu) |
| `STRIPE_SECRET_KEY` | opțional pentru funcțiile de plată; doar cheia Stripe de test `sk_test_...` |
| `STRIPE_PUBLISHABLE_KEY` | cheia Stripe publicabilă de test `pk_test_...`, trimisă browserului doar pentru Elements |
| `STRIPE_WEBHOOK_SECRET` | secretul webhook de test emis de Stripe CLI/Dashboard; ruta este `/api/payments/stripe-webhook` |

Pentru fluxul de plăți, configurează aceste trei variabile în Render și un webhook Stripe test pentru PaymentIntent/refund events. Nu configura chei live. Pașii compleți sunt în [payment-requirements.md](payment-requirements.md).

## Probleme frecvente

- **Build eșuat cu „nest/tsc/vite: not found”**: build-ul trebuie să instaleze și `devDependencies` (`npm ci --include=dev`), deoarece `NODE_ENV=production` le-ar sări.
- **Serviciul se oprește imediat cu „JWT_SECRET trebuie setat”**: variabila lipsește din Environment.
- **Deploy-ul nu pornește după merge**: verifică în GitHub că verificările CI de pe commit sunt verzi (`checksPass`), apoi pornește un **Manual Deploy**.
- **URL-ul are alt sufix decât se aștepta**: numele serviciului era ocupat pe Render; folosește URL-ul afișat în dashboard.

## Rulare locală în modul „Render”

După `npm run setup` și cu Postgres pornit (`npm run docker:up`, `npm run db:deploy`):

```bash
npm run build
NODE_ENV=production SERVE_WEB=true JWT_SECRET=un-secret-local PORT=10000 npm run start:prod --workspace=@medconnect/api
```

Aplicația este apoi la `http://localhost:10000`. Cookie-ul `Secure` din producție nu este trimis de browsere pe HTTP simplu (cu excepția `localhost`); pentru login în browser pe alt host folosește HTTPS.

---

## Source: `docs/frontend-reimplementation.md`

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

---

## Source: `docs/manual-tests/ai-note-summary.md`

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

---

## Source: `docs/manual-tests/patient-record-access.md`

# Teste manuale: acces medic la dosarul pacientului (#29)

Verifică faptul că un medic vede dosarul medical al unui pacient doar dacă are cu el o programare `PENDING`, `CONFIRMED` sau `COMPLETED`, iar ceilalți primesc refuz. Ruta testată: `GET /api/doctors/patients/<ID>/medical-record` (#183). Pe `main` nu există încă un ecran pentru dosar (#184), deci cazurile se rulează direct pe API; pașii de UI se adaugă cu #184.

## Premise

- Aplicația rulează pe mediul de test (sau local, după `npm run setup:local`, care rulează și seed-ul).
- Două browsere sau profiluri separate (ex. Chrome și Chrome Incognito), ca să fii logat în paralel cu două conturi.
- Conturi din seed (`apps/api/prisma/seed.ts`, `seed-doctors.ts`, `seed-history.ts`), parola `Parola123!`:
  - pacient demo: `pacient@medconnect.local` (dosar: alergii Penicilină și Polen, Hipertensiune ușoară, Noliprel 2.5mg)
  - `dr.popescu@medconnect.local`: programări `COMPLETED` cu pacientul demo
  - `dr.ionescu@medconnect.local`: programări `COMPLETED` și una `CANCELLED` cu pacientul demo
  - `dr.teodorescu@medconnect.local`: fără programări cu pacientul demo
  - admin: `admin@medconnect.local`
  - pacient nou (PR-04…PR-06): se înregistrează un cont din pagina de înregistrare.

### Id-ul pacientului (`<ID>`)

- Logat ca pacient: `GET /api/users/medical-record`, câmpul `patientId`.
- Logat ca medic: `GET /api/appointments/my-doctor`, câmpul `patientId` al unei programări.

### Cum se face apelul

- În browser, logat, din consola DevTools:
  `fetch('/api/doctors/patients/<ID>/medical-record', { credentials: 'include' }).then(r => r.json().then(b => [r.status, b]))`
- Sau cu `curl`, folosind cookie-ul `medconnect_auth_token` primit de la `POST /api/auth/login`.

## Cazuri

| ID | Precondiții | Pași | Rezultat așteptat | Rezultat | Data | Rulat de |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| PR-01 | `<ID>` = pacientul demo | Loghează-te ca `dr.popescu`, apelează ruta | 200, cu Penicilină, Polen, Hipertensiune ușoară, Noliprel 2.5mg | | | |
| PR-02 | Ca PR-01 | Loghează-te ca `dr.ionescu` (are `CANCELLED` și `COMPLETED`), apelează ruta | 200 | | | |
| PR-03 | Ca PR-01 | Loghează-te ca `dr.teodorescu` (fără programare cu pacientul), apelează ruta | 403, fără date din dosar în răspuns | | | |
| PR-04 | Pacient nou înregistrat; `<ID>` = id-ul lui | Pacientul nou face o programare la `dr.teodorescu` (rămâne `PENDING`); loghează-te ca `dr.teodorescu`, apelează ruta | 200 pentru pacientul nou (liste goale, `updatedAt: null`) | | | |
| PR-05 | Ca PR-04 | Pacientul își anulează programarea (`PATCH /api/appointments/<ID_PROGRAMARE>/cancel` sau din UI); `dr.teodorescu` apelează din nou ruta | 403 | | | |
| PR-06 | Pacient nou (sau al doilea cont nou) cu o programare `PENDING` la `dr.teodorescu` | `dr.teodorescu` apelează ruta (200), apoi refuză programarea (`PATCH /api/appointments/<ID_PROGRAMARE>/reject`) și apelează din nou ruta | 200 înainte de refuz, 403 după | | | |
| PR-07 | Ca PR-01 | Loghează-te ca `pacient@medconnect.local`, apelează ruta medicului cu propriul id | 403 (pacientul își vede dosarul doar pe `/api/users/medical-record`) | | | |
| PR-08 | Ca PR-01 | Loghează-te ca `admin@medconnect.local`, apelează ruta | 403 | | | |
| PR-09 | Ca PR-01 | Într-o fereastră incognito, fără login, apelează ruta | 401 | | | |

---

## Source: `docs/manual-tests/video-access.md`

# Teste manuale: acces în camera video (#34a)

Verifică faptul că doar pacientul și medicul unei programări online intră în camera ei, și doar de la `startTime - 10 min` până la `endTime`.

## Premise

- `DAILY_API_KEY` valid setat în API; aplicația rulează pe mediul de test (sau local, după `npm run setup:local`).
- Două browsere sau profiluri separate (ex. Chrome și Chrome Incognito), ca să fii logat în paralel cu două conturi.
- Conturi din seed (`apps/api/prisma/seed.ts`), parola `Parola123!`:
  - pacient: `pacient@medconnect.local`
  - medic al programării: `dr.popescu@medconnect.local`
  - alt medic: `dr.ionescu@medconnect.local`
  - admin: `admin@medconnect.local`
  - alt pacient: se înregistrează un cont nou din pagina de înregistrare (seed-ul are un singur pacient).
- Programarea de test: pacientul rezervă o consultație **ONLINE** la `dr.popescu`, iar medicul o **confirmă**. Notează ID-ul programării (`<ID>`) din URL. Pentru cazurile „în interval”, ora curentă trebuie să fie între `startTime - 10 min` și `endTime` (rezervă un slot apropiat sau ajustează ora în DB).
- VA-10 are nevoie și de notițele de consultație (#30, PR #175) pe mediul de test.

## Cazuri

| ID | Precondiții | Pași | Rezultat așteptat | Rezultat | Data | Rulat de |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| VA-01 | Programare ONLINE confirmată, ora curentă în interval | Loghează-te ca pacient, deschide `/appointments/<ID>/video`, apasă butonul de intrare | Pacientul intră în cameră | | | |
| VA-02 | Ca VA-01, pacientul e deja în cameră | În alt browser loghează-te ca `dr.popescu`, deschide `/appointments/<ID>/video`, intră | Medicul intră, iar cei doi se văd și se aud | | | |
| VA-03 | Programare ONLINE confirmată, în interval; cont de pacient nou | Loghează-te cu alt pacient, deschide `/appointments/<ID>/video` | Refuz (programarea nu este găsită), fără acces în cameră | | | |
| VA-04 | Ca VA-03 | Loghează-te ca `dr.ionescu`, deschide `/appointments/<ID>/video` | Refuz, fără acces în cameră | | | |
| VA-05 | Ca VA-03 | Loghează-te ca `admin@medconnect.local`, deschide `/appointments/<ID>/video` | Refuz (403), fără acces în cameră | | | |
| VA-06 | Programare ONLINE confirmată; ai URL-ul camerei Daily (`videoRoomUrl`, din răspunsul API sau din DB) | Deschide URL-ul direct într-un browser, fără token | Nu se poate intra (cameră privată) | | | |
| VA-07 | Programare ONLINE confirmată, cu mai mult de 10 minute până la start | Ca pacient, deschide `/appointments/<ID>/video`; apoi apelează `POST /api/appointments/<ID>/video-token` cu tokenul de sesiune | Butonul e inactiv cu mesaj de așteptare; API-ul răspunde 403. La 10 minute înainte de start butonul devine activ | | | |
| VA-08 | Programare ONLINE confirmată, participanți în cameră | Așteaptă ora de final; apoi încearcă din nou `/appointments/<ID>/video` | Participanții sunt scoși din cameră la expirarea tokenului; reintrarea e refuzată (403) | | | |
| VA-09 | Programare la cabinet (IN_PERSON), confirmată | Ca pacient, deschide programarea și `/appointments/<ID>/video` | Nu există buton de video; API-ul răspunde 403 | | | |
| VA-10 | Programare ONLINE confirmată, în interval | Pacientul intră, iese și intră din nou. Medicul intră, salvează notița de consultație în timpul apelului (programarea devine COMPLETED) și reintră | Pacientul reintră fără probleme; medicul poate reintra cât timp e în interval | | | |

---

## Source: `docs/openapi.yaml`

```yaml
openapi: 3.0.3
info:
  title: MedConnect API - demo flow contract
  version: 0.1.0
  description: |
    Contract for the demo flow, so the frontend can work on a mock server while the backend is still being built.
    It only covers: register/login, doctor search, free slots, booking, doctor confirm/reject, notes with recommendations and the patient history.

    Routes marked with `x-status: planned` are not in the backend yet.
    The real source of truth is the Swagger from the backend (`/api/docs-json`), so update this file if the routes change.
    Auth is done with the httpOnly cookie `medconnect_auth_token`. All routes start with `/api`.

    Mock server: `npm run mock:api` (port 4010).
servers:
  - url: http://localhost:4010
    description: Mock server (npm run mock:api)
  - url: http://localhost:4000
    description: Local backend
tags:
  - name: Auth
  - name: Users
  - name: Specialties
  - name: Doctors
  - name: Appointments
  - name: AI
  - name: Users
  - name: Admin
security:
  - cookieAuth: []
paths:
  /api/auth/register/patient:
    post:
      tags: [Auth]
      summary: Register patient
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/RegisterPatient' }
      responses:
        '201':
          description: Account created, sets the auth cookie
          content:
            application/json:
              schema: { $ref: '#/components/schemas/AuthResponse' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/auth/login:
    post:
      tags: [Auth]
      summary: Login
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/Login' }
      responses:
        '200':
          description: Logged in, sets the auth cookie
          content:
            application/json:
              schema: { $ref: '#/components/schemas/AuthResponse' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '429':
          description: Too many login attempts from this IP (LOGIN_RATE_LIMIT per minute, default 10)
          headers:
            Retry-After:
              description: Seconds until a new attempt is allowed
              schema: { type: integer }
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
  /api/auth/logout:
    post:
      tags: [Auth]
      summary: Logout
      responses:
        '200':
          description: Cookie cleared
          content:
            application/json:
              schema:
                type: object
                properties:
                  message: { type: string, example: Logged out successfully }
  /api/auth/forgot-password:
    post:
      tags: [Auth]
      summary: Request a password reset link by email
      description: >-
        Always answers 200 with the same message, whether the account exists or not.
        If it exists, previous unused links are invalidated and a new single-use link
        (valid PASSWORD_RESET_TTL_MINUTES, default 30) is emailed to
        FRONTEND_URL/reset-password?token=...
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [email]
              properties:
                email: { type: string, format: email }
      responses:
        '200':
          description: Request accepted
          content:
            application/json:
              schema:
                type: object
                properties:
                  message:
                    type: string
                    example: Dacă există un cont pentru această adresă, vei primi un email cu instrucțiuni.
        '400': { $ref: '#/components/responses/BadRequest' }
        '429':
          description: Too many requests from this IP (LOGIN_RATE_LIMIT per minute, default 10)
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
  /api/auth/reset-password:
    post:
      tags: [Auth]
      summary: Set a new password with a reset link token
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [token, password]
              properties:
                token: { type: string, description: Token from the emailed link }
                password:
                  type: string
                  minLength: 8
                  description: Same rule as registration (at least 8 characters, one uppercase letter, one digit)
      responses:
        '200':
          description: Password changed, the link can no longer be used
          content:
            application/json:
              schema:
                type: object
                properties:
                  message: { type: string, example: Parola a fost schimbată. Te poți autentifica. }
        '400':
          description: Weak password, or the link is invalid, expired or already used
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
        '429':
          description: Too many requests from this IP (LOGIN_RATE_LIMIT per minute, default 10)
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
  /api/auth/me:
    get:
      tags: [Auth]
      summary: Current user
      responses:
        '200':
          description: The logged in user
          content:
            application/json:
              schema:
                type: object
                properties:
                  user: { $ref: '#/components/schemas/User' }
        '401': { $ref: '#/components/responses/Unauthorized' }
  /api/users/me/export:
    get:
      tags: [Users]
      summary: Export my personal data (GDPR)
      description: |
        Any role. Returns everything stored about the logged in user as a downloadable JSON file:
        account (no password hash), consent with its date, medical record, own appointments
        (doctor, specialty, status, times, price, type and the patient-visible part of the notes:
        diagnosis, recommendations, aiSummary; never the doctor's clinicalNotes) and own reviews.
        Doctors also get their doctorProfile, without any data about their patients.
      responses:
        '200':
          description: The export file
          headers:
            Content-Disposition:
              description: Download as a file
              schema: { type: string, example: 'attachment; filename="medconnect-export-2026-12-07.json"' }
          content:
            application/json:
              schema: { $ref: '#/components/schemas/DataExport' }
        '401': { $ref: '#/components/responses/Unauthorized' }
  /api/users/me:
    delete:
      tags: [Users]
      summary: Delete my account (patients only)
      description: |
        Requires the current password. In one transaction: future PENDING/CONFIRMED appointments are
        cancelled (reason "Cont șters de pacient"), the medical record and reviews are deleted and the
        user is anonymized (not removed, so past appointments and their notes stay for medical
        integrity). The auth cookie is cleared and older tokens of this account stop working.
        Doctor and admin accounts are deleted through an administrator (403).
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [password]
              properties:
                password: { type: string, example: Parola123 }
      responses:
        '200':
          description: Account deleted, cookie cleared
          content:
            application/json:
              schema:
                type: object
                properties:
                  message: { type: string, example: Contul a fost șters. Datele personale au fost eliminate, iar istoricul consultațiilor a fost anonimizat. }
                  cancelledAppointments: { type: integer, example: 1 }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401':
          description: Not logged in, or wrong password
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/specialties:
    get:
      tags: [Specialties]
      summary: List specialties
      security: []
      responses:
        '200':
          description: Specialties sorted by name
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Specialty' }
    post:
      tags: [Specialties]
      summary: Add a specialty (admin)
      description: The name must be unique, the letter case is ignored. A name that exists already returns 409.
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name]
              properties:
                name: { type: string, minLength: 2, maxLength: 80, example: Urologie }
                description: { type: string, maxLength: 300, nullable: true }
      responses:
        '201':
          description: Specialty created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Specialty' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/specialties/{id}:
    patch:
      tags: [Specialties]
      summary: Edit a specialty (admin)
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                name: { type: string, minLength: 2, maxLength: 80 }
                description: { type: string, maxLength: 300, nullable: true }
      responses:
        '200':
          description: Specialty updated
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Specialty' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
    delete:
      tags: [Specialties]
      summary: Delete a specialty (admin)
      description: A specialty used by doctors or appointments cannot be deleted (409).
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: Specialty deleted
          content:
            application/json:
              schema:
                type: object
                properties:
                  deleted: { type: boolean, example: true }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/doctors/me/weekly-schedule:
    get:
      tags: [Doctors]
      summary: Weekly working schedule of the logged in doctor (task #97)
      description: 'Sorted Monday to Sunday, then by start time. Empty list when no schedule is set. Legacy break rows (isBreak: true) are not returned.'
      responses:
        '200':
          description: Working intervals
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/WeeklyScheduleSlot' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
    put:
      tags: [Doctors]
      summary: Replace the whole weekly schedule (atomic)
      description: |
        Times are local (Europe/Bucharest), `HH:mm`, minutes multiple of 5.
        End must be strictly after start, intervals of the same day must not overlap (adjacent ones are fine),
        `isBreak: true` is rejected. `slots: []` clears the schedule. Existing appointments are not affected.
        Concurrent replacements for the same doctor are serialized. Validation messages are prefixed with the
        offending field path, e.g. `slots.1.endTime: ...`.
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [slots]
              properties:
                slots:
                  type: array
                  items:
                    type: object
                    required: [dayOfWeek, startTime, endTime]
                    properties:
                      dayOfWeek: { $ref: '#/components/schemas/DayOfWeek' }
                      startTime: { type: string, example: '08:00' }
                      endTime: { type: string, example: '12:00' }
      responses:
        '200':
          description: The saved schedule, sorted
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/WeeklyScheduleSlot' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/doctors/me/consultation-types:
    get:
      tags: [Doctors]
      summary: Consultation types of the logged in doctor (task #101)
      description: Role DOCTOR only. Sorted by type.
      responses:
        '200':
          description: Consultation types with duration and price
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/ConsultationTypeRecord' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
    post:
      tags: [Doctors]
      summary: Add a consultation type
      description: Role DOCTOR only. A doctor has at most one entry per type (409 when it already exists).
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [type, durationMinutes, price]
              properties:
                type: { $ref: '#/components/schemas/ConsultationType' }
                durationMinutes: { type: integer, minimum: 5, maximum: 240, example: 30 }
                price: { type: number, minimum: 0, maximum: 100000, example: 250 }
      responses:
        '201':
          description: The created consultation type
          content:
            application/json:
              schema: { $ref: '#/components/schemas/ConsultationTypeRecord' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/doctors/me/consultation-types/{id}:
    put:
      tags: [Doctors]
      summary: Update duration and/or price of a consultation type
      description: Role DOCTOR only, own types only. Existing appointments keep their interval; the new duration applies to future ones.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              minProperties: 1
              properties:
                durationMinutes: { type: integer, minimum: 5, maximum: 240, example: 45 }
                price: { type: number, minimum: 0, maximum: 100000, example: 300 }
      responses:
        '200':
          description: The updated consultation type
          content:
            application/json:
              schema: { $ref: '#/components/schemas/ConsultationTypeRecord' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
    delete:
      tags: [Doctors]
      summary: Delete a consultation type
      description: Role DOCTOR only, own types only. Refused with 409 while there are upcoming pending or confirmed appointments of that type.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: Deleted
          content:
            application/json:
              schema:
                type: object
                properties:
                  deleted: { type: boolean, example: true }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/doctors/search:
    get:
      tags: [Doctors]
      summary: Search approved doctors (specialty, name, city, consultation type)
      description: Doctors that are not approved or are suspended never show up in the results.
      security: []
      parameters:
        - { name: query, in: query, schema: { type: string }, description: Doctor or clinic name }
        - { name: specialtyId, in: query, schema: { type: string } }
        - { name: city, in: query, schema: { type: string } }
        - { name: consultationType, in: query, schema: { $ref: '#/components/schemas/ConsultationType' }, description: 'Only doctors offering this consultation type. Combined with the other filters (AND) before pagination. Omitted or empty means no filter; any other value is rejected with 400.' }
        - { name: page, in: query, schema: { type: integer, minimum: 1, default: 1 } }
        - { name: limit, in: query, schema: { type: integer, minimum: 1, maximum: 50, default: 10 } }
        - { name: sort, in: query, schema: { type: string, enum: [name_asc, name_desc], default: name_asc }, description: 'Sort by last name, then first name; ties are broken by id ascending so pages are stable' }
      responses:
        '200':
          description: Page of results
          content:
            application/json:
              schema:
                type: object
                properties:
                  data:
                    type: array
                    items: { $ref: '#/components/schemas/DoctorProfile' }
                  meta: { $ref: '#/components/schemas/PageMeta' }
        '400': { $ref: '#/components/responses/BadRequest' }
  /api/doctors/{id}:
    get:
      tags: [Doctors]
      summary: Full doctor profile
      security: []
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: The doctor profile
          content:
            application/json:
              schema: { $ref: '#/components/schemas/DoctorProfile' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/doctors/me/breaks:
    get:
      tags: [Doctors]
      summary: Daily breaks of the logged in doctor
      responses:
        '200':
          description: List
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Break' }
    post:
      tags: [Doctors]
      summary: Add one
      description: A break cannot overlap another break on the same day. The calendar offers no slot that touches a break.
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/BreakInput' }
      responses:
        '201':
          description: Created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Break' }
        '400': { description: Invalid data }
        '403': { $ref: '#/components/responses/Forbidden' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/doctors/me/breaks/{id}:
    patch:
      tags: [Doctors]
      summary: Change one
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/BreakInput' }
      responses:
        '200':
          description: Updated
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Break' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
    delete:
      tags: [Doctors]
      summary: Delete one
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: Deleted
          content:
            application/json:
              schema:
                type: object
                properties:
                  deleted: { type: boolean, example: true }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/doctors/me/leaves:
    get:
      tags: [Doctors]
      summary: Leave days of the logged in doctor
      responses:
        '200':
          description: List
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Leave' }
    post:
      tags: [Doctors]
      summary: Add one
      description: Dates are included. A leave cannot overlap another leave or end in the past. The calendar returns no slots in these days.
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/LeaveInput' }
      responses:
        '201':
          description: Created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Leave' }
        '400': { description: Invalid data }
        '403': { $ref: '#/components/responses/Forbidden' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/doctors/me/leaves/{id}:
    patch:
      tags: [Doctors]
      summary: Change one
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/LeaveInput' }
      responses:
        '200':
          description: Updated
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Leave' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
    delete:
      tags: [Doctors]
      summary: Delete one
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: Deleted
          content:
            application/json:
              schema:
                type: object
                properties:
                  deleted: { type: boolean, example: true }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/doctors/{id}/availability:
    get:
      tags: [Doctors]
      summary: Free and busy slots of a doctor
      description: Built from the weekly schedule (breaks are skipped) and the existing appointments. Past slots are not returned. Range is at most 31 days.
      security: []
      parameters:
        - { $ref: '#/components/parameters/Id' }
        - { name: from, in: query, required: true, schema: { type: string, format: date }, example: '2026-11-16' }
        - { name: to, in: query, required: true, schema: { type: string, format: date }, example: '2026-11-22' }
        - { name: type, in: query, required: true, schema: { $ref: '#/components/schemas/ConsultationType' }, description: The slot length depends on the consultation type }
      responses:
        '200':
          description: Slots in the interval
          content:
            application/json:
              schema:
                type: object
                properties:
                  doctorId: { type: string, format: uuid }
                  type: { $ref: '#/components/schemas/ConsultationType' }
                  durationMinutes: { type: integer, example: 20 }
                  slots:
                    type: array
                    items: { $ref: '#/components/schemas/Slot' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/doctors/patients/{patientId}/medical-record:
    get:
      tags: [Doctors]
      summary: Medical record of a patient (doctor)
      description: |
        Doctors only. Allowed when the doctor has a profile and at least one PENDING, CONFIRMED or COMPLETED
        appointment with the patient. Otherwise 403, including when the patientId does not exist or is malformed
        (a missing patient is 403, not 404, so ids cannot be enumerated). 404 only after access passed, when the
        user no longer exists or is not a patient. Read-only; a patient without a record row gets empty lists.
      parameters:
        - { name: patientId, in: path, required: true, schema: { type: string }, description: User id of the patient }
      responses:
        '200':
          description: The medical record
          content:
            application/json:
              schema: { $ref: '#/components/schemas/MedicalRecordView' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/appointments:
    post:
      tags: [Appointments]
      summary: Create appointment (patient)
      description: A slot that is already taken returns 409 (database constraint).
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/CreateAppointment' }
      responses:
        '201':
          description: Appointment created with status PENDING
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '409': { $ref: '#/components/responses/Conflict' }
        '401': { $ref: '#/components/responses/Unauthorized' }
  /api/payments/setup-intent:
    post:
      tags: [Payments]
      summary: Create a Stripe test SetupIntent for an online appointment
      description: Requires patient authentication. Setup does not charge. Returns the Stripe client secret and test publishable key.
      responses:
        '201':
          description: Stripe test SetupIntent created; never a charge
          content:
            application/json:
              schema:
                type: object
                required: [setupIntentId, clientSecret, publishableKey]
                properties:
                  setupIntentId: { type: string, pattern: '^seti_' }
                  clientSecret: { type: string }
                  publishableKey: { type: string, pattern: '^pk_test_' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/payments/stripe-webhook:
    post:
      tags: [Payments]
      summary: Stripe signed test webhook
      description: Public to Stripe; raw body signature is verified and event IDs are deduplicated.
      security: []
      parameters:
        - { name: stripe-signature, in: header, required: true, schema: { type: string } }
      responses:
        '201': { description: Event accepted }
        '400': { $ref: '#/components/responses/BadRequest' }
  /api/appointments/{id}/payment-retry:
    post:
      tags: [Payments]
      summary: Retry payment for an already-approved appointment (patient)
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '201': { description: Payment retried or client secret returned for required authentication }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/appointments/{id}/payment-method:
    post:
      tags: [Payments]
      summary: Replace saved test payment method for an approved appointment
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [setupIntentId]
              properties:
                setupIntentId: { type: string, pattern: '^seti_' }
      responses:
        '201': { description: Verified test payment method updated }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/appointments/{id}/clinic-paid:
    patch:
      tags: [Payments]
      summary: Record clinic payment as the assigned doctor
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200': { description: Clinic payment recorded with doctor and timestamp }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/appointments/my-patient:
    get:
      tags: [Appointments]
      summary: Appointment history of the patient (with recommendations)
      responses:
        '200':
          description: Upcoming and past appointments
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Appointment' }
  /api/appointments/my-doctor:
    get:
      tags: [Appointments]
      summary: Doctor agenda
      responses:
        '200':
          description: Appointments of the logged in doctor
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/appointments/{id}/cancel:
    patch:
      tags: [Appointments]
      summary: Cancel an own appointment (patient)
      description: Only a pending or confirmed appointment that did not start yet. Reminders are not sent after this.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                reason: { type: string, maxLength: 500, example: I cannot come }
      responses:
        '200':
          description: Appointment cancelled
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/appointments/{id}/doctor-cancel:
    patch:
      tags: [Appointments]
      summary: Cancel an appointment as its doctor; paid online appointments receive full refunds
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200': { description: Appointment cancelled; refund state is tracked separately }
        '403': { $ref: '#/components/responses/Forbidden' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/appointments/{id}/reschedule:
    patch:
      tags: [Appointments]
      summary: Move an own appointment to another time (patient)
      description: The length stays the same and the status goes back to PENDING, so the doctor confirms the new time. A time that overlaps another appointment returns 409.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [startTime]
              properties:
                startTime: { type: string, format: date-time, example: '2026-11-18T08:00:00.000Z' }
      responses:
        '200':
          description: Appointment moved
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/appointments/{id}/confirm:
    patch:
      tags: [Appointments]
      summary: Confirm appointment (only the doctor of the appointment)
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: Appointment confirmed
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/appointments/{id}/reject:
    patch:
      tags: [Appointments]
      summary: Reject appointment (only the doctor of the appointment)
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                reason: { type: string, example: The doctor is on vacation }
      responses:
        '200':
          description: Appointment rejected
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/appointments/{id}/doctor-cancel:
    patch:
      tags: [Appointments]
      summary: Cancel an upcoming appointment (doctor)
      description: Only the doctor of a pending or confirmed appointment can cancel it before it starts. The patient receives an email.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                reason: { type: string, maxLength: 500 }
      responses:
        '200':
          description: Appointment cancelled
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/appointments/{id}/doctor-reschedule:
    patch:
      tags: [Appointments]
      summary: Reschedule an upcoming appointment (doctor)
      description: Only the doctor of a pending or confirmed appointment can move it before it starts. Duration and status are preserved; the patient receives an email with both times.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [startTime]
              properties:
                startTime: { type: string, format: date-time }
      responses:
        '200':
          description: Appointment rescheduled
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Appointment' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/appointments/{id}/notes:
    post:
      tags: [Appointments]
      summary: Consultation note with recommendations (doctor)
      description: |
        Create or update (one note per appointment). Only for a CONFIRMED or COMPLETED appointment that already started;
        saving on a CONFIRMED one sets it to COMPLETED. aiSummary is saved when sent and reset to null when missing or null.
        The patient sees diagnosis and recommendations, clinicalNotes stays private.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/ConsultationNoteInput' }
      responses:
        '201':
          description: Note saved
          content:
            application/json:
              schema: { $ref: '#/components/schemas/ConsultationNote' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
    get:
      tags: [Appointments]
      summary: Read the consultation note (doctor or patient of the appointment)
      description: The doctor gets the full note, the patient gets it without clinicalNotes.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '200':
          description: The note (full for the doctor, PatientConsultationNote for the patient)
          content:
            application/json:
              schema:
                oneOf:
                  - $ref: '#/components/schemas/ConsultationNote'
                  - $ref: '#/components/schemas/PatientConsultationNote'
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
    delete:
      tags: [Appointments]
      summary: Delete the consultation note (doctor of the appointment)
      description: The appointment status does not change.
      parameters:
        - { $ref: '#/components/parameters/Id' }
      responses:
        '204': { description: Note deleted }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
  /api/ai/summarize:
    post:
      tags: [AI]
      summary: Patient-friendly consultation summary for an appointment (doctor or patient of it)
      description: |
        Needs a session; only the doctor and the patient of the appointment (admin, other doctors and other patients get 403).
        Checks run in this order: appointment exists (404), access (403), then status or note (409, 400, 404).
        The generator only receives diagnosis and recommendations, never clinicalNotes or identifying data.

        **Generate (no diagnosis/recommendations)**: builds the summary from the saved note and saves it in aiSummary (`persisted: true`).
        The doctor always regenerates and overwrites. The patient gets the existing aiSummary unchanged, and only generates when it is null.
        404 when the note does not exist.

        **Draft preview (diagnosis and recommendations sent together, doctor only)**: returns the summary without saving (`persisted: false`).
        The note may not exist yet. Same rules as saving a note: 409 when the appointment is not CONFIRMED or COMPLETED, 400 when it has not started.
        The patient gets 403. To save an edited summary send it as `aiSummary` in `POST /api/appointments/{id}/notes`.
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/AiSummarizeInput' }
      responses:
        '200':
          description: Summary generated
          content:
            application/json:
              schema: { $ref: '#/components/schemas/AiSummarizeResponse' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { $ref: '#/components/responses/Conflict' }
  /api/users/medical-record:
    get:
      tags: [Users]
      summary: Own medical record (patient)
      description: |
        Patients only. A patient without a record row gets empty lists and updatedAt null; nothing is written.
        Doctors and admins get 403.
      responses:
        '200':
          description: The medical record
          content:
            application/json:
              schema: { $ref: '#/components/schemas/MedicalRecordView' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
        '404': { $ref: '#/components/responses/NotFound' }
    put:
      tags: [Users]
      summary: Update own medical record (patient)
      description: |
        Patients only. Replaces the three lists (upsert). Items are trimmed and de-duplicated; empty items,
        items over 100 characters, lists over 30 items and unknown fields are rejected.
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/MedicalRecordInput' }
      responses:
        '200':
          description: The saved medical record
          content:
            application/json:
              schema: { $ref: '#/components/schemas/MedicalRecordView' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/admin/pending-doctors:
    get:
      tags: [Admin]
      summary: Pending doctors
      responses:
        '200':
          description: Doctors with status PENDING
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/DoctorProfile' }
        '403': { $ref: '#/components/responses/Forbidden' }
  /api/admin/doctors/{id}/status:
    patch:
      tags: [Admin]
      summary: Approve or suspend a doctor
      parameters:
        - { $ref: '#/components/parameters/Id' }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [status]
              properties:
                status: { $ref: '#/components/schemas/DoctorApprovalStatus' }
      responses:
        '200':
          description: Status updated
          content:
            application/json:
              schema: { $ref: '#/components/schemas/DoctorProfile' }
        '403': { $ref: '#/components/responses/Forbidden' }
components:
  securitySchemes:
    cookieAuth:
      type: apiKey
      in: cookie
      name: medconnect_auth_token
  parameters:
    Id:
      name: id
      in: path
      required: true
      schema: { type: string, format: uuid }
      example: 3f2b8c1e-6a4d-4e0a-9b57-0c1d2e3f4a5b
  responses:
    BadRequest:
      description: Invalid input (e.g. malformed email or missing fields)
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    Unauthorized:
      description: Not logged in
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    Forbidden:
      description: Wrong role or not the owner
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    NotFound:
      description: Not found
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    Conflict:
      description: Conflict (email already used or slot already taken)
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
  schemas:
    Error:
      type: object
      properties:
        statusCode: { type: integer, example: 409 }
        timestamp: { type: string, format: date-time }
        message: { type: string, example: The selected slot overlaps with another appointment of the doctor. }
    UserRole: { type: string, enum: [PATIENT, DOCTOR, ADMIN] }
    DayOfWeek: { type: string, enum: [MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY, SUNDAY] }
    BreakInput:
      type: object
      required: [dayOfWeek, startTime, endTime]
      properties:
        dayOfWeek: { $ref: '#/components/schemas/DayOfWeek' }
        startTime: { type: string, example: '12:00' }
        endTime: { type: string, example: '13:00' }
    Break:
      allOf:
        - { $ref: '#/components/schemas/BreakInput' }
        - type: object
          properties:
            id: { type: string, format: uuid }
            doctorId: { type: string, format: uuid }
    LeaveInput:
      type: object
      required: [startDate, endDate]
      properties:
        startDate: { type: string, format: date, example: '2026-12-24' }
        endDate: { type: string, format: date, example: '2026-12-31' }
        reason: { type: string, nullable: true, maxLength: 200, example: Holiday }
    Leave:
      allOf:
        - { $ref: '#/components/schemas/LeaveInput' }
        - type: object
          properties:
            id: { type: string, format: uuid }
    WeeklyScheduleSlot:
      type: object
      properties:
        id: { type: string, format: uuid }
        doctorId: { type: string, format: uuid }
        dayOfWeek: { $ref: '#/components/schemas/DayOfWeek' }
        startTime: { type: string, example: '08:00' }
        endTime: { type: string, example: '12:00' }
        isBreak: { type: boolean, example: false }
    DoctorApprovalStatus: { type: string, enum: [PENDING, APPROVED, SUSPENDED] }
    ConsultationType: { type: string, enum: [IN_PERSON, ONLINE] }
    AppointmentStatus: { type: string, enum: [PENDING, CONFIRMED, REJECTED, CANCELLED, COMPLETED] }
    PaymentStatus: { type: string, enum: [METHOD_REQUIRED, AWAITING_APPROVAL, PAYMENT_DUE_AT_CLINIC, PROCESSING, REQUIRES_ACTION, PAID, PAYMENT_FAILED, REFUND_PENDING, REFUNDED, REFUND_FAILED, NOT_CHARGED] }
    User:
      type: object
      required: [id, email, firstName, lastName, role]
      properties:
        id: { type: string, format: uuid, example: 7c9e6679-7425-40de-944b-e07fc1f90ae7 }
        email: { type: string, format: email, example: pacient@medconnect.local }
        firstName: { type: string, example: Ioan }
        lastName: { type: string, example: Popa }
        phoneNumber: { type: string, nullable: true, example: '+40721000111' }
        role: { $ref: '#/components/schemas/UserRole' }
        gdprConsent: { type: boolean, example: true }
    DataExport:
      type: object
      properties:
        exportedAt: { type: string, format: date-time }
        account:
          type: object
          properties:
            id: { type: string, format: uuid }
            email: { type: string, format: email }
            firstName: { type: string }
            lastName: { type: string }
            phoneNumber: { type: string, nullable: true }
            role: { $ref: '#/components/schemas/UserRole' }
            createdAt: { type: string, format: date-time }
            updatedAt: { type: string, format: date-time }
        consent:
          type: object
          properties:
            gdprConsent: { type: boolean, example: true }
            gdprConsentAt: { type: string, format: date-time, nullable: true }
        medicalRecord:
          type: object
          nullable: true
          properties:
            allergies: { type: array, items: { type: string } }
            chronicConditions: { type: array, items: { type: string } }
            currentMedications: { type: array, items: { type: string } }
            updatedAt: { type: string, format: date-time }
        appointments:
          type: array
          items:
            type: object
            properties:
              id: { type: string, format: uuid }
              doctor:
                type: object
                properties:
                  name: { type: string, example: Ana Ionescu }
                  clinicName: { type: string }
                  city: { type: string }
              specialty: { type: string, example: Cardiologie }
              type: { $ref: '#/components/schemas/ConsultationType' }
              status: { $ref: '#/components/schemas/AppointmentStatus' }
              startTime: { type: string, format: date-time }
              endTime: { type: string, format: date-time }
              price: { type: string, example: '120' }
              cancellationReason: { type: string, nullable: true }
              createdAt: { type: string, format: date-time }
              consultationNote:
                type: object
                nullable: true
                properties:
                  diagnosis: { type: string }
                  recommendations: { type: string }
                  aiSummary: { type: string, nullable: true }
                  createdAt: { type: string, format: date-time }
                  updatedAt: { type: string, format: date-time }
        reviews:
          type: array
          items:
            type: object
            properties:
              id: { type: string, format: uuid }
              doctor: { type: string, example: Ana Ionescu }
              rating: { type: integer, minimum: 1, maximum: 5 }
              comment: { type: string, nullable: true }
              createdAt: { type: string, format: date-time }
        doctorProfile:
          type: object
          description: Only for doctors
          properties:
            clinicName: { type: string }
            city: { type: string }
            experienceYears: { type: integer }
            consultationFee: { type: string, example: '150' }
            approvalStatus: { $ref: '#/components/schemas/DoctorApprovalStatus' }
            bio: { type: string, nullable: true }
            specialties: { type: array, items: { type: string } }
            consultationTypes:
              type: array
              items:
                type: object
                properties:
                  type: { $ref: '#/components/schemas/ConsultationType' }
                  durationMinutes: { type: integer }
                  price: { type: string }
            weeklySchedules:
              type: array
              items:
                type: object
                properties:
                  dayOfWeek: { $ref: '#/components/schemas/DayOfWeek' }
                  startTime: { type: string }
                  endTime: { type: string }
                  isBreak: { type: boolean }
    AuthResponse:
      type: object
      properties:
        user: { $ref: '#/components/schemas/User' }
        message: { type: string, example: Login successful }
    Login:
      type: object
      required: [email, password]
      properties:
        email: { type: string, format: email, example: pacient@medconnect.local }
        password: { type: string, minLength: 1, example: Parola123! }
    RegisterPatient:
      type: object
      required: [email, password, firstName, lastName, gdprConsent]
      properties:
        email: { type: string, format: email }
        password: { type: string, minLength: 8, description: At least 8 characters, one uppercase letter and one digit }
        firstName: { type: string, minLength: 2 }
        lastName: { type: string, minLength: 2 }
        phoneNumber: { type: string }
        gdprConsent: { type: boolean, enum: [true] }
    Specialty:
      type: object
      required: [id, name]
      properties:
        id: { type: string, format: uuid, example: 0b8a3e0c-1d3f-4b6e-8a52-2c4d6e8f1a3b }
        name: { type: string, example: Cardiologie }
        description: { type: string, nullable: true, example: Diagnosis and treatment of heart problems }
    ConsultationTypeConfig:
      type: object
      properties:
        type: { $ref: '#/components/schemas/ConsultationType' }
        durationMinutes: { type: integer, example: 30 }
        price: { type: number, example: 250 }
    ConsultationTypeRecord:
      type: object
      required: [id, doctorId, type, durationMinutes, price]
      properties:
        id: { type: string, format: uuid }
        doctorId: { type: string, format: uuid }
        type: { $ref: '#/components/schemas/ConsultationType' }
        durationMinutes: { type: integer, minimum: 5, maximum: 240, example: 30 }
        price: { type: string, example: '250', description: 'Decimal(10,2) serialized as a string by Prisma' }
    DoctorProfile:
      type: object
      required: [id, clinicName, city, approvalStatus]
      properties:
        id: { type: string, format: uuid, example: 3f2b8c1e-6a4d-4e0a-9b57-0c1d2e3f4a5b }
        clinicName: { type: string, example: CardioMed Center }
        city: { type: string, example: București }
        experienceYears: { type: integer, example: 12 }
        consultationFee: { type: number, example: 250 }
        bio: { type: string, nullable: true, example: Senior cardiologist with more than 12 years of experience. }
        approvalStatus: { allOf: [{ $ref: '#/components/schemas/DoctorApprovalStatus' }], example: APPROVED }
        user:
          type: object
          properties:
            id: { type: string, format: uuid }
            firstName: { type: string, example: Andrei }
            lastName: { type: string, example: Popescu }
        specialties:
          type: array
          items:
            type: object
            properties:
              specialty: { $ref: '#/components/schemas/Specialty' }
        consultationTypes:
          type: array
          items: { $ref: '#/components/schemas/ConsultationTypeConfig' }
    PageMeta:
      type: object
      properties:
        total: { type: integer, example: 1 }
        page: { type: integer, example: 1 }
        limit: { type: integer, example: 10 }
        totalPages: { type: integer, example: 1 }
    Slot:
      type: object
      required: [startTime, endTime, status]
      properties:
        startTime: { type: string, format: date-time, example: '2026-11-16T08:00:00.000Z' }
        endTime: { type: string, format: date-time, example: '2026-11-16T08:20:00.000Z' }
        status: { type: string, enum: [FREE, BUSY] }
    CreateAppointment:
      type: object
      required: [doctorId, specialtyId, type, startTime]
      properties:
        doctorId: { type: string, format: uuid }
        specialtyId: { type: string, format: uuid }
        type: { $ref: '#/components/schemas/ConsultationType' }
        startTime: { type: string, format: date-time, description: Start time (UTC) }
        setupIntentId: { type: string, pattern: '^seti_', description: Required for online requests; verify only, never a browser amount }
    Appointment:
      type: object
      required: [id, doctorId, patientId, status, type, startTime, endTime]
      properties:
        id: { type: string, format: uuid, example: 9d1f2a3b-4c5d-4e6f-8a7b-0c9d8e7f6a5b }
        patientId: { type: string, format: uuid }
        doctorId: { type: string, format: uuid }
        specialtyId: { type: string, format: uuid }
        type: { $ref: '#/components/schemas/ConsultationType' }
        status: { $ref: '#/components/schemas/AppointmentStatus' }
        startTime: { type: string, format: date-time, example: '2026-11-16T08:00:00.000Z' }
        endTime: { type: string, format: date-time, example: '2026-11-16T08:20:00.000Z' }
        price: { type: number, example: 180 }
        currency: { type: string, example: ron }
        paymentStatus: { $ref: '#/components/schemas/PaymentStatus' }
        stripePaymentIntentId: { type: string, nullable: true, description: Provider reference for the test Dashboard }
        paymentCardBrand: { type: string, nullable: true }
        paymentCardLast4: { type: string, nullable: true, example: '4242' }
        videoRoomUrl: { type: string, nullable: true, example: 'https://meet.jit.si/medconnect-3f2b8c1e-1731225600000' }
        cancellationReason: { type: string, nullable: true }
        consultationNote: { $ref: '#/components/schemas/PatientConsultationNote' }
    ConsultationNoteInput:
      type: object
      required: [diagnosis, recommendations]
      properties:
        diagnosis: { type: string, minLength: 2, maxLength: 500 }
        clinicalNotes: { type: string, maxLength: 5000 }
        recommendations: { type: string, minLength: 5, maxLength: 5000 }
        aiSummary:
          type: string
          nullable: true
          minLength: 1
          maxLength: 2000
          description: Optional AI summary, possibly edited by the doctor. Missing or null saves null.
    AiSummarizeInput:
      type: object
      additionalProperties: false
      required: [appointmentId]
      description: diagnosis and recommendations are sent together or not at all (draft preview).
      properties:
        appointmentId: { type: string, format: uuid }
        diagnosis: { type: string, minLength: 2, maxLength: 500 }
        recommendations: { type: string, minLength: 5, maxLength: 5000 }
    AiSummarizeResponse:
      type: object
      properties:
        appointmentId: { type: string, format: uuid }
        summary: { type: string }
        disclaimer: { type: string }
        persisted: { type: boolean, description: 'true when the summary is saved in the note, false for a draft preview' }
    ConsultationNote:
      type: object
      properties:
        id: { type: string, format: uuid }
        appointmentId: { type: string, format: uuid }
        diagnosis: { type: string, example: Stage 1 hypertension }
        recommendations: { type: string, example: Eat less salt and exercise 30 minutes a day. }
        clinicalNotes: { type: string, description: 'Private, only the doctor sees it' }
        aiSummary: { type: string, nullable: true, description: 'Null until generated (POST /api/ai/summarize) or sent with the note; reset to null when a note is saved without one' }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
    PatientConsultationNote:
      type: object
      description: 'What the patient sees, never clinicalNotes'
      properties:
        diagnosis: { type: string }
        recommendations: { type: string }
        aiSummary: { type: string, nullable: true }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
    MedicalRecordInput:
      type: object
      additionalProperties: false
      required: [allergies, chronicConditions, currentMedications]
      properties:
        allergies: { $ref: '#/components/schemas/MedicalRecordList' }
        chronicConditions: { $ref: '#/components/schemas/MedicalRecordList' }
        currentMedications: { $ref: '#/components/schemas/MedicalRecordList' }
    MedicalRecordList:
      type: array
      maxItems: 30
      items: { type: string, minLength: 1, maxLength: 100 }
      example: [Penicilină, Polen]
    MedicalRecordView:
      type: object
      required: [patientId, patient, allergies, chronicConditions, currentMedications, updatedAt]
      properties:
        patientId: { type: string, format: uuid }
        patient:
          type: object
          properties:
            firstName: { type: string, example: Ioan }
            lastName: { type: string, example: Popa }
        allergies: { $ref: '#/components/schemas/MedicalRecordList' }
        chronicConditions: { $ref: '#/components/schemas/MedicalRecordList' }
        currentMedications: { $ref: '#/components/schemas/MedicalRecordList' }
        updatedAt: { type: string, format: date-time, nullable: true, description: Null when there is no record row yet }
```

---

## Source: `docs/payment-requirements.md`

# MedConnect appointment payments

**Status:** Implemented for Stripe test mode. No live payments are supported.

## Pricing and payment states

The API uses the appointment's server-calculated `price` snapshot and charges in RON. It never accepts a browser amount as a source of truth. Doctor consultation prices remain authoritative, with the existing 150 RON profile fee as fallback.

Online requests require a Stripe Customer and successful SetupIntent configured for future off-session use before they are sent to the doctor. Setup does not charge. Doctor approval is stored independently from appointment status. The API then creates/confirms a PaymentIntent using an appointment-and-attempt idempotency key. Only a verified `payment_intent.succeeded` webhook sets payment to `PAID` and appointment to `CONFIRMED`. Failed and authentication-required payments stay unconfirmed and cannot access video; the patient can retry/complete authentication without another approval.

Rejection and cancellation before charge set `NOT_CHARGED`. Patient cancellations before the appointment starts follow a full-refund rule. Doctor cancellation before charge has no charge; after payment it requests a full refund. `REFUND_PENDING` remains until a verified `refund.updated` webhook reports success or failure.

In-person appointment requests start `NOT_CHARGED`; once approved they use `PAYMENT_DUE_AT_CLINIC`. They never create Stripe payment methods or charges. The assigned doctor can record clinic payment. The app records the doctor's user ID and timestamp for audit.

Payment status is separate from appointment status. The patient sees a test receipt with amount, state, date, Stripe payment reference, and safe card brand/last four when available. It is clearly labeled as a simulated test payment, not a bank transaction. Stripe's test Dashboard is the authoritative external charge/refund record.

## Stripe test configuration

1. Use a Stripe account in test mode. Copy its test secret (`sk_test_...`) and publishable (`pk_test_...`) keys into `apps/api/.env` as `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY`. The payment service rejects a secret key that is not `sk_test_`; never configure live keys.
2. Apply the migration: `npm run db:deploy` (or `npm run db:migrate` for local development).
3. Install Stripe CLI and run `stripe listen --forward-to localhost:4000/api/payments/stripe-webhook`. Copy the CLI's printed `whsec_...` into `STRIPE_WEBHOOK_SECRET` and restart the API.
4. Forward `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.requires_action`, and `refund.updated`. The webhook verifies Stripe signatures and deduplicates event IDs.
5. In Stripe Elements use the test card `4242 4242 4242 4242`, any future expiry date, and any valid CVC. Never enter real card data in a test transaction.

`apps/api/.env.example` contains fictitious placeholders only. Stripe secret keys stay on the API and are never exposed as `VITE_*` variables. MedConnect stores provider IDs and safe card brand/last four only; card number and CVC go directly to Stripe Elements and are never stored or logged by MedConnect.

## Existing implementation references

- `apps/api/prisma/seed-doctors.ts` — per-type seeded prices.
- `apps/api/prisma/schema.prisma` — pricing snapshot and payment state/provider identifiers.
- `apps/api/src/modules/appointments/appointments.service.ts` — server-side price calculation and appointment lifecycle.
- `apps/api/src/modules/appointments/payments.service.ts` — Stripe SetupIntent, PaymentIntent, refund, and signed webhook handling.

---

## Source: `docs/scrum-workflow-calendar.md`

# Tablă, Ritualuri și Calendarul celor 5 Zile (#90)

**Proiect:** MedConnect  
**Sprint:** Sprint 1 (Fundație)  
**Responsabil:** Matia Opris (PM / Scrum Master)  

---

## 1. Structura Tablei GitHub Projects („Planuri Sprinturi”)

Gestionarea vizuală a taskurilor din repository-ul `MedConnect` este centralizată în GitHub Project-ul **„Planuri Sprinturi”**.

### Coloanele fluxului de lucru (Kanban / Scrum Board):
1. **Backlog:** Toate issue-urile identificate (S1–S7).
2. **Ready for Dev (Todo):** Taskurile prioritizate pentru sprintul curent, care respectă *Definition of Ready* (au specificații clare, criterii de acceptanță și persoană responsabilă alocată).
3. **In Progress:** Taskurile aflate în lucru activ (maximum 1 task / persoană simultan – *WIP Limit: 1*).
4. **In Review / PR:** Pull Request deschis în GitHub, cu teste și lint trecute în CI Actions, așteptând review de la minim un coleg.
5. **Testing / QA:** Funcționalitatea este integrată în `main` sau branch-ul de staging și este verificată funcțional de către Oara (QA).
6. **Done:** Îndeplinește în totalitate *Definition of Done* (cod compilat, teste unitare/integrare trecute, documentație actualizată, merge în `main`).

---

## 2. Ritualurile Echipei

| Ritual | Când & Cât | Participanți | Scop |
| :--- | :--- | :--- | :--- |
| **Daily Standup** | Zilnic, ora 09:30 (15 min) | Toată echipa | Sincronizare pe 3 întrebări: 1. Ce am livrat ieri? 2. Ce fac astăzi? 3. Ce blocaje am? |
| **Sprint Planning** | La începutul fiecărui sprint (1h) | Toată echipa | Estimare pe story points (S=1, M=2, L=3), angajament pe sprint goal, verificare dependențe. |
| **Backlog Refinement** | La mijlocul sprintului (30 min) | Matia, Tech Leads | Descompunerea taskurilor mari pentru sprintul următor (ex: împărțirea #30, #20, #22). |
| **Sprint Review & Demo** | La finalul fiecărui sprint (30 min) | Toată echipa | Demonstrarea funcționalităților reale pe mediul deployat / local. |
| **Retrospectivă** | La finalul sprintului (30 min) | Toată echipa | Analiza procesului: Ce a funcționat bine? Ce putem îmbunătăți? Plan de acțiuni concrete. |

---

## 3. Calendarul de 5 Zile pentru Primul Demo (Z1 – Z5)

Timpul total alocat primului demo este de **5 zile calendaristice**, grupând **Sprinturile 1, 2 și 3** (103 puncte din totalul de 200 al proiectului).

```text
  Z1 (Ziua 1)              Z2 (Ziua 2)              Z3 (Ziua 3)              Z4 (Ziua 4)              Z5 (Ziua 5)
┌────────────────────────┬────────────────────────┬────────────────────────┬────────────────────────┬────────────────────────┐
│  SPRINT 1 (Fundație)   │ S1 Finalizare ➔ S2     │  SPRINT 2 (Medici &    │  SPRINT 3 (Flux Clinic │  S3 Finalizare &       │
│                        │                        │  Agendă)               │  Complet)              │  PRODUCȚIE DEMO        │
│ • Monorepo & CI (#65,#66)• Deploy HTTPS (#67)    │ • Profil medic (#95,#96)• Creare programare(#19)│ • 09:00-12:00: Ultimele│
│ • DB Users & Roles(#61)│ • Seed 1 conturi(#122) │ • Agendă săptămână(#97)│ • Confirmare/refuz(#20)│   integrări în main    │
│ • CSS & Tailwind(#76,#77• Ecrane Auth (#72,#73)  │ • Durate consultații   │ • UI Programări (#22)  │ • 12:00: CODE FREEZE   │
│ • Docker local (#120)  │ • Mock OpenAPI (#121)  │   (#101) & Căutare(#99)│ • Video în programare  │ • 13:00: Dry Run 1     │
│ • Spike Video (#82,#84)├────────────────────────┤ • Interfață Daily video│   (#113,#25)           │ • 14:30: Dry Run 2     │
│ • Setup Teste (#86,#87)│  13:00 Kickoff S2      │   (#111,#112)          │ • Notițe & Recomandări │ • 15:30: Filmare video │
│                        │ • Început S2 backend   │ • Pagină profil (#104) │   (#30, #38)           │ • 16:30: Montaj & Audio│
│                        │                        │ • Seed 2 Medici (#123) │ • Test concurență (#26)│ • 18:00: UPLOAD .MP4   │
└────────────────────────┴────────────────────────┴────────────────────────┴────────────────────────┴────────────────────────┘
```

### Detalierea pe zile și ore:

### **Ziua 1 (Z1) – Fundație Tehnică și Setup**
- **09:30:** Kickoff & Workshop de Backlog (#89).
- **10:00 - 14:00:** Măluțan livrează structura monorepo (#65) și pornește CI (#66); Marchiș pornește migrația users (#61); Bene creează `docker-compose.yml` (#120).
- **14:00 - 18:00:** Isac și Hațegan pun bazele Tailwind și variabilelor CSS (#76, #77); Bochiș finalizează analiza comparativă Jitsi/Daily/Twilio (#82, #83); Oara definește DoD și setup-ul de teste (#86, #87).

### **Ziua 2 (Z2) – Autentificare, Deploy și Tranziția spre S2**
- **09:00 - 12:30:** Marchiș livrează endpoints de Register și Login (#62, #63); Măluțan adaugă guard-ul de roluri (#64); Tătar leagă ecranele de login/register (#72, #73); Măluțan configurează deploy-ul Render cu HTTPS (#67).
- **12:30 - 13:30:** *Sprint Review S1 & Tranziție spre Sprint 2*.
- **13:30 - 18:00:** Bene pornește CRUD profil medic (#95); Marchiș începe schema de agendă săptămânală (#97); Bochiș finalizează interfața VideoProvider (#111).

### **Ziua 3 (Z3) – Medici, Disponibilitate și Căutare (S2)**
- **09:00 - 13:00:** Marchiș termină agenda (#97); Măluțan adaugă tipurile de consultație (#101) și migrația de programări (#68); Tătar lucrează la căutarea medicilor (#102, #103); Isac dezvoltă pagina profilului de medic (#104).
- **13:00 - 17:00:** Bene calculează intervalele libere din agendă (#21); Bochiș livrează integrarea Daily (#112); Marchiș populează Seed 2 cu medici și orare reale (#123); Oara rulează testele de auth și roluri (#114, #115).
- **17:00 - 18:00:** *Refinement Sprint 3 (#117)* condus de Matia: stabilirea scenariului demo (#124) și a ordinii de tăiere.

### **Ziua 4 (Z4) – Fluxul Clinic Complet (S3)**
- **09:00 - 13:00:** Măluțan implementează crearea programării atomice fără suprapuneri (#19); Bene adaugă logica de confirmare/refuz (#20) și serviciul de email (#69, #28); Bochiș leagă camera video de programare (#113, #25).
- **13:00 - 18:00:** Tătar și Isac leagă UI-ul de calendar, rezervare și istoricul pacientului (#22, #24); Hațegan implementează ecranul medicului pentru confirmare și notițe consultație (#23, #32); Marchiș asigură API-ul notițelor și recomandărilor (#30).

### **Ziua 5 (Z5) – Înghețare, Verificare și Înregistrare Demo**
- **09:00 - 12:00:** Ultimele finisaje și bugfix-uri critice; Oara rulează testul de concurență (#26) și smoke testul E2E.
- **12:00 EXACT:** **CODE FREEZE.** Niciun commit sau PR nu mai intră în branch-ul `main`.
- **12:00 - 13:00:** Pregătire mediu: verificare deploy Render și rulare script de seed istoric (NOU-10).
- **13:00 - 14:00:** **Dry Run 1 (Prima repetiție completă)** parcursă cronometrat conform scenariului demo.
- **14:00 - 14:30:** Pauză tehnică și rezolvare anomalii regizorale.
- **14:30 - 15:30:** **Dry Run 2 (A doua repetiție)** – repetiție generală fără întreruperi.
- **15:30 - 16:30:** **Filmare Video Oficial** (OBS Studio, 1080p 30fps).
- **16:30 - 17:30:** Montaj, sincronizare audio, adăugare introducere și export `.mp4`.
- **17:30 - 18:00:** Upload fișier și predare livrabil.

---

## Source: `docs/security-checklist.md`

# Checklist de securitate

> Responsabil: Oara (QA) · Issue: #88 · Se folosește la **fiecare review de PR** care atinge auth, roluri, date personale sau configurare.

Reviewerul bifează doar punctele care se aplică PR-ului. Dacă un punct nu e respectat, PR-ul nu intră în `main`.
Ce e deja implementat în cod e marcat cu ✅; acolo PR-urile noi doar **nu au voie să strice** regula.

## 1. Parole și conturi

- [ ] Parolele se salvează **doar ca hash Argon2** (`argon2.hash`), niciodată în clar sau criptate reversibil. ✅
- [ ] Parola, hash-ul ei și tokenurile de resetare **nu apar** în răspunsurile API, în loguri sau în mesaje de eroare.
- [ ] Login-ul greșit dă **același mesaj generic** pentru email inexistent și parolă greșită (fără enumerare de conturi). ✅
- [ ] Login-ul are **limitare de încercări** (`@nestjs/throttler`, `LOGIN_RATE_LIMIT`). ✅
- [ ] Emailurile se normalizează (trim + lowercase) înainte de căutare și salvare. ✅
- [ ] Tokenurile de resetare a parolei (S5): aleatoare, de unică folosință, cu expirare scurtă, salvate ca hash.

## 2. Sesiune și JWT

- [ ] JWT-ul stă **doar în cookie** `httpOnly`, `SameSite`, `Secure` în producție, niciodată în `localStorage` sau în corpul răspunsului. ✅
- [ ] `JWT_SECRET` vine din variabilă de mediu; aplicația **nu pornește** în producție fără el. ✅
- [ ] Expirarea tokenului e setată (`JWT_EXPIRES_IN`) și cookie-ul expiră odată cu tokenul. ✅
- [ ] Logout-ul șterge cookie-ul cu aceleași opțiuni (`path`, `sameSite`, `secure`) cu care a fost setat.

## 3. Roluri și acces la date

- [ ] Orice endpoint nou care nu e public are **`JwtAuthGuard` + `@Roles(...)`**. Endpointurile publice sunt marcate explicit și justificate în PR.
- [ ] Fără cookie → **401**; cu un rol greșit → **403**. Există un test care verifică asta pentru endpointul nou.
- [ ] **Verificare de proprietar**, nu doar de rol: un pacient vede doar programările lui; un medic vede doar dosarul pacienților cu care are programare (#29); doar participanții programării intră în cameră (#34).
- [ ] ID-ul utilizatorului se ia din token (`req.user`), **niciodată** din body sau din query.
- [ ] Rolul nu poate fi ales la înregistrare: înregistrarea publică creează doar `PATIENT`; medicii pornesc ca neaprobați (S5).
- [ ] Rutele de admin din frontend sunt protejate, **dar** protecția reală e în backend (frontend-ul doar ascunde).

## 4. Validare de input și erori

- [ ] Tot inputul e validat pe server (Zod / class-validator), chiar dacă e validat și în frontend.
- [ ] Interogările se fac prin Prisma; orice `$queryRaw` folosește parametri, **fără concatenare de stringuri**.
- [ ] Erorile către client sunt generice (fără stack trace, SQL sau căi de fișiere); detaliile merg doar în log. ✅ (`HttpExceptionFilter`)
- [ ] Suprapunerea programărilor e blocată **în DB** (constrângere `EXCLUDE USING gist`) și întoarce 409, nu 500. ✅

## 5. Date personale (GDPR) și date medicale

- [ ] Consimțământul GDPR e obligatoriu la înregistrare. ✅ Se salvează și **data** acceptării (azi `users.gdpr_consent` e doar boolean; de adăugat `gdpr_consent_at` până în S5, #37).
- [ ] Logurile **nu conțin** date medicale (notițe, diagnostice, simptome), CNP, telefon sau parole.
- [ ] Datele medicale trimise către AI (S7) sunt minimizate, fără nume sau identificatori, și cu disclaimer în UI.
- [ ] Ștergerea contului și exportul de date (S5) acoperă toate tabelele care conțin datele utilizatorului.
- [ ] Datele de test folosesc emailuri `@test.invalid` sau din seed, niciodată date reale de pacienți.

## 6. Secrete și configurare

- [ ] **Niciun secret în git**: fișierele `.env` sunt ignorate; în repo stau doar `.env.example` cu valori fictive. ✅
- [ ] Cheile API (Daily, email, AI, plăți) se citesc din variabile de mediu și nu ajung în bundle-ul de frontend (doar `VITE_*` publice ajung acolo).
- [ ] CORS permite doar originile cunoscute (localhost, Tauri, `FRONTEND_URL`), cu `credentials: true`. ✅
- [ ] Mediul de test rulează pe **HTTPS**. ✅ (Render)
- [ ] Dependențe noi: pachete cunoscute, versiune fixată în `package-lock.json`; fără vulnerabilități critice la `npm audit`.

## 7. Video și integrări externe

- [ ] Numele camerei video e unic per programare și greu de ghicit (nu ID-ul secvențial).
- [ ] Tokenul de intrare în cameră se generează pe server, doar pentru participanți, cu expirare.
- [ ] Webhook-urile externe (plăți, S6) își verifică semnătura.
- [ ] Pentru plăți MedConnect folosește exclusiv `sk_test_` / `pk_test_`; cheia secretă rămâne pe API.
- [ ] Numerele de card și CVC-ul nu ajung în API, DB, loguri sau VITE config; UI folosește Stripe Elements.
- [ ] Statusurile de plată se schimbă pe baza webhook-urilor Stripe semnate și deduplicate; endpointurile patient/doctor verifică rol și proprietar.

---

**Cum se folosește:** autorul PR-ului bifează în template-ul de PR „Checklist de securitate verificat”; reviewerul verifică punctele relevante de aici. Orice problemă găsită devine issue cu eticheta `bug` + `security`.

---

## Source: `docs/sprint-3-refinement.md`

# Refinement Sprint 3: Împărțire Taskuri, Estimări și Cale de Urgență (#117)

**Proiect:** MedConnect  
**Sprint:** Sprint 2 ➔ Pregătire pentru Sprint 3  
**Responsabil:** Matia Opris (PM / Scrum Master)  
**Obiectiv Sprint 3:** „Fluxul clinic complet: programare ➔ confirmare ➔ video ➔ notițe și recomandări”.  

---

## 1. Contextul și Misiunea Sprintului 3

Sprintul 3 este sprintul decisiv pentru **Primul Demo (MVP de 5 zile)**. La finalul acestui sprint, echipa trebuie să poată demonstra întregul traseu clinic al unui pacient și al unui medic, fără blocaje și fără date fictive introduse manual în timpul prezentării.

Pentru a ne asigura că totul încape în cele 2 zile alocate Sprintului 3 (Z4–Z5), taskurile complexe au fost împărțite (split) în:
1. **Traseul principal de demo (S3):** Funcționalitatea minimă necesară pentru ca filmul de prezentare să curgă perfect.
2. **Extensii și stabilizări (S4):** Funcționalități secundare (anulare/reprogramare, remindere automate pe cron, teste pe mobil), amânate după demo.

---

## 2. Matricea de Împărțire a Taskurilor (Task Splitting)

| Nr. Orig | Păstrat în S3 (Demo) | Puncte | Responsabil | Mutat în S4 (După Demo) | Puncte S4 | Justificare / Detalii |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| **#19** | **#19:** Creare programare, prevenire suprapuneri (constrângere DB + tranzacție) | 3 (L) | Măluțan | — | — | Baza programărilor. Constrângerea PostgreSQL GiST garantează lipsa conflictelor orare. |
| **#30** | **#30a:** Notițe consultație, diagnostic și recomandări vizibile pacientului (model + API) | 3 (L) | Marchiș | **#30b:** Stabilizare programări și cazuri limită | 1 (S) | S-a comasat câmpul `recommendations` (#38) direct în #30, oferind medicului formular complet. |
| **#20** | **#20a:** Confirmare / refuz programare (logică și permisiuni) | 1 (S) | Bene | **#20b:** Anulare și reprogramare (logică și permisiuni) | 2 (M) | În demo arătăm doar fluxul fericit (confirmare); anularea și reprogramarea nu sunt pe traseu. |
| **#22** | **#22a:** UI calendar pacient și creare programare | 3 (L) | Tătar | **#22b:** UI anulare și reprogramare | 1 (S) | Pacientul alege slotul și confirmă; ecranul de reprogramare se face ulterior. |
| **#28** | **#28a:** Email de confirmare a programării | 1 (S) | Bene | **#28b:** Remindere automate 24h și 1h (job programat) | 2 (M) | Trimiterea unui email imediat la confirmare este suficientă pentru demo; joburile cron trec în S4. |
| **#34** | **#34a:** Acces în cameră doar pentru participanții programării (securitate token) | 1 (S) | Marchiș | **#34b:** Stabilitate WebRTC și teste de anduranță | 2 (M) | Verificarea tokenului că aparține fie pacientului, fie medicului programării. |
| **#33** | **#33a:** UI intrare în videoconsultație (pacient + medic) | 2 (M) | Isac | **#33b:** Testare responsivă pe dispozitive mobile | 1 (S) | Demo-ul se filmează pe desktop; optimizarea specifică pe ecrane mobile de telefon rămâne pentru S4. |
| **#113 & #25** | Generare cameră unică per programare & integrare backend | 5 (2+3) | Bochiș | — | — | Fiecare programare confirmată online primește un URL unic securizat în Daily.co. |
| **#23 & #32** | UI Medic: lista programărilor, confirmare/refuz și notițe consultație | 4 (2+2) | Hațegan | — | — | Medicul vede programările viitoare, apasă „Confirmă” și la final trece diagnosticul. |
| **#24** | UI istoric programări cu recomandările medicului | 2 (M) | Isac | — | — | Închide bucla pacientului: vede consultația încheiată și citește recomandările. |
| **NOU-10** | Seed 3: programări istorice cu notițe și recomandări | 1 (S) | Măluțan | — | — | Pacientul de demo are deja un istoric bogat pe ecran încă de la primul cadru. |
| **#26** | Test de concurență (2 pacienți, același slot) & E2E | 3 (L) | Oara | — | — | Demonstrează robustețea tehnică: al doilea pacient primește eroare 409 Conflict. |
| **NOU-6** | Pregătire demo #1 (repetiții, regie, filmare, montaj) | 2 (M) | Matia | — | — | Asigură livrarea video la termen și fără gafe. |

**Total efort Sprint 3 planificat:** **32 puncte** (corespunde la ~2 zile pentru o echipă de 8 dezvoltatori + QA).

---

## 3. Ordinea de Tăiere (Cut List) în Caz de Întârziere

Dacă la jumătatea Z4 (după-amiaza zilei 4) echipa înregistrează întârzieri, se aplică **Protocolul de Reducere a Domeniului (Scope Reduction)** în următoarea ordine strictă:

```text
┌────────────────────────────────────────────────────────────────────────┐
│  1. Se taie NOU-10 (Seed 3 cu date istorice)                           │
│     ➔ Pacientul din demo va avea istoric gol la început (acceptabil)   │
├────────────────────────────────────────────────────────────────────────┤
│  2. Se taie #69 + #28a (Trimiterea emailului de confirmare)             │
│     ➔ Confirmarea se arată doar în interfața web (fără căsuța poștală) │
├────────────────────────────────────────────────────────────────────────┤
│  3. Se taie #32 + #30a (Notițele clinice detaliate în UI)              │
│     ➔ Consultația se oprește la apelul video finalizat cu succes       │
└────────────────────────────────────────────────────────────────────────┘
```

### 🔴 CE NU SE TAIE NICIODATĂ (Core Non-Negociabil):
* **Căutarea medicului** după specialitate / nume / oraș.
* **Afișarea calendarului și a intervalelor orare libere.**
* **Rezervarea programării fără suprapuneri** (integritatea bazei de date).
* **Confirmarea programării** de către medic în interfață.
* **Apelul video 1:1** în direct între pacient și medic.

---

## Source: `docs/testing.md`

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

---

## Source: `docs/workshop-backlog.md`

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
