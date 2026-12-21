/** Siglas das 27 unidades federativas. */
export const BRAZILIAN_STATES = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;

/** DDDs em uso no Brasil (Anatel). */
export const BRAZILIAN_AREA_CODES: ReadonlySet<string> = new Set(
  [
    11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43,
    44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77,
    79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
  ].map(String),
);

/** Celular brasileiro com 11 dígitos: DDD válido, 9 e mais 8 dígitos. */
export function isValidMobilePhone(phone: string): boolean {
  return /^\d{2}9\d{8}$/.test(phone) && BRAZILIAN_AREA_CODES.has(phone.slice(0, 2));
}

/**
 * Telefone fixo (10 dígitos: DDD e número começando de 2 a 5) ou celular (11
 * dígitos), com DDD válido. Usado nos clientes pessoa jurídica.
 */
export function isValidPhone(phone: string): boolean {
  if (phone.length === 11) return isValidMobilePhone(phone);
  return /^\d{2}[2-5]\d{7}$/.test(phone) && BRAZILIAN_AREA_CODES.has(phone.slice(0, 2));
}

/** Só os dígitos do texto, para CPF, celular e CEP digitados com máscara. */
export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}
