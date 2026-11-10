# MedConnect Frontend

Modulul de frontend pentru platforma **MedConnect**, dezvoltat cu **React**, **Vite**, **TypeScript**, **Tailwind CSS** și **MSW** (*Mock Service Worker*).

---

## 🚀 Pornire rapidă

### 1. Instalare dependențe
```bash
cd frontend
npm install
```

### 2. Pornire server de dezvoltare
```bash
npm run dev
```
Aplicația va porni la adresa indicată (de regulă `http://localhost:5173`).

---

## 🧪 Rulare teste unitare

Pentru a rula întreaga suită de teste (Vitest + Testing Library):
```bash
npm test
```
Pentru rulare în mod watch:
```bash
npm run test:watch
```

---

## 📦 Build de producție și Typecheck
```bash
npm run build
```

---

## 🔐 Ecrane și Funcționalități Implementate

### 1. Modulul de Autentificare (Sprint 1 - Issue #4)
* **Sign In (`/login`)**: Validare React Hook Form + Zod, tratare erori de autentificare (status 401), toggle vizibilitate parolă, persistență token mock.
* **Create Account (`/register`)**: Validare parolă securizată ($\ge 8$ caractere, literă mare, cifră, confirmare identică), checklist vizual, eroare pentru email duplicat (409).
* **Reset Password (`/forgot-password` & `/reset-password`)**:
  - Pas 1: Solicitare resetare email cu mesaj clar de confirmare.
  - Pas 2: Setare parolă nouă cu validare potrivire și confirmare actualizare.

### 2. Layout General & Navigare pe Bază de Rol (Sprint 1 - Issue #78)
* **Header universal responsive**:
  - Logo și identitate vizuală MedConnect.
  - Meniu adaptat dinamic rolului activ.
  - Switcher de rol integrat direct în header (permite testarea rapidă între rolurile `patient`, `doctor`, `admin`).
  - Afișare email utilizator și buton de **Sign out** (deconectare).
  - Meniu Hamburger animat (*mobile drawer*) pentru dispozitive mobile.
* **Navigare adaptată rolului**:
  - **Patient**: *Dashboard*, *My Appointments*, *Medical Records*, *Prescriptions*.
  - **Doctor**: *Dashboard*, *Patients List*, *Daily Schedule*, *Consultations*.
  - **Admin**: *Dashboard*, *User Management*, *Clinics & Departments*, *System Analytics*.
* **Container reutilizabil & Footer**:
  - Componenta `<Container>` cu lățime maximă configurabilă și padding responsive.
  - Footer cu drepturi de autor și link-uri utile.
