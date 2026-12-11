/**
 * Curăță datele cu caracter personal (PII) înainte ca textul să fie trimis către un API extern de LLM
 * sau înregistrat în loguri. Păstrează intacte valorile clinice uzuale (tensiune, temperatură, doze, durate).
 */

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const CNP_PATTERN = /\b[1-8]\d{12}\b/g;
const IBAN_PATTERN = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
const URL_PATTERN = /\bhttps?:\/\/[^\s,;)"]+/gi;

// Numere de telefon românești (07xx xxx xxx, 02x xxx xx xx, +40 7xx xxx xxx) și internaționale (minim 9 cifre)
const RO_PHONE_PATTERN = /(?:\+40|0040|(?<![0-9])0)[\s.-]*[237](?:[\s.-]*\d){8}\b/g;
const INTL_PHONE_PATTERN = /(?:\+|00)\d{1,3}[\s.-]?(?:\d[\s.-]?){8,12}\d\b/g;

// Formule explicite de identificare cu nume propriu în română (ex: „Mă numesc Ion Popescu”, „Pacienta Maria Ionescu”)
const NAME_INTRO_PATTERN =
  /\b([Mm][ăa]\s+numesc|[Nn]umele\s+meu\s+este|[Ss]unt\s+(?:[Dd]omnul|[Dd]oamna|[Dd]l\.?|[Dd]na\.?)|[Pp]acient(?:ul|a)?|[Dd]omnul|[Dd]oamna|[Dd]r\.?)\s+([A-ZĂÂÎȘȚ][a-zăâîșț-]+(?:\s+[A-ZĂÂÎȘȚ][a-zăâîșț-]+){0,2})\b/g;

export function sanitizePii(rawText: string): string {
  return rawText
    .replace(URL_PATTERN, '[LINK_ANONIMIZAT]')
    .replace(EMAIL_PATTERN, '[EMAIL_ANONIMIZAT]')
    .replace(IBAN_PATTERN, '[IBAN_ANONIMIZAT]')
    .replace(CNP_PATTERN, '[CNP_ANONIMIZAT]')
    .replace(RO_PHONE_PATTERN, '[TELEFON_ANONIMIZAT]')
    .replace(INTL_PHONE_PATTERN, '[TELEFON_ANONIMIZAT]')
    .replace(NAME_INTRO_PATTERN, '$1 [NUME_ANONIMIZAT]')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsPotentialPii(text: string): boolean {
  const patterns = [
    EMAIL_PATTERN,
    CNP_PATTERN,
    IBAN_PATTERN,
    URL_PATTERN,
    RO_PHONE_PATTERN,
    INTL_PHONE_PATTERN,
    NAME_INTRO_PATTERN,
  ];
  return patterns.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}
