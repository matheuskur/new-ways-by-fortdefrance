/**
 * CNPJ alfanumérico (IN RFB 2.229/2024): 12 caracteres de letras maiúsculas ou
 * dígitos e 2 dígitos verificadores. Cada caractere vale o código ASCII menos
 * 48 (`0` a `9` valem 0 a 9; `A` vale 17), o que mantém o cálculo dos CNPJs só
 * com números.
 *
 * O frontend repete o algoritmo em `lib/documents.ts`; os testes dos dois lados
 * usam os mesmos casos.
 */
export const CNPJ_PATTERN = /^[A-Z0-9]{12}\d{2}$/;

/** Tira pontos, barra, hífen e espaços e passa as letras para maiúsculas. */
export function normalizeCnpj(value: string): string {
  return value.replace(/[\s./-]/g, '').toUpperCase();
}

/**
 * Valida um CNPJ já normalizado pelos dígitos verificadores. Sequências
 * repetidas (`11111111111111`) passam no cálculo, mas não são CNPJs reais.
 */
export function isValidCnpj(cnpj: string): boolean {
  if (!CNPJ_PATTERN.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false;
  const values = Array.from(cnpj, (char) => char.charCodeAt(0) - 48);
  // Pesos de 2 a 9, da direita para a esquerda, recomeçando em 2.
  const check = (length: number) => {
    const sum = values
      .slice(0, length)
      .reduce((total, value, index) => total + value * (2 + ((length - 1 - index) % 8)), 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === values[12] && check(13) === values[13];
}
