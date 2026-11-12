import {
  authCookieBaseOptions,
  authCookieOptions,
  getAuthTokenTtlMs,
  getAuthTokenTtlSeconds,
  parseDurationMs,
} from './auth.cookie';

describe('auth.cookie', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  describe('parseDurationMs (aceleași formate ca `ms`/jsonwebtoken)', () => {
    it.each([
      ['7d', 604_800_000],
      ['7D', 604_800_000],
      ['15m', 900_000],
      ['2h', 7_200_000],
      ['1.5h', 5_400_000],
      ['.5h', 1_800_000],
      ['30s', 30_000],
      ['1w', 604_800_000],
      ['5000', 5000],
      ['1000ms', 1000],
      ['  2h  ', 7_200_000],
      ['1 day', 86_400_000],
      ['15 mins', 900_000],
      ['15 minutes', 900_000],
      ['2 hrs', 7_200_000],
      ['3 weeks', 1_814_400_000],
      ['10 secs', 10_000],
    ])('%p → %d ms', (input, expected) => {
      expect(parseDurationMs(input)).toBe(expected);
    });

    it.each(['', 'abc', '0', '999', '500ms', '0.5s', '15 minuts', '7 zile', '-1d', '1d2h'])(
      '%p → null (invalid sau sub o secundă)',
      (input) => {
        expect(parseDurationMs(input)).toBeNull();
      },
    );
  });

  describe('getAuthTokenTtlMs', () => {
    it.each([undefined, '', '   '])('JWT_EXPIRES_IN=%p → implicit 7d', (value) => {
      if (value === undefined) delete process.env.JWT_EXPIRES_IN;
      else process.env.JWT_EXPIRES_IN = value;
      expect(getAuthTokenTtlMs()).toBe(604_800_000);
    });

    it.each(['15 minuts', 'abc', '500'])(
      'JWT_EXPIRES_IN=%p invalid → eroare, nu 7 zile în tăcere',
      (value) => {
        process.env.JWT_EXPIRES_IN = value;
        expect(() => getAuthTokenTtlMs()).toThrow(`JWT_EXPIRES_IN invalid: "${value}"`);
        expect(() => authCookieOptions()).toThrow();
      },
    );
  });

  it('maxAge și TTL-ul JWT derivă din aceeași valoare JWT_EXPIRES_IN', () => {
    process.env.JWT_EXPIRES_IN = '1h';
    expect(authCookieOptions().maxAge).toBe(3_600_000);
    expect(getAuthTokenTtlSeconds()).toBe(3600);
  });

  it('TTL-ul în secunde e rotunjit în jos (1500 ms → 1 s)', () => {
    process.env.JWT_EXPIRES_IN = '1500';
    expect(getAuthTokenTtlSeconds()).toBe(1);
  });

  it('opțiunile de ștergere nu au maxAge, restul sunt identice', () => {
    const { maxAge, ...rest } = authCookieOptions();
    expect(maxAge).toBeDefined();
    expect(authCookieBaseOptions()).toEqual(rest);
  });

  describe('secure', () => {
    it('true în producție, cu httpOnly, sameSite lax și path /', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.COOKIE_SECURE;
      expect(authCookieBaseOptions()).toEqual({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      });
    });

    it('false în afara producției', () => {
      process.env.NODE_ENV = 'test';
      delete process.env.COOKIE_SECURE;
      expect(authCookieBaseOptions().secure).toBe(false);
    });

    it.each([
      ['staging', 'true', true],
      ['staging', ' TRUE ', true],
      ['production', 'false', false],
      ['production', 'altceva', true],
      ['development', '', false],
    ])('NODE_ENV=%p, COOKIE_SECURE=%p → secure=%p', (nodeEnv, override, expected) => {
      process.env.NODE_ENV = nodeEnv;
      process.env.COOKIE_SECURE = override;
      expect(authCookieBaseOptions().secure).toBe(expected);
    });
  });
});
