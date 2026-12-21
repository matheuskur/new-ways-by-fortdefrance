"use client"

import { UserRoundSearch } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"

/**
 * Aviso de CPF ou CNPJ já cadastrado na empresa, com a opção de abrir o
 * cliente existente.
 */
export function DocumentTakenDialog({
  owner,
  onCancel,
  onOpen,
}: {
  /** Id do cliente existente; `null` se a API não o informou; `undefined` fecha. */
  owner: string | null | undefined
  onCancel: () => void
  onOpen: (id: string) => void
}) {
  return (
    <ConfirmDialog
      open={owner !== undefined}
      icon={UserRoundSearch}
      tone="info"
      title="CPF/CNPJ já cadastrado"
      description="Já existe um cliente com este CPF/CNPJ nesta empresa. Abra o cadastro existente para conferir ou atualizar os dados. O que foi preenchido aqui será descartado."
      confirmLabel="Abrir cliente"
      cancelLabel="Voltar ao formulário"
      blockedReason={
        owner === null
          ? "Não foi possível identificar o cliente existente."
          : undefined
      }
      onCancel={onCancel}
      onConfirm={() => {
        if (owner) onOpen(owner)
      }}
    />
  )
}
