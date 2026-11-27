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
