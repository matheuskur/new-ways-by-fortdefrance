"use client"

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toastManager } from "@/components/ui/toast"
import {
  addMember,
  changeMemberRole,
  createOrganization,
  getOrganization,
  listOrganizations,
  removeMember,
  updateOrganization,
} from "../services/superuser-api"
import type {
  AddMemberFormData,
  AdminOrganizationDetail,
  AdminRole,
  CreateOrganizationFormData,
  OrganizationFormData,
} from "../schemas"
import { superuserKeys } from "./query-keys"
import { useSuperuserError } from "./use-superuser-error"

export function useAdminOrganizations(userId: string, search: string) {
  return useQuery({
    queryKey: superuserKeys.organizations(userId, search),
    queryFn: ({ signal }) => listOrganizations(search, signal),
    placeholderData: keepPreviousData,
  })
}

export function useAdminOrganization(userId: string, organizationId: string) {
  return useQuery({
    queryKey: superuserKeys.organization(userId, organizationId),
    queryFn: ({ signal }) => getOrganization(organizationId, signal),
  })
}

/** Guarda o detalhe devolvido pela operação e invalida a listagem de empresas. */
function useStoreDetail(userId: string) {
  const queryClient = useQueryClient()
  return async (detail: AdminOrganizationDetail) => {
    queryClient.setQueryData(
      superuserKeys.organization(userId, detail.id),
      detail
    )
    await queryClient.invalidateQueries({
      queryKey: superuserKeys.organizationList(userId),
    })
  }
}

export function useCreateOrganization(userId: string) {
  const store = useStoreDetail(userId)
  const onError = useSuperuserError(
    "Não foi possível criar a empresa",
    "Confira sua conexão e tente novamente."
  )
  return useMutation({
    mutationFn: (data: CreateOrganizationFormData) => createOrganization(data),
    onSuccess: async (detail) => {
      await store(detail)
      toastManager.add({
        title: "Empresa criada",
        description: `${detail.name} já está disponível para o proprietário.`,
        type: "success",
      })
    },
    onError,
  })
}

export function useUpdateAdminOrganization(
  userId: string,
  organizationId: string
) {
  const store = useStoreDetail(userId)
  const onError = useSuperuserError(
    "Não foi possível salvar a empresa",
    "Confira sua conexão e tente novamente. Os dados foram mantidos."
  )
  return useMutation({
    mutationFn: (data: OrganizationFormData) =>
      updateOrganization(organizationId, data),
    onSuccess: async (detail) => {
      await store(detail)
      toastManager.add({ title: "Dados da empresa salvos", type: "success" })
    },
    onError,
  })
}

export function useAddAdminMember(userId: string, organizationId: string) {
  const store = useStoreDetail(userId)
  const queryClient = useQueryClient()
  const onError = useSuperuserError(
    "Não foi possível adicionar o membro",
    "Confira sua conexão e tente novamente."
  )
  return useMutation({
    mutationFn: (data: AddMemberFormData) => addMember(organizationId, data),
    onSuccess: async (detail) => {
      await store(detail)
      await queryClient.invalidateQueries({
        queryKey: [...superuserKeys.all(userId), "users"],
      })
      toastManager.add({
        title: "Membro adicionado",
        description: "A pessoa foi avisada por e-mail.",
        type: "success",
      })
    },
    onError,
  })
}

export function useChangeAdminMemberRole(
  userId: string,
  organizationId: string
) {
  const store = useStoreDetail(userId)
  const onError = useSuperuserError(
    "Não foi possível alterar o cargo",
    "Confira sua conexão e tente novamente. O cargo foi mantido."
  )
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: AdminRole }) =>
      changeMemberRole(organizationId, memberId, role),
    onSuccess: async (detail) => {
      await store(detail)
      toastManager.add({
        title: "Cargo alterado",
        description: "O membro foi avisado por e-mail.",
        type: "success",
      })
    },
    onError,
  })
}

export function useRemoveAdminMember(userId: string, organizationId: string) {
  const queryClient = useQueryClient()
  const onError = useSuperuserError(
    "Não foi possível remover o membro",
    "Confira sua conexão e tente novamente. O membro foi mantido."
  )
  return useMutation({
    mutationFn: (memberId: string) => removeMember(organizationId, memberId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: superuserKeys.all(userId),
      })
      toastManager.add({
        title: "Membro removido",
        description:
          "A pessoa não tem mais acesso à empresa e foi avisada por e-mail.",
        type: "success",
      })
    },
    onError,
  })
}
