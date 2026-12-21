"use client"

import { useState } from "react"

const storageKey = (userId: string) => `customers:cnpj-autofill:${userId}`

function read(userId: string) {
  try {
    return window.localStorage.getItem(storageKey(userId)) !== "off"
  } catch {
    // Armazenamento bloqueado (modo privado, política do navegador).
    return true
  }
}

/**
 * Preferência da chave "Preencher pelo CNPJ", guardada no navegador por
 * usuário e reaproveitada nos próximos cadastros. Ligada por padrão.
 */
export function useCnpjAutofillPreference(userId: string) {
  // O formulário só existe no navegador (modal aberto por interação).
  const [enabled, setEnabled] = useState(() => read(userId))

  function update(next: boolean) {
    setEnabled(next)
    try {
      window.localStorage.setItem(storageKey(userId), next ? "on" : "off")
    } catch {
      // Sem armazenamento, a escolha vale só para este cadastro.
    }
  }

  return [enabled, update] as const
}
