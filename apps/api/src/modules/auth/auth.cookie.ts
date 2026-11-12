import type { CookieOptions } from 'express';

export const AUTH_COOKIE_NAME = 'medconnect_auth_token';

const DEFAULT_JWT_EXPIRES_IN = '7d';

/** Durata minimă acceptată: sub o secundă token-ul ar expira înainte de a fi folosit. */
const MIN_TTL_MS = 1000;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const YEAR = 365.25 * DAY;

/** Aceleași unități ca biblioteca `ms` (folosită de jsonwebtoken pentru `expiresIn` text). */
const UNIT_MS: Record<string, number> = {
  ms: 1, msec: 1, msecs: 1, millisecond: 1, milliseconds: 1,
  s: SECOND, sec: SECOND, secs: SECOND, second: SECOND, seconds: SECOND,
  m: MINUTE, min: MINUTE, mins: MINUTE, minute: MINUTE, minutes: MINUTE,
  h: HOUR, hr: HOUR, hrs: HOUR, hour: HOUR, hours: HOUR,
  d: DAY, day: DAY, days: DAY,
  w: WEEK, week: WEEK, weeks: WEEK,
  y: YEAR, yr: YEAR, yrs: YEAR, year: YEAR, years: YEAR,
};

/**
 * Transformă o valoare de tip `7d`, `15m`, `2 hours`, `3600s` în milisecunde,
 * cu aceleași reguli ca `ms`/jsonwebtoken. Un număr fără unitate înseamnă milisecunde.
 * Întoarce `null` dacă valoarea nu poate fi interpretată sau e sub o secundă.
 */
export function parseDurationMs(value: string): number | null {
  const match = /^(\d*\.?\d+) *([a-z]+)?$/i.exec(value.trim());
  if (!match) return null;
  const unit = UNIT_MS[(match[2] ?? 'ms').toLowerCase()];
  if (unit === undefined) return null;
  const ms = Math.floor(Number(match[1]) * unit);
  return ms >= MIN_TTL_MS ? ms : null;
}

/**
 * Durata de viață a token-ului, în milisecunde (din `JWT_EXPIRES_IN`, implicit 7d).
 * O valoare setată dar invalidă oprește aplicația: altfel o configurare greșită
 * (ex. `15 minute` scris greșit) ar da în tăcere sesiuni de 7 zile.
 */
export function getAuthTokenTtlMs(): number {
  const raw = process.env.JWT_EXPIRES_IN?.trim();
  if (!raw) return parseDurationMs(DEFAULT_JWT_EXPIRES_IN) as number;
  const ms = parseDurationMs(raw);
  if (ms === null) {
    throw new Error(
      `JWT_EXPIRES_IN invalid: "${raw}". Folosește o durată de minim o secundă, ex. "7d", "15m", "2 hours".`,
    );
  }
  return ms;
}

/** Durata de viață a token-ului, în secunde — aceeași sursă ca pentru cookie. */
export function getAuthTokenTtlSeconds(): number {
  return Math.floor(getAuthTokenTtlMs() / 1000);
}

/**
 * Cookie-ul e `Secure` în producție. `COOKIE_SECURE=true|false` suprascrie regula
 * (ex. un mediu de staging pe HTTPS care nu rulează cu NODE_ENV=production).
 */
export function isAuthCookieSecure(): boolean {
  const override = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (override === 'true') return true;
  if (override === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

/** Opțiunile comune la setarea și ștergerea cookie-ului (fără `maxAge`). */
export function authCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isAuthCookieSecure(),
    // Web-ul și API-ul sunt pe același site (SERVE_WEB în producție; localhost:5173 și :4000
    // în dezvoltare — portul nu schimbă site-ul), deci Lax ajunge. Un frontend pe alt domeniu
    // ar cere `none` + `secure`.
    sameSite: 'lax',
    path: '/',
  };
}

export function authCookieOptions(): CookieOptions {
  return { ...authCookieBaseOptions(), maxAge: getAuthTokenTtlMs() };
}
