import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type LlmProvider = 'anthropic' | 'openai' | 'gemini';

export interface LlmCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}

export interface LlmCompletionResult {
  text: string;
  provider: LlmProvider;
  model: string;
  latencyMs: number;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

const DEFAULT_MODELS: Record<LlmProvider, string> = {
  anthropic: 'claude-3-5-haiku-latest',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
};

const DEFAULT_TIMEOUT_MS = 12_000;
const ANTHROPIC_API_VERSION = '2023-06-01';

/**
 * Client HTTP minimal (fără dependențe externe, folosind fetch nativ Node 20)
 * pentru integrarea cu furnizori LLM (Anthropic Claude, OpenAI-compatible, Google Gemini).
 */
@Injectable()
export class LlmClient {
  private readonly logger = new Logger(LlmClient.name);

  constructor(@Optional() private readonly config?: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  getProvider(): LlmProvider {
    const explicit = this.readConfig('AI_PROVIDER')?.toLowerCase();
    if (explicit === 'anthropic' || explicit === 'openai' || explicit === 'gemini') {
      return explicit;
    }
    const model = this.readConfig('AI_MODEL')?.toLowerCase() ?? '';
    if (model.startsWith('claude')) return 'anthropic';
    if (model.startsWith('gemini')) return 'gemini';
    if (model.length > 0) return 'openai';
    return 'anthropic';
  }

  getModel(): string {
    const configured = this.readConfig('AI_MODEL');
    if (configured) return configured;
    return DEFAULT_MODELS[this.getProvider()];
  }

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('AI_API_KEY nu este configurat.');
    }

    const provider = this.getProvider();
    const model = this.getModel();
    const timeoutMs = this.getTimeoutMs();
    const maxTokens = request.maxTokens ?? 400;
    const temperature = request.temperature ?? 0.2;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      let result: Omit<LlmCompletionResult, 'provider' | 'model' | 'latencyMs'>;
      if (provider === 'anthropic') {
        result = await this.callAnthropic(apiKey, model, request, maxTokens, temperature, controller.signal);
      } else if (provider === 'gemini') {
        result = await this.callGemini(apiKey, model, request, maxTokens, temperature, controller.signal);
      } else {
        result = await this.callOpenAi(apiKey, model, request, maxTokens, temperature, controller.signal);
      }

      const latencyMs = Date.now() - startedAt;
      this.logger.log(`LLM ${provider}/${model} a răspuns în ${latencyMs}ms`);
      return {
        ...result,
        provider,
        model,
        latencyMs,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Apelul LLM (${provider}/${model}) a depășit limita de ${timeoutMs}ms.`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private async callAnthropic(
    apiKey: string,
    model: string,
    request: LlmCompletionRequest,
    maxTokens: number,
    temperature: number,
    signal: AbortSignal,
  ): Promise<{ text: string; usage?: { inputTokens?: number; outputTokens?: number } }> {
    const baseUrl = this.readConfig('AI_BASE_URL') || 'https://api.anthropic.com/v1';
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        system: request.systemPrompt,
        messages: [{ role: 'user', content: request.userPrompt }],
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`Anthropic API a răspuns cu status ${response.status}.`);
    }

    const payload = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (payload.content ?? [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim();

    if (!text) {
      throw new Error('Anthropic API a returnat un răspuns gol.');
    }

    return {
      text,
      usage: {
        inputTokens: payload.usage?.input_tokens,
        outputTokens: payload.usage?.output_tokens,
      },
    };
  }

  private async callOpenAi(
    apiKey: string,
    model: string,
    request: LlmCompletionRequest,
    maxTokens: number,
    temperature: number,
    signal: AbortSignal,
  ): Promise<{ text: string; usage?: { inputTokens?: number; outputTokens?: number } }> {
    const baseUrl = this.readConfig('AI_BASE_URL') || 'https://api.openai.com/v1';
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        messages: [
          { role: 'system', content: request.systemPrompt },
          { role: 'user', content: request.userPrompt },
        ],
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`OpenAI API a răspuns cu status ${response.status}.`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = payload.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) {
      throw new Error('OpenAI API a returnat un răspuns gol.');
    }

    return {
      text,
      usage: {
        inputTokens: payload.usage?.prompt_tokens,
        outputTokens: payload.usage?.completion_tokens,
      },
    };
  }

  private async callGemini(
    apiKey: string,
    model: string,
    request: LlmCompletionRequest,
    maxTokens: number,
    temperature: number,
    signal: AbortSignal,
  ): Promise<{ text: string; usage?: { inputTokens?: number; outputTokens?: number } }> {
    const baseUrl = this.readConfig('AI_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta';
    const url = `${baseUrl.replace(/\/$/, '')}/models/${encodeURIComponent(model)}:generateContent`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: request.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: request.userPrompt }] }],
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature,
        },
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`Gemini API a răspuns cu status ${response.status}.`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('\n')
      .trim();

    if (!text) {
      throw new Error('Gemini API a returnat un răspuns gol.');
    }

    return {
      text,
      usage: {
        inputTokens: payload.usageMetadata?.promptTokenCount,
        outputTokens: payload.usageMetadata?.candidatesTokenCount,
      },
    };
  }

  private getApiKey(): string | undefined {
    const value = this.readConfig('AI_API_KEY');
    return value && value.length > 0 ? value : undefined;
  }

  private getTimeoutMs(): number {
    const raw = this.readConfig('AI_TIMEOUT_MS');
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= 1000 && parsed <= 60_000) {
      return parsed;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private readConfig(key: string): string | undefined {
    const value = this.config?.get<string>(key);
    return typeof value === 'string' ? value.trim() : undefined;
  }
}
