#!/usr/bin/env node
/**
 * Spike API de AI (#9, #91)
 *
 * Execută un apel simplu de test (fără date cu caracter personal) către furnizorul LLM configurat
 * (Anthropic, OpenAI sau Gemini) și măsoară latența, consumul de tokeni și costul estimat.
 *
 * Utilizare:
 *   node scripts/ai-spike.mjs --dry-run
 *   AI_PROVIDER=anthropic AI_API_KEY=... AI_MODEL=claude-3-5-haiku-latest node scripts/ai-spike.mjs
 *   AI_PROVIDER=openai AI_API_KEY=... AI_MODEL=gpt-4o-mini node scripts/ai-spike.mjs
 *   AI_PROVIDER=gemini AI_API_KEY=... AI_MODEL=gemini-2.5-flash node scripts/ai-spike.mjs
 */

const SAMPLE_SPECIALTIES = [
  'Cardiologie',
  'Dermatologie',
  'Neurologie',
  'Pediatrie',
  'Medicină Generală',
  'Oftalmologie',
  'Psihiatrie',
  'Ortopedie',
];

const SAMPLE_SYMPTOMS =
  'Palpitații ocazionale la efort ușor și senzație ușoară de oboseală de 3 zile, fără febră.';

const SYSTEM_PROMPT = [
  'Ești un asistent virtual de triaj orientativ pentru platforma MedConnect.',
  `Alege STRICT o specialitate din lista: ${SAMPLE_SPECIALTIES.join(', ')}.`,
  'Nu pune diagnostic definitiv și nu solicita date personale.',
  'Răspunde STRICT JSON: {"specialty":"<nume exact>","reasoning":"<2 fraze în română>"}',
].join('\n');

const USER_PROMPT = `Simptome anonimizate: ${SAMPLE_SYMPTOMS}\nVârstă orientativă: 35 ani\nDurată: 3 zile`;

// Prețuri orientative USD / 1M tokeni (input / output)
const PRICING_PER_MILLION = {
  'claude-3-5-haiku-latest': { input: 0.8, output: 4.0 },
  'claude-3-5-sonnet-20241022': { input: 3.0, output: 15.0 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gemini-2.5-flash': { input: 0.15, output: 0.6 },
};

function estimateCostUsd(model, inputTokens = 0, outputTokens = 0) {
  const pricing = PRICING_PER_MILLION[model] ?? { input: 0.5, output: 2.0 };
  return (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000;
}

function detectProvider(explicitProvider, model) {
  const p = (explicitProvider || '').toLowerCase();
  if (p === 'anthropic' || p === 'openai' || p === 'gemini') return p;
  if ((model || '').toLowerCase().startsWith('claude')) return 'anthropic';
  if ((model || '').toLowerCase().startsWith('gemini')) return 'gemini';
  return 'openai';
}

async function runSpike() {
  const dryRun = process.argv.includes('--dry-run') || !process.env.AI_API_KEY;
  const model = process.env.AI_MODEL || 'claude-3-5-haiku-latest';
  const provider = detectProvider(process.env.AI_PROVIDER, model);

  console.log('=== MedConnect AI API Spike (#9 / #91) ===');
  console.log(`Provider: ${provider} | Model: ${model} | Mode: ${dryRun ? 'dry-run (fără rețea)' : 'live'}`);
  console.log(`Prompt anonimizat (${USER_PROMPT.length} caractere, 0 PII):`);
  console.log(`  ${USER_PROMPT.replace(/\n/g, ' | ')}`);

  if (dryRun) {
    const estInputTokens = Math.ceil((SYSTEM_PROMPT.length + USER_PROMPT.length) / 4);
    const estOutputTokens = 75;
    const costPerReq = estimateCostUsd(model, estInputTokens, estOutputTokens);
    console.log('\n[Dry-run] AI_API_KEY nu este setat sau a fost cerut --dry-run.');
    console.log(`Tokeni estimați: ~${estInputTokens} input / ~${estOutputTokens} output`);
    console.log(`Cost estimat per apel: $${costPerReq.toFixed(6)} (~$${(costPerReq * 1000).toFixed(4)} / 1.000 apeluri)`);
    console.log(
      'Răspuns simulat: {"specialty":"Cardiologie","reasoning":"Palpitațiile la efort ușor justifică o evaluare cardiologică inițială. Recomandarea este orientativă și nu înlocuiește consultul medical."}',
    );
    return;
  }

  const apiKey = process.env.AI_API_KEY;
  const startedAt = Date.now();
  let text = '';
  let inputTokens = 0;
  let outputTokens = 0;

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 250,
        temperature: 0.1,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: USER_PROMPT }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
    const data = await res.json();
    text = (data.content || []).map((c) => c.text || '').join('\n').trim();
    inputTokens = data.usage?.input_tokens ?? 0;
    outputTokens = data.usage?.output_tokens ?? 0;
  } else if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: USER_PROMPT }] }],
        generationConfig: { maxOutputTokens: 250, temperature: 0.1 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
    inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
    outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
  } else {
    const baseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        max_tokens: 250,
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: USER_PROMPT },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
    const data = await res.json();
    text = data.choices?.[0]?.message?.content?.trim() ?? '';
    inputTokens = data.usage?.prompt_tokens ?? 0;
    outputTokens = data.usage?.completion_tokens ?? 0;
  }

  const latencyMs = Date.now() - startedAt;
  const cost = estimateCostUsd(model, inputTokens, outputTokens);

  console.log(`\nLatență: ${latencyMs} ms`);
  console.log(`Tokeni: ${inputTokens} input / ${outputTokens} output`);
  console.log(`Cost estimat: $${cost.toFixed(6)} (~$${(cost * 1000).toFixed(4)} / 1.000 apeluri)`);
  console.log(`Răspuns brut:\n${text}`);
}

runSpike().catch((err) => {
  console.error('Spike eșuat:', err.message);
  process.exitCode = 1;
});
