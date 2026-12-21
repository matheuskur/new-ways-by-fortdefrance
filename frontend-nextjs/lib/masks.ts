export function maskCurrency(value: string) {
  const digits = value.replace(/\D/g, "")
  return digits
    ? (Number(digits) / 100).toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : ""
}

export function parseBrazilianAmount(value: string): number {
  const text = value.trim().replace(/^R\$\s*/, "")
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(text)) return NaN
  return Number(text.replaceAll(".", "").replace(",", "."))
}
export const formatMoney = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

/** Só os dígitos do texto, para enviar CPF, celular e CEP sem máscara. */
export function onlyDigits(value: string) {
  return value.replace(/\D/g, "")
}

/** Máscara progressiva do CPF durante a digitação: `000.000.000-00`. */
export function maskCpf(value: string) {
  const digits = onlyDigits(value).slice(0, 11)
  return digits
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2")
}

/** CPF gravado (11 dígitos) para exibição; outro valor volta como veio. */
export function formatCpf(cpf: string) {
  return /^\d{11}$/.test(cpf) ? maskCpf(cpf) : cpf
}

/** Máscara progressiva do celular durante a digitação: `(51) 9 9617-4061`. */
export function maskPhone(value: string) {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ""
  const area = `(${digits.slice(0, 2)})`
  if (digits.length === 3) return `${area} ${digits[2]}`
  const rest = digits.slice(3)
  return `${area} ${digits[2]} ${rest.slice(0, 4)}${rest.length > 4 ? `-${rest.slice(4)}` : ""}`
}

/** Celular gravado (11 dígitos) para exibição; outro valor volta como veio. */
export function formatPhone(phone: string) {
  return /^\d{11}$/.test(phone) ? maskPhone(phone) : phone
}

/**
 * Máscara progressiva do CNPJ, numérico ou alfanumérico: `AA.AAA.AAA/AAAA-00`.
 * Letras passam para maiúsculas; os 2 verificadores aceitam só dígitos.
 */
export function maskCnpj(value: string) {
  const chars = value.toUpperCase().replace(/[^A-Z0-9]/g, "")
  const base = chars.slice(0, 12)
  const check = chars.slice(12).replace(/\D/g, "").slice(0, 2)
  const parts = [
    base.slice(0, 2),
    base.slice(2, 5),
    base.slice(5, 8),
    base.slice(8, 12),
    check,
  ]
  let masked = parts[0]
  if (parts[1]) masked += `.${parts[1]}`
  if (parts[2]) masked += `.${parts[2]}`
  if (parts[3]) masked += `/${parts[3]}`
  if (parts[4]) masked += `-${parts[4]}`
  return masked
}

/** CNPJ gravado (14 caracteres) para exibição; outro valor volta como veio. */
export function formatCnpj(cnpj: string) {
  return /^[A-Z0-9]{12}\d{2}$/.test(cnpj) ? maskCnpj(cnpj) : cnpj
}

/** CPF ou CNPJ gravado, formatado conforme o tipo do cliente. */
export function formatDocument(type: "person" | "company", document: string) {
  return type === "company" ? formatCnpj(document) : formatCpf(document)
}

/**
 * Máscara progressiva de telefone fixo ou celular: `(51) 2121-6600` até 10
 * dígitos e `(51) 9 9617-4061` com 11.
 */
export function maskAnyPhone(value: string) {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length === 11) return maskPhone(digits)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ""
  const rest = digits.slice(2)
  return `(${digits.slice(0, 2)}) ${rest.slice(0, 4)}${rest.length > 4 ? `-${rest.slice(4)}` : ""}`
}

/** Telefone gravado (10 ou 11 dígitos) para exibição; outro valor volta como veio. */
export function formatAnyPhone(phone: string) {
  return /^\d{10,11}$/.test(phone) ? maskAnyPhone(phone) : phone
}

/** Máscara progressiva do CEP durante a digitação: `00000-000`. */
export function maskZipCode(value: string) {
  const digits = onlyDigits(value).slice(0, 8)
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

/** CEP gravado (8 dígitos) para exibição; outro valor volta como veio. */
export function formatZipCode(zipCode: string) {
  return /^\d{8}$/.test(zipCode) ? maskZipCode(zipCode) : zipCode
}

/** Data `aaaa-mm-dd` para exibição em `dd/mm/aaaa`, sem passar por fuso horário. */
export function formatDateOnly(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value
}
