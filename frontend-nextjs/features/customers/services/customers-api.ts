import { api, expectNoContent } from "@/lib/api"
import {
  customerListSchema,
  customerSchema,
  toCustomerPayload,
  type CustomerFormData,
} from "../schemas"

const customerPath = (id: string) => `/customers/${encodeURIComponent(id)}`

export async function listCustomers(
  search: string,
  page: number,
  signal?: AbortSignal
) {
  const response = await api.get<unknown>("/customers", {
    params: { ...(search ? { search } : {}), page },
    signal,
  })
  return customerListSchema.parse(response.data)
}

/**
 * Id do cliente ativo da empresa com o CPF ou CNPJ exato (sem máscara), pela
 * busca; `null` se não houver. Usado antes de consultar o CNPJ na Receita.
 */
export async function findCustomerIdByDocument(
  document: string,
  signal?: AbortSignal
) {
  const { customers } = await listCustomers(document, 0, signal)
  return (
    customers.find((customer) => customer.document === document)?.id ?? null
  )
}

export async function getCustomer(id: string, signal?: AbortSignal) {
  const response = await api.get<unknown>(customerPath(id), { signal })
  return customerSchema.parse(response.data)
}

export async function createCustomer(data: CustomerFormData) {
  const response = await api.post<unknown>(
    "/customers",
    toCustomerPayload(data)
  )
  return customerSchema.parse(response.data)
}

export async function updateCustomer(id: string, data: CustomerFormData) {
  const response = await api.patch<unknown>(
    customerPath(id),
    toCustomerPayload(data)
  )
  return customerSchema.parse(response.data)
}

export async function deleteCustomer(id: string) {
  const response = await api.delete(customerPath(id))
  expectNoContent(response, "O servidor não confirmou a exclusão do cliente.")
}
