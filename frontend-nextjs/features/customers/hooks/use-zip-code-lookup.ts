"use client"

import { useEffect, useRef, useState } from "react"
import type { UseFormReturn } from "react-hook-form"

import { toastManager } from "@/components/ui/toast"
import { onlyDigits } from "@/lib/masks"
import { lookupZipCode } from "@/lib/viacep"
import type { CustomerFormData } from "../schemas"

const filled = { shouldDirty: true, shouldValidate: true } as const

/**
 * Preenche o endereço pelo CEP (ViaCEP) ao sair do campo. Com o endereço
 * encontrado, grava o CEP em `address.lookedUpZipCode`, que trava Cidade e UF
 * enquanto o CEP não mudar. CEP inexistente ou falha na consulta liberam o
 * preenchimento manual. Só consulta quando o CEP mudou desde a última consulta
 * (ou desde o valor salvo, na edição), para não sobrescrever o endereço à toa.
 */
export function useZipCodeLookup(form: UseFormReturn<CustomerFormData>) {
  const [pending, setPending] = useState(false)
  const lastQueried = useRef(onlyDigits(form.getValues("address.zipCode")))
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  /** `force` consulta de novo o mesmo CEP (lupa ao lado do campo). */
  async function lookup(force = false) {
    const { foreign, zipCode } = form.getValues("address")
    const digits = onlyDigits(zipCode)
    if (
      foreign ||
      digits.length !== 8 ||
      (!force && digits === lastQueried.current)
    )
      return
    lastQueried.current = digits

    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setPending(true)
    try {
      const address = await lookupZipCode(digits, current.signal)
      // O usuário mudou o CEP ou marcou Estrangeiro durante a consulta.
      const now = form.getValues("address")
      if (
        current.signal.aborted ||
        now.foreign ||
        onlyDigits(now.zipCode) !== digits
      )
        return
      if (!address) {
        form.setValue("address.lookedUpZipCode", "")
        form.setError("address.zipCode", {
          type: "manual",
          message: "CEP não encontrado. Confira ou preencha o endereço.",
        })
        return
      }
      // Logradouro e bairro vazios (CEP geral da cidade) mantêm o que foi digitado.
      if (address.street)
        form.setValue("address.street", address.street, filled)
      if (address.district)
        form.setValue("address.district", address.district, filled)
      form.setValue("address.city", address.city, filled)
      form.setValue("address.state", address.state, filled)
      form.setValue("address.lookedUpZipCode", digits)
    } catch {
      if (current.signal.aborted) return
      // Permite tentar de novo no próximo blur.
      lastQueried.current = ""
      form.setValue("address.lookedUpZipCode", "")
      toastManager.add({
        type: "warning",
        title: "Não foi possível consultar o CEP",
        description: "Preencha o endereço manualmente.",
      })
    } finally {
      if (controller.current === current) {
        controller.current = null
        setPending(false)
      }
    }
  }

  /** Cancela a consulta e esquece o último CEP (ao alternar Estrangeiro). */
  function reset() {
    controller.current?.abort()
    lastQueried.current = ""
  }

  return { lookup, reset, pending }
}
