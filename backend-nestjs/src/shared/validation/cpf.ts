/**
 * Valida um CPF de 11 dígitos, sem pontuação, pelos dígitos verificadores.
 * Sequências repetidas (`11111111111`) passam no cálculo, mas não são CPFs reais.
 *
 * O frontend repete o algoritmo em `lib/documents.ts`; os testes dos dois lados
 * usam os mesmos casos.
 */
export function isValidCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digits = Array.from(cpf, Number);
  const check = (length: number) => {
    const sum = digits
      .slice(0, length)
      .reduce((total, digit, index) => total + digit * (length + 1 - index), 0);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === digits[9] && check(10) === digits[10];
}
