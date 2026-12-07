"use client"

import { useRouter } from "next/navigation"
import { toastManager } from "@/components/ui/toast"
import { getErrorCode, getHttpStatus } from "@/lib/api"
import { superuserErrorMessages } from "../schemas"

/**
 * `onError` das operações da área: usa a mensagem do código devolvido pela API.
 * Um 403 sem código indica que o acesso de superusuário foi revogado: a página
 * é recarregada no servidor, que redireciona para fora da área.
 */
export function useSuperuserError(title: string, fallback: string) {
  const router = useRouter()
  return (error: unknown) => {
    const code = getErrorCode(error)
    const status = getHttpStatus(error)
    if (status === 403 && !code) router.refresh()
    toastManager.add({
      title,
      description:
        (code && superuserErrorMessages[code]) ||
        (status === 403
          ? "Seu acesso de superusuário não está mais ativo."
          : status === 400
            ? "Confira os dados informados e tente novamente."
            : fallback),
      type: "error",
    })
  }
}
