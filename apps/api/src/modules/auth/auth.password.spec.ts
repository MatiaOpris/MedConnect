import * as argon2 from 'argon2';
import { DUMMY_PASSWORD_HASH, PASSWORD_HASH_OPTIONS, hashPassword } from './auth.password';

/** Folosește argon2 real (fără mock), ca să prindă desincronizarea hash-ului dummy. */
describe('auth.password', () => {
  it('hash-ul dummy are aceiași parametri ca hash-urile reale', async () => {
    expect(await argon2.needsRehash(DUMMY_PASSWORD_HASH, PASSWORD_HASH_OPTIONS)).toBe(false);

    const real = await hashPassword('Parola123');
    const params = (hash: string) => hash.split('$').slice(1, 4).join('$');
    expect(params(DUMMY_PASSWORD_HASH)).toBe(params(real));
  });

  it('hash-ul dummy e valid și nu acceptă o parolă oarecare', async () => {
    await expect(argon2.verify(DUMMY_PASSWORD_HASH, 'Parola123')).resolves.toBe(false);
  });
});
