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
