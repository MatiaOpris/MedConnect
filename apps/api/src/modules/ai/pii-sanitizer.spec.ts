import { containsPotentialPii, sanitizePii } from './pii-sanitizer';

describe('pii-sanitizer', () => {
  it('elimină CNP, email, telefon, IBAN, linkuri și nume explicite', () => {
    const input =
      'Mă numesc Ion Popescu, CNP 1950512401234, email ion.popescu@example.com, telefon +40 722 123 456, IBAN RO49AAAA1B31007593840000, vezi https://example.org/fisa. Am dureri în piept.';

    const sanitized = sanitizePii(input);

    expect(sanitized).not.toContain('Ion Popescu');
    expect(sanitized).not.toContain('1950512401234');
    expect(sanitized).not.toContain('ion.popescu@example.com');
    expect(sanitized).not.toContain('722 123 456');
    expect(sanitized).not.toContain('RO49AAAA1B31007593840000');
    expect(sanitized).not.toContain('https://example.org/fisa');
    expect(sanitized).toContain('[NUME_ANONIMIZAT]');
    expect(sanitized).toContain('[CNP_ANONIMIZAT]');
    expect(sanitized).toContain('[EMAIL_ANONIMIZAT]');
    expect(sanitized).toContain('[TELEFON_ANONIMIZAT]');
    expect(sanitized).toContain('[IBAN_ANONIMIZAT]');
    expect(sanitized).toContain('[LINK_ANONIMIZAT]');
    expect(sanitized).toContain('Am dureri în piept.');
    expect(containsPotentialPii(sanitized)).toBe(false);
  });

  it('elimină și numere de telefon locale românești (07xx / 02x)', () => {
    const sanitized = sanitizePii('Pacienta Maria Ionescu, tel 0744-556-677 sau 021 311 22 33, migrene puternice.');

    expect(sanitized).not.toContain('Maria Ionescu');
    expect(sanitized).not.toContain('0744-556-677');
    expect(sanitized).not.toContain('021 311 22 33');
    expect(sanitized).toContain('migrene puternice.');
  });

  it('păstrează intacte valorile clinice și duratele uzuale', () => {
    const clinicalText =
      'Tensiune arterială 145/92 mmHg, temperatură 38.5 grade, puls 105 bpm, iau paracetamol 500 mg de 3 zile, vârstă 42 ani.';

    expect(sanitizePii(clinicalText)).toBe(clinicalText);
    expect(containsPotentialPii(clinicalText)).toBe(false);
  });

  it('detectează PII potențial în texte brute', () => {
    expect(containsPotentialPii('Emailul meu este test@medconnect.ro')).toBe(true);
    expect(containsPotentialPii('CNP 2890101123456')).toBe(true);
    expect(containsPotentialPii('Am dureri de genunchi la urcatul scărilor.')).toBe(false);
  });
});
