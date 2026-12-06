export const precodeLength = 4

/** Mantém apenas letras e números, em maiúsculas, até o tamanho do pré-código. */
export function normalizePrecode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, precodeLength)
}

/**
 * Código de desbloqueio de rádios e multimídias Renault a partir do pré-código
 * normalizado (ex.: "A123" → "0086"). Retorna `null` quando o pré-código não
 * gera um código válido de quatro dígitos.
 */
export function calculateRadioCode(precode: string): string | null {
  if (!/^[A-Z0-9]{4}$/.test(precode)) return null
  const [a, b, c, d] = Array.from(precode, (char) => char.charCodeAt(0))
  const x = b + a * 10 - 698
  // O último termo usa módulo por x.
  if (x === 0) return null
  const y = d + c * 10 + x - 528
  const z = (y * 7) % 100
  const code = Math.floor(z / 10) + (z % 10) * 10 + ((259 % x) % 100) * 100
  if (code < 0 || code > 9999) return null
  return String(code).padStart(precodeLength, "0")
}
