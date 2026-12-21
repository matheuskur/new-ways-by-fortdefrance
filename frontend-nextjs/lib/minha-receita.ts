import { z } from "zod"

import { BRAZILIAN_STATES, isValidPhone } from "@/lib/documents"

/** Tempo máximo da consulta; depois dele, o usuário preenche à mão. */
const TIMEOUT_MS = 10000
const BASE_URL = "https://minhareceita.org"

/**
 * Resposta do Minha Receita, só com os campos usados. `z.object` descarta o
 * resto, inclusive o quadro de sócios (`qsa`), que não é exibido nem guardado.
 * Os textos vêm vazios (`""`) quando a Receita não os tem.
 */
export const minhaReceitaCompanySchema = z.object({
  cnpj: z.string(),
  razao_social: z.string(),
  nome_fantasia: z.string().nullish(),
  ddd_telefone_1: z.string().nullish(),
  ddd_telefone_2: z.string().nullish(),
  email: z.string().nullish(),
  cep: z.string().nullish(),
  descricao_tipo_de_logradouro: z.string().nullish(),
  logradouro: z.string().nullish(),
  numero: z.string().nullish(),
  complemento: z.string().nullish(),
  bairro: z.string().nullish(),
  municipio: z.string().nullish(),
  uf: z.string().nullish(),
  descricao_situacao_cadastral: z.string().nullish(),
  data_situacao_cadastral: z.string().nullish(),
  natureza_juridica: z.string().nullish(),
  cnae_fiscal_descricao: z.string().nullish(),
  porte: z.string().nullish(),
})
export type MinhaReceitaCompany = z.infer<typeof minhaReceitaCompanySchema>

/** Empresa normalizada para o cadastro de cliente. */
export type CompanyRegistration = {
  cnpj: string
  legalName: string
  tradeName: string | null
  /** Fixo ou celular válido, só com dígitos. */
  phone: string | null
  email: string | null
  address: {
    /** 8 dígitos. */
    zipCode: string | null
    street: string | null
    /** Só dígitos; nulo quando não veio ou não é um número ("KM 5"). */
    number: string | null
    /** A Receita informa "SN" ou "S/N". */
    withoutNumber: boolean
    complement: string | null
    district: string | null
    city: string | null
    state: (typeof BRAZILIAN_STATES)[number] | null
  }
  /** Situação cadastral (ATIVA, BAIXADA, INAPTA, SUSPENSA, NULA) e a data dela. */
  registrationStatus: { description: string | null; date: string | null }
  legalNature: string | null
  mainActivity: string | null
  size: string | null
}

/**
 * Resultado da consulta. O lote dos dados (`GET /updated`) fica de fora: essa
 * rota não libera CORS, e o navegador bloqueia a chamada.
 */
export type CnpjLookup = { company: CompanyRegistration }

/** Texto de uma linha, sem espaços repetidos, cortado no limite do cadastro; vazio vira `null`. */
function text(value: string | null | undefined, max: number) {
  const clean = value?.trim().replace(/\s+/g, " ")
  return clean ? clean.slice(0, max).trimEnd() : null
}

const upper = (value: string | null | undefined, max: number) =>
  text(value, max)?.toLocaleUpperCase("pt-BR") ?? null

/** Tipo e logradouro juntos ("RUA" + "DOS ANDRADAS"), sem repetir o tipo. */
function street(
  type: string | null | undefined,
  name: string | null | undefined
) {
  const kind = upper(type, 40)
  const base = upper(name, 200)
  if (!base) return null
  if (!kind || base === kind || base.startsWith(`${kind} `)) return base
  return text(`${kind} ${base}`, 200)
}

function phone(...candidates: (string | null | undefined)[]) {
  for (const candidate of candidates) {
    const digits = (candidate ?? "").replace(/\D/g, "")
    if (isValidPhone(digits)) return digits
  }
  return null
}

function email(value: string | null | undefined) {
  const clean = value?.trim().toLowerCase()
  return clean && z.email().max(254).safeParse(clean).success ? clean : null
}

const isState = (
  value: string | null
): value is (typeof BRAZILIAN_STATES)[number] =>
  (BRAZILIAN_STATES as readonly (string | null)[]).includes(value)

/** Converte a resposta do Minha Receita nos campos do cadastro de cliente. */
export function toCompanyRegistration(
  raw: MinhaReceitaCompany
): CompanyRegistration {
  const legalName = upper(raw.razao_social, 200) ?? ""
  const tradeName = upper(raw.nome_fantasia, 200)
  const number = text(raw.numero, 20)?.toUpperCase() ?? null
  const zipCode = (raw.cep ?? "").replace(/\D/g, "")
  const state = text(raw.uf, 2)?.toUpperCase() ?? null
  const date = raw.data_situacao_cadastral
  return {
    cnpj: raw.cnpj.toUpperCase(),
    legalName,
    tradeName: tradeName === legalName ? null : tradeName,
    phone: phone(raw.ddd_telefone_1, raw.ddd_telefone_2),
    email: email(raw.email),
    address: {
      zipCode: zipCode.length === 8 ? zipCode : null,
      street: street(raw.descricao_tipo_de_logradouro, raw.logradouro),
      number: number && /^\d{1,10}$/.test(number) ? number : null,
      withoutNumber: number !== null && /^S\/?N$/.test(number),
      complement: upper(raw.complemento, 200),
      district: upper(raw.bairro, 120),
      city: upper(raw.municipio, 120),
      state: isState(state) ? state : null,
    },
    registrationStatus: {
      description: upper(raw.descricao_situacao_cadastral, 40),
      date: date && z.iso.date().safeParse(date).success ? date : null,
    },
    legalNature: text(raw.natureza_juridica, 200),
    mainActivity: text(raw.cnae_fiscal_descricao, 300),
    size: text(raw.porte, 80),
  }
}

function withTimeout(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

/**
 * Consulta os dados de um CNPJ (já validado, só letras maiúsculas e dígitos) no
 * Minha Receita, serviço público e gratuito com os dados abertos da Receita
 * Federal, direto do navegador, como o ViaCEP. Devolve `null` quando o CNPJ não
 * está na base (recente ou recusado) e lança erro em falha de rede, tempo
 * esgotado ou resposta inesperada. A resposta bruta não é guardada nem
 * registrada: só a empresa normalizada sai daqui.
 */
export async function lookupCompany(
  cnpj: string,
  signal?: AbortSignal
): Promise<CnpjLookup | null> {
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) throw new Error("CNPJ inválido.")
  const response = await fetch(`${BASE_URL}/${cnpj}`, {
    signal: withTimeout(signal),
    headers: { Accept: "application/json" },
  })
  // 400: a base não aceitou o CNPJ; 404: não encontrado. Ambos liberam o preenchimento manual.
  if (response.status === 404 || response.status === 400) return null
  if (!response.ok)
    throw new Error(`Minha Receita respondeu ${response.status}.`)
  const company = toCompanyRegistration(
    minhaReceitaCompanySchema.parse(await response.json())
  )
  return { company }
}
