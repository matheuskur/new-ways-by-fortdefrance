import { z } from "zod"

import { BRAZILIAN_STATES } from "@/lib/documents"

/** Tempo máximo da consulta; depois dele, o usuário preenche à mão. */
const TIMEOUT_MS = 8000

// O ViaCEP responde `{ erro: true }` (ou `"true"`) quando o CEP não existe.
const viaCepResponseSchema = z.union([
  z.object({ erro: z.union([z.literal(true), z.literal("true")]) }),
  z.object({
    logradouro: z.string(),
    bairro: z.string(),
    localidade: z.string().min(1),
    uf: z.enum(BRAZILIAN_STATES),
  }),
])

export type ZipCodeAddress = {
  street: string
  district: string
  city: string
  state: (typeof BRAZILIAN_STATES)[number]
}

/**
 * Consulta o endereço de um CEP (8 dígitos) no ViaCEP, serviço público e
 * gratuito, direto do navegador: só o CEP sai da aplicação. Devolve `null`
 * quando o CEP não existe e lança erro em falha de rede, tempo esgotado ou
 * resposta inesperada. Logradouro e bairro podem vir vazios (CEP geral de
 * cidade pequena).
 */
export async function lookupZipCode(
  zipCode: string,
  signal?: AbortSignal
): Promise<ZipCodeAddress | null> {
  if (!/^\d{8}$/.test(zipCode)) throw new Error("O CEP deve ter 8 dígitos.")
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const response = await fetch(`https://viacep.com.br/ws/${zipCode}/json/`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Accept: "application/json" },
  })
  if (!response.ok) throw new Error(`ViaCEP respondeu ${response.status}.`)
  const data = viaCepResponseSchema.parse(await response.json())
  if ("erro" in data) return null
  return {
    street: data.logradouro.trim(),
    district: data.bairro.trim(),
    city: data.localidade.trim(),
    state: data.uf,
  }
}
