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
