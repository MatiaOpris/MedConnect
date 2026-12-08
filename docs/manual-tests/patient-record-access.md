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
