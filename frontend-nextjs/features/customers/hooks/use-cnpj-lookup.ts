"use client"

import { useEffect, useRef, useState } from "react"
import type { UseFormReturn } from "react-hook-form"

import { toastManager } from "@/components/ui/toast"
import { isValidCnpj, normalizeCnpj } from "@/lib/documents"
import { lookupCompany, type CnpjLookup } from "@/lib/minha-receita"
import { mergeCompanyRegistration, type CustomerFormData } from "../schemas"
import { findCustomerIdByDocument } from "../services/customers-api"

/**
 * Consulta o CNPJ no Minha Receita, direto do navegador, e preenche os campos
 * vazios do formulário. Só consulta CNPJ válido e diferente do último
 * consultado. Antes, procura o CNPJ entre os clientes da empresa e, se ele já
 * for cliente, chama `onDocumentTaken` sem consultar fora. CNPJ não encontrado
 * ou falha liberam o preenchimento manual.
 */
export function useCnpjLookup(
  form: UseFormReturn<CustomerFormData>,
  onDocumentTaken: (customerId: string) => void
) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<CnpjLookup | null>(null)
  /** Aviso sob o CNPJ quando não houve dados (não encontrado ou falha). */
  const [notice, setNotice] = useState<string | null>(null)
  const lastQueried = useRef("")
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  async function lookup() {
    const { type, document } = form.getValues()
    const cnpj = normalizeCnpj(document)
    if (
      type !== "company" ||
      !isValidCnpj(cnpj) ||
      cnpj === lastQueried.current
    )
      return
    lastQueried.current = cnpj

    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setPending(true)
    setNotice(null)
    // O usuário trocou o CNPJ ou o tipo durante a consulta.
    const stale = () => {
      const now = form.getValues()
      return (
        current.signal.aborted ||
        now.type !== "company" ||
        normalizeCnpj(now.document) !== cnpj
      )
    }
    try {
      // Falha nesta busca não impede a consulta: o backend recusa o repetido ao salvar.
      const existing = await findCustomerIdByDocument(
        cnpj,
        current.signal
      ).catch(() => null)
      if (stale()) return
      if (existing) {
        setResult(null)
        onDocumentTaken(existing)
        return
      }
      const found = await lookupCompany(cnpj, current.signal)
      if (stale()) return
      if (!found) {
        setResult(null)
        lastQueried.current = ""
        setNotice(
          "Não encontrado na base da Receita. Se o CNPJ é recente, preencha os dados."
        )
        return
      }
      setResult(found)
      apply(found)
    } catch {
      if (current.signal.aborted) return
      setResult(null)
      // Permite tentar de novo no próximo blur.
      lastQueried.current = ""
      setNotice("Não foi possível consultar a Receita. Preencha os dados.")
      toastManager.add({
        type: "warning",
        title: "Não foi possível consultar o CNPJ",
        description: "Preencha os dados da empresa manualmente.",
      })
    } finally {
      if (controller.current === current) {
        controller.current = null
        setPending(false)
      }
    }
  }

  /** Preenche os campos vazios com os dados consultados. */
  function apply(found: CnpjLookup) {
    const current = form.getValues()
    const next = mergeCompanyRegistration(current, found.company)
    const options = { shouldDirty: true, shouldValidate: true } as const
    for (const field of [
      "name",
      "tradeName",
      "phone",
      "email",
      "noAddress",
    ] as const)
      if (next[field] !== current[field])
        form.setValue(field, next[field], options)
    if (JSON.stringify(next.address) !== JSON.stringify(current.address))
      form.setValue("address", next.address, options)
  }

  /** Esquece a consulta (ao trocar o tipo, desligar a chave ou mudar o CNPJ). */
  function reset() {
    controller.current?.abort()
    lastQueried.current = ""
    setResult(null)
    setNotice(null)
  }

  return {
    lookup,
    reset,
    pending,
    result,
    notice,
  }
}
