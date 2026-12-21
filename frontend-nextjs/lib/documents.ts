// Regras de documentos brasileiros. O backend repete as mesmas regras
// (`backend-nestjs/src/shared/validation/`), e os testes usam os mesmos casos.

/** Siglas das 27 unidades federativas. */
export const BRAZILIAN_STATES = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
] as const
export type BrazilianState = (typeof BRAZILIAN_STATES)[number]

/** DDDs em uso no Brasil (Anatel). */
const AREA_CODES = new Set(
  [
    11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35,
    37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64,
    65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88,
    89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
  ].map(String)
)

/**
 * CPF de 11 dígitos, sem pontuação, com dígitos verificadores válidos.
 * Sequências repetidas (`11111111111`) passam no cálculo, mas não são CPFs reais.
 */
export function isValidCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false
  const digits = Array.from(cpf, Number)
  const check = (length: number) => {
    const sum = digits
      .slice(0, length)
      .reduce((total, digit, index) => total + digit * (length + 1 - index), 0)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return check(9) === digits[9] && check(10) === digits[10]
}

/** Celular brasileiro com 11 dígitos: DDD válido, 9 e mais 8 dígitos. */
export function isValidMobilePhone(phone: string) {
  return /^\d{2}9\d{8}$/.test(phone) && AREA_CODES.has(phone.slice(0, 2))
}

/** CNPJ alfanumérico (IN RFB 2.229/2024): 12 letras maiúsculas ou dígitos e 2 dígitos. */
export const CNPJ_PATTERN = /^[A-Z0-9]{12}\d{2}$/

/** Tira pontos, barra, hífen e espaços e passa as letras para maiúsculas. */
export function normalizeCnpj(value: string) {
  return value.replace(/[\s./-]/g, "").toUpperCase()
}

/**
 * CNPJ normalizado com dígitos verificadores válidos. Cada caractere vale o
 * código ASCII menos 48, o que mantém o cálculo dos CNPJs só com números.
 * Sequências repetidas passam no cálculo, mas não são CNPJs reais.
 */
export function isValidCnpj(cnpj: string) {
  if (!CNPJ_PATTERN.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false
  const values = Array.from(cnpj, (char) => char.charCodeAt(0) - 48)
  // Pesos de 2 a 9, da direita para a esquerda, recomeçando em 2.
  const check = (length: number) => {
    const sum = values
      .slice(0, length)
      .reduce(
        (total, value, index) =>
          total + value * (2 + ((length - 1 - index) % 8)),
        0
      )
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === values[12] && check(13) === values[13]
}

/** Fixo (10 dígitos, começando de 2 a 5 após o DDD) ou celular, com DDD válido. */
export function isValidPhone(phone: string) {
  if (phone.length === 11) return isValidMobilePhone(phone)
  return /^\d{2}[2-5]\d{7}$/.test(phone) && AREA_CODES.has(phone.slice(0, 2))
}
