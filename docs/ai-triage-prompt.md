# Prototip Prompt Triaj AI, Rezumat Consultație și Disclaimer Oficial (#18, #118, #119)

**Proiect:** MedConnect  
**Responsabil:** Matia Opriș  
**Cod sursă versionat în repo:**
- Prompt triaj (`v1.0.0`): [`apps/api/src/modules/ai/prompts/triage.prompt.ts`](../apps/api/src/modules/ai/prompts/triage.prompt.ts)
- Prompt rezumat (`v1.0.0`): [`apps/api/src/modules/ai/prompts/summarize.prompt.ts`](../apps/api/src/modules/ai/prompts/summarize.prompt.ts)
- Sanitizare PII: [`apps/api/src/modules/ai/pii-sanitizer.ts`](../apps/api/src/modules/ai/pii-sanitizer.ts)
- Disclaimer canonic partajat: [`packages/shared/src/constants/ai.ts`](../packages/shared/src/constants/ai.ts)
- Suite de teste automate: [`apps/api/src/modules/ai/ai-prompts.spec.ts`](../apps/api/src/modules/ai/ai-prompts.spec.ts)

---

## 1. Disclaimer Oficial Agreat cu Echipa (#119)

Textul unic de avertizare exportat din `@medconnect/shared` (`AI_DISCLAIMER`) și afișat lângă **orice răspuns generat de AI** (atât în `AiTriagePage`, cât și lângă rezumatul AI din `AppointmentsPage`, precum și în payload-urile `/api/ai/triage` și `/api/ai/summarize`):

> **Sugestie orientativă, nu diagnostic medical. Acest răspuns este generat de un model AI și nu înlocuiește consultul unui medic calificat sau o prescripție medicală. În caz de urgență, sunați la 112.**

---

## 2. Prompt Triaj AI — Versiunea `1.0.0` (#118)

### Reguli de proiectare
- **Zero PII:** `sanitizePii` anonimizează CNP-uri, adrese de email, numere de telefon, IBAN-uri, linkuri și formule de nume proprii înainte de construirea promptului.
- **Mapare strictă pe DB:** promptul injectează dinamic lista exactă de specialități din PostgreSQL (`specialties`), iar `AiService` validează că specialitatea returnată de model există în acea listă. Dacă modelul halucinează o altă specialitate sau returnează JSON invalid, serviciul trece automat pe fallback-ul determinist validat pe DB.
- **Escaladare urgențe:** sistemul instruiește modelul să menționeze apelarea `112` pentru semne de alarmă (durere toracică severă, dispnee gravă, semne de AVC, pierdere de cunoștință).

### Structura promptului
- **System prompt:** rol de asistent virtual de triaj orientativ, lista exactă a specialităților din DB, interdicție de diagnostic/prescripție și format strict JSON:
  ```json
  {
    "specialty": "<nume exact din lista de specialități din DB>",
    "reasoning": "<explicație clară și empatică de 2 fraze în limba română>"
  }
  ```
- **User prompt:** exclusiv simptomele anonimizate + opțional `Vârstă orientativă` și `Durată simptome`.

---

## 3. Exemple Fictive Testate (7 scenarii, fără PII)

Toate cele 7 scenarii de mai jos sunt verificate automat în `apps/api/src/modules/ai/ai-prompts.spec.ts`:

| # | Simptome fictive (fără date identificabile) | Vârstă / Durată | Specialitate așteptată (DB) | Validare automată |
| :---: | :--- | :---: | :--- | :---: |
| **1** | „Am palpitații frecvente, puls accelerat și ușoară presiune în piept la efort.” | 46 ani / 3 zile | **Cardiologie** | ✅ Trecut (`ai-prompts.spec.ts`) |
| **2** | „Mi-a apărut o erupție roșie pe brațe cu mâncărimi intense după expunere la soare.” | 29 ani / 4 zile | **Dermatologie** | ✅ Trecut (`ai-prompts.spec.ts`) |
| **3** | „Am dureri de cap pulsatile pe partea stângă, amețeli și sensibilitate la lumină.” | 34 ani / 5 zile | **Neurologie** | ✅ Trecut (`ai-prompts.spec.ts`) |
| **4** | „De câteva zile am vedere încețoșată la distanță și lăcrimare excesivă la ochiul drept.” | 40 ani / 2 zile | **Oftalmologie** | ✅ Trecut (`ai-prompts.spec.ts`) |
| **5** | „Am durere puternică la articulația genunchiului după alergare și umflătură locală.” | 27 ani / 2 zile | **Ortopedie** | ✅ Trecut (`ai-prompts.spec.ts`) |
| **6** | „Trec printr-o perioadă cu anxietate intensă, atacuri de panică și insomnie severă.” | 31 ani / 14 zile | **Psihiatrie** | ✅ Trecut (`ai-prompts.spec.ts`) |
| **7** | „Copil cu febră ușoară, tuse seacă și lipsa poftei de mâncare de două zile.” | 7 ani / 2 zile | **Pediatrie** | ✅ Trecut (`ai-prompts.spec.ts`) |

---

## 4. Prompt Rezumat Consultație — Versiunea `1.0.0` (#179, #51)

- Primește exclusiv `diagnosis` și `recommendations` (anonimizate prin `sanitizePii`), **niciodată** `clinicalNotes` sau date de identificare ale pacientului/medicului.
- Reformulează în limbaj cald, empatic și accesibil pacientului, în cel mult 1500–2000 de caractere (conform constrângerii `consultationNoteSchema.aiSummary`).
- Interzice inventarea de medicamente, doze sau analize noi.
- Include întotdeauna `AI_DISCLAIMER` în răspunsul API și în UI.
