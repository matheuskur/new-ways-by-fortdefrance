"use client"

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toastManager } from "@/components/ui/toast"
import {
  grantSuperuser,
  listSuperusers,
  listUsers,
  revokeSuperuser,
} from "../services/superuser-api"
import { superuserKeys } from "./query-keys"
import { useSuperuserError } from "./use-superuser-error"

export function useAdminUsers(userId: string, search: string, page: number) {
  return useQuery({
    queryKey: superuserKeys.users(userId, search, page),
    queryFn: ({ signal }) => listUsers(search, page, signal),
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
