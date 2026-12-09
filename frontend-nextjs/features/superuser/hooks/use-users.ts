"use client"

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toastManager } from "@/components/ui/toast"
import { getErrorCode, getErrorMessage } from "@/lib/api"
import type { UserStatus } from "../schemas"
import {
  deleteUser,
  grantSuperuser,
  listSuperusers,
  listUsers,
  restoreUser,
  revokeSuperuser,
} from "../services/superuser-api"
import { superuserKeys } from "./query-keys"
import { useSuperuserError } from "./use-superuser-error"

export function useAdminUsers(
  userId: string,
  search: string,
  status: UserStatus,
  page: number
) {
  return useQuery({
    queryKey: superuserKeys.users(userId, search, status, page),
    queryFn: ({ signal }) => listUsers(search, status, page, signal),
    placeholderData: keepPreviousData,
  })
}

export function useSuperusers(userId: string) {
  return useQuery({
    queryKey: superuserKeys.superusers(userId),
    queryFn: ({ signal }) => listSuperusers(signal),
  })
}

export function useGrantSuperuser(userId: string) {
  const queryClient = useQueryClient()
  const onError = useSuperuserError(
    "Não foi possível conceder o acesso",
    "Confira sua conexão e tente novamente."
  )
  return useMutation({
    mutationFn: (email: string) => grantSuperuser(email),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: superuserKeys.all(userId),
      })
      toastManager.add({
        title: "Superusuário adicionado",
        description: "Todos os superusuários foram avisados por e-mail.",
        type: "success",
      })
    },
    onError,
  })
}

export function useRevokeSuperuser(userId: string) {
  const queryClient = useQueryClient()
  const onError = useSuperuserError(
    "Não foi possível remover o acesso",
    "Confira sua conexão e tente novamente. O acesso foi mantido."
  )
  return useMutation({
    mutationFn: (targetId: string) => revokeSuperuser(targetId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: superuserKeys.all(userId),
      })
      toastManager.add({
        title: "Superusuário removido",
        description: "Todos os superusuários foram avisados por e-mail.",
        type: "success",
      })
    },
    onError,
  })
}

export function useDeleteUser(userId: string) {
  const queryClient = useQueryClient()
  const onError = useSuperuserError(
    "Não foi possível excluir a conta",
    "Confira sua conexão e tente novamente. A conta foi mantida."
  )
  return useMutation({
    mutationFn: (targetId: string) => deleteUser(targetId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: superuserKeys.all(userId),
      })
      toastManager.add({
        title: "Conta excluída",
        description:
          "As sessões foram encerradas e a pessoa foi avisada por e-mail.",
        type: "success",
      })
    },
    onError: (error) => {
      // A recusa por empresa sem outro proprietário traz os nomes das empresas.
      if (getErrorCode(error) === "LAST_OWNER") {
        toastManager.add({
          title: "Não foi possível excluir a conta",
          description: getErrorMessage(
            error,
            "A conta é a única proprietária de uma empresa."
          ),
          type: "error",
        })
        return
      }
      onError(error)
    },
  })
}

export function useRestoreUser(userId: string) {
  const queryClient = useQueryClient()
  const onError = useSuperuserError(
    "Não foi possível restaurar a conta",
    "Confira sua conexão e tente novamente."
  )
  return useMutation({
    mutationFn: (targetId: string) => restoreUser(targetId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: superuserKeys.all(userId),
      })
      toastManager.add({
        title: "Conta restaurada",
        description:
          "A pessoa já pode entrar de novo, como usuário comum, e foi avisada por e-mail.",
        type: "success",
      })
    },
    onError,
  })
}
