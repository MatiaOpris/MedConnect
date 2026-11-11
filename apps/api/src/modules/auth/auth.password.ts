import * as argon2 from 'argon2';

/**
 * Parametrii argon2id pentru toate parolele (egali cu valorile implicite ale bibliotecii,
 * dar fixați explicit ca hash-ul dummy de mai jos să rămână sincronizat cu ei).
 */
export const PASSWORD_HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
} as const;

/**
 * Hash argon2id fix (parola nu contează), generat cu `PASSWORD_HASH_OPTIONS`. Se verifică
 * atunci când emailul nu există, ca timpul de răspuns să fie comparabil cu cel pentru o
 * parolă greșită. Dacă schimbi `PASSWORD_HASH_OPTIONS`, regenerează-l (testul o cere).
 */
export const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$z/pCsyakhW+6BH4WguZvPw$BiEEJ+OW/Xfe4v6tWUdGjgqt1r9B1Ab2FV7aJoOZAc8';

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, PASSWORD_HASH_OPTIONS);
}
