import { ConfigService } from '@nestjs/config';
import { LlmClient } from './llm.client';

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('LlmClient', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('raportează isConfigured=false când AI_API_KEY lipsește sau e gol', () => {
    expect(new LlmClient(makeConfig({})).isConfigured()).toBe(false);
    expect(new LlmClient(makeConfig({ AI_API_KEY: '   ' })).isConfigured()).toBe(false);
    expect(new LlmClient(makeConfig({ AI_API_KEY: 'sk-test' })).isConfigured()).toBe(true);
  });

  it('deduce corect furnizorul din AI_MODEL sau din AI_PROVIDER explicit', () => {
    expect(new LlmClient(makeConfig({ AI_MODEL: 'claude-3-5-haiku-latest' })).getProvider()).toBe('anthropic');
    expect(new LlmClient(makeConfig({ AI_MODEL: 'gpt-4o-mini' })).getProvider()).toBe('openai');
    expect(new LlmClient(makeConfig({ AI_MODEL: 'gemini-2.5-flash' })).getProvider()).toBe('gemini');
    expect(new LlmClient(makeConfig({ AI_PROVIDER: 'openai', AI_MODEL: 'claude-proxy' })).getProvider()).toBe('openai');
  });

  it('trimite cerere corectă către Anthropic și extrage textul și usage-ul', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: [{ type: 'text', text: '{"specialty":"Cardiologie","reasoning":"Evaluare cardiacă."}' }],
        usage: { input_tokens: 120, output_tokens: 35 },
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const client = new LlmClient(
      makeConfig({ AI_PROVIDER: 'anthropic', AI_API_KEY: 'test-key', AI_MODEL: 'claude-3-5-haiku-latest' }),
    );
    const result = await client.complete({ systemPrompt: 'sys', userPrompt: 'usr' });

    expect(result.provider).toBe('anthropic');
    expect(result.model).toBe('claude-3-5-haiku-latest');
    expect(result.text).toContain('Cardiologie');
    expect(result.usage).toEqual({ inputTokens: 120, outputTokens: 35 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('test-key');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
  });

  it('trimite cerere corectă către OpenAI-compatible și extrage textul', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Rezumat empatic pentru pacient.' } }],
        usage: { prompt_tokens: 90, completion_tokens: 45 },
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const client = new LlmClient(
      makeConfig({
        AI_PROVIDER: 'openai',
        AI_API_KEY: 'openai-key',
        AI_MODEL: 'gpt-4o-mini',
        AI_BASE_URL: 'https://proxy.example.local/v1/',
      }),
    );
    const result = await client.complete({ systemPrompt: 'sys', userPrompt: 'usr' });

    expect(result.provider).toBe('openai');
    expect(result.text).toBe('Rezumat empatic pentru pacient.');
    expect(result.usage).toEqual({ inputTokens: 90, outputTokens: 45 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://proxy.example.local/v1/chat/completions');
    expect(init.headers.authorization).toBe('Bearer openai-key');
  });

  it('trimite cerere corectă către Google Gemini și extrage textul', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Rezumat generat de Gemini.' }] } }],
        usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 40 },
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const client = new LlmClient(
      makeConfig({ AI_PROVIDER: 'gemini', AI_API_KEY: 'gemini-key', AI_MODEL: 'gemini-2.5-flash' }),
    );
    const result = await client.complete({ systemPrompt: 'sys', userPrompt: 'usr' });

    expect(result.provider).toBe('gemini');
    expect(result.text).toBe('Rezumat generat de Gemini.');
    expect(result.usage).toEqual({ inputTokens: 80, outputTokens: 40 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('gemini-key');
  });

  it('aruncă eroare clară la status HTTP non-2xx sau răspuns gol', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 429 }) as unknown as typeof fetch;
    const client = new LlmClient(makeConfig({ AI_PROVIDER: 'openai', AI_API_KEY: 'key', AI_MODEL: 'gpt-4o-mini' }));

    await expect(client.complete({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow('status 429');

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '   ' } }] }),
    }) as unknown as typeof fetch;

    await expect(client.complete({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow('răspuns gol');
  });
});
