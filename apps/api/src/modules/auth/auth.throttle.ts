import type { ThrottlerModuleOptions } from '@nestjs/throttler';

const DEFAULT_LOGIN_RATE_LIMIT = 10;
const LOGIN_RATE_WINDOW_MS = 60_000;

/**
 * Limita de încercări de login pe IP într-un minut (`LOGIN_RATE_LIMIT`, implicit 10).
 * Login-ul acceptă orice parolă nevidă și rulează argon2 la fiecare cerere, deci fără
 * limită ar fi o țintă ieftină pentru brute-force și pentru consum de CPU.
 */
export function getLoginRateLimit(): number {
  const raw = process.env.LOGIN_RATE_LIMIT?.trim();
  if (!raw) return DEFAULT_LOGIN_RATE_LIMIT;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`LOGIN_RATE_LIMIT invalid: "${raw}". Folosește un număr întreg pozitiv.`);
  }
  return limit;
}

/**
 * Throttler-ul se aplică doar pe POST /auth/login (`@UseGuards(ThrottlerGuard)`), nu global.
 * Rămâne fără nume ca răspunsul 429 să aibă antetul standard `Retry-After`
 * (un throttler cu nume ar trimite `Retry-After-<nume>`).
 */
export function loginThrottlerOptions(): ThrottlerModuleOptions {
  return {
    throttlers: [{ ttl: LOGIN_RATE_WINDOW_MS, limit: getLoginRateLimit() }],
    errorMessage: 'Prea multe încercări de autentificare. Încearcă din nou peste un minut.',
  };
}
