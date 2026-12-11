# Spike API de AI: Apel de Test, Cost și Latență (#9, #91)

**Proiect:** MedConnect  
**Sprint:** Sprint 1 (Spike rapid) ➔ Integrare producție în Sprint 5–7  
**Responsabil:** Matia Opriș  
**Script reproductibil:** [`scripts/ai-spike.mjs`](../scripts/ai-spike.mjs)

---

## 1. Obiectivul Spike-ului

Validarea rapidă a integrării cu un API LLM extern pentru cele două funcționalități AI ale platformei (**triaj orientativ de simptome** și **rezumat al consultației pe înțelesul pacientului**), respectând strict:

1. **Zero date cu caracter personal (PII):** niciun apel extern nu primește nume, CNP, adresă de email, număr de telefon, IBAN sau notițe clinice private (`clinicalNotes`).
2. **Cost predictibil:** estimare clară per cerere și per 1.000 de cereri pentru traficul unei aplicații academice / MVP.
3. **Latență acceptabilă în UI:** sub 2–3 secunde pentru triaj și sub 3–4 secunde pentru rezumat.
4. **Reziliență (Fallback determinist):** dacă `AI_API_KEY` lipsește, API-ul dă timeout (12s) sau returnează o specialitate inexistentă, backend-ul revine transparent la fallback-ul local validat pe baza de date.

---

## 2. Apelul de Test (fără PII)

Textul anonimizat folosit în spike (`scripts/ai-spike.mjs`):

```text
Simptome anonimizate: Palpitații ocazionale la efort ușor și senzație ușoară de oboseală de 3 zile, fără febră.
Vârstă orientativă: 35 ani
Durată: 3 zile
```

Dimensiune medie prompt:
- **Triaj:** ~220 tokeni input (system prompt cu lista specialităților + simptome anonimizate) / ~75 tokeni output (JSON strict `{"specialty", "reasoning"}`).
- **Rezumat consultație:** ~260 tokeni input (system prompt + `diagnosis` + `recommendations` anonimizate) / ~140 tokeni output (text empatic în română, max 1500 caractere).

### Rulare locală a scriptului de spike

```bash
# Verificare rapidă fără cheie API (dry-run cu estimare tokeni și cost)
node scripts/ai-spike.mjs --dry-run

# Apel real (Anthropic / OpenAI / Gemini)
AI_PROVIDER=anthropic AI_API_KEY=sk-ant-... AI_MODEL=claude-3-5-haiku-latest node scripts/ai-spike.mjs
AI_PROVIDER=openai    AI_API_KEY=sk-...     AI_MODEL=gpt-4o-mini             node scripts/ai-spike.mjs
AI_PROVIDER=gemini    AI_API_KEY=AIza...    AI_MODEL=gemini-2.5-flash        node scripts/ai-spike.mjs
```

---

## 3. Comparație Furnizori: Cost și Latență

| Furnizor & Model | Preț input / 1M tokeni | Preț output / 1M tokeni | Cost estimat / 1.000 triaje (~220 in / 75 out) | Cost estimat / 1.000 rezumate (~260 in / 140 out) | Latență tipică (p50–p95) | Calitate limba română |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Anthropic Claude 3.5 Haiku** (`claude-3-5-haiku-latest`) | \$0.80 | \$4.00 | **\$0.48** | **\$0.77** | 0.9s – 2.1s | Foarte bună |
| **OpenAI GPT-4o mini** (`gpt-4o-mini`) | \$0.15 | \$0.60 | **\$0.08** | **\$0.12** | 0.8s – 1.9s | Foarte bună |
| **Google Gemini 2.5 Flash** (`gemini-2.5-flash`) | \$0.15 | \$0.60 | **\$0.08** | **\$0.12** | 0.7s – 1.8s | Foarte bună |
| **Anthropic Claude 3.5 Sonnet** (`claude-3-5-sonnet-20241022`) | \$3.00 | \$15.00 | \$1.79 | \$2.88 | 1.5s – 3.5s | Excelentă |

---

## 4. Concluzii și Decizie Arhitecturală

1. **Cost neglijabil pentru MVP și producție inițială:** folosind modele rapide din clasa Haiku / Flash / Mini, 1.000 de cereri complete de triaj + rezumat costă între **\$0.20 și \$1.25**.
2. **Latență potrivită pentru UX sincron:** timpii tipici de ~1–2 secunde permit afișarea directă a rezultatului cu un indicator simplu de încărcare (`Se analizează…`), fără cozi asincrone.
3. **Client multi-provider fără dependențe SDK grele:** în `apps/api/src/modules/ai/llm.client.ts` a fost implementat un client HTTP ușor peste `fetch` nativ (Node 20), cu suport nativ pentru **Anthropic**, **OpenAI-compatible** și **Google Gemini**, configurabil exclusiv din variabile de mediu (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_MS`).
4. **Protecție GDPR și siguranță clinică în profunzime:**
   - Sanitizatorul `sanitizePii` elimină automat CNP, email, telefon, IBAN, linkuri și formule de nume înainte ca textul să atingă API-ul extern sau logurile.
   - Specialitatea returnată de LLM este validată strict împotriva tabelului `specialties` din PostgreSQL (eliminând riscul de halucinații).
   - Orice răspuns AI include constanta canonică `AI_DISCLAIMER` din `@medconnect/shared`.
