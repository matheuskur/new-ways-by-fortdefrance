"use client"

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import axios from "axios"
import { getErrorCode } from "@/lib/api"
import { mutationErrorToast } from "@/lib/mutation-error"
import { documentTakenSchema, type CustomerFormData } from "../schemas"
import {
  createCustomer,
  deleteCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} from "../services/customers-api"
import { customerKeys } from "./query-keys"

/** Empresa e usuário que separam o cache dos clientes. */
export type CustomerScope = { userId: string; organizationId: string }

export function useCustomers(
  { userId, organizationId }: CustomerScope,
  search: string,
  page: number
) {
  return useQuery({
    queryKey: customerKeys.list(userId, organizationId, search, page),
    queryFn: ({ signal }) => listCustomers(search, page, signal),
    placeholderData: keepPreviousData,
  })
}

export function useCustomer(
  { userId, organizationId }: CustomerScope,
  id: string | undefined
) {
  return useQuery({
    queryKey: customerKeys.detail(userId, organizationId, id ?? ""),
    queryFn: ({ signal }) => getCustomer(id ?? "", signal),
    enabled: Boolean(id),
  })
}

/** Erro de CPF ou CNPJ repetido, tratado pela tela com a opção de abrir o cliente existente. */
export function isDocumentTaken(error: unknown) {
  return getErrorCode(error) === "CUSTOMER_DOCUMENT_TAKEN"
}

/** Cliente que já usa o CPF ou CNPJ, informado no `409 CUSTOMER_DOCUMENT_TAKEN`. */
export function documentTakenCustomerId(error: unknown) {
  if (!axios.isAxiosError(error)) return null
  const body = documentTakenSchema.safeParse(error.response?.data)
  return body.success ? body.data.customerId : null
}

const saveFailure = mutationErrorToast({
  title: "Não foi possível salvar o cliente",
  fallback:
    "Confira os dados e sua conexão. Os dados preenchidos foram mantidos.",
  messages: {
    400: "Alguns dados foram recusados. Confira os campos e tente novamente.",
    404: "O cliente não existe mais nesta empresa.",
  },
})

/** Cadastra (sem `id`) ou edita o cliente e atualiza a busca. */
export function useSaveCustomer({ userId, organizationId }: CustomerScope) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: CustomerFormData }) =>
      id ? updateCustomer(id, data) : createCustomer(data),
    onSuccess: async (customer) => {
      client.setQueryData(
        customerKeys.detail(userId, organizationId, customer.id),
        customer
      )
      await client.invalidateQueries({
        queryKey: [...customerKeys.scope(userId, organizationId), "list"],
      })
    },
    onError: (error) => {
      if (!isDocumentTaken(error)) saveFailure(error)
    },
  })
}

export function useDeleteCustomer({ userId, organizationId }: CustomerScope) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: deleteCustomer,
    onSuccess: async (_result, id) => {
      // O detalhe não é recarregado: o cliente excluído responde 404.
      client.removeQueries({
        queryKey: customerKeys.detail(userId, organizationId, id),
      })
      await client.invalidateQueries({
        queryKey: [...customerKeys.scope(userId, organizationId), "list"],
      })
    },
    onError: mutationErrorToast({
      title: "Não foi possível excluir o cliente",
      fallback: "Confira sua conexão e tente novamente. O cliente foi mantido.",
      messages: {
        403: "Somente proprietários e administradores podem excluir clientes.",
        404: "O cliente já foi excluído ou não existe nesta empresa.",
      },
    }),
  })
}
