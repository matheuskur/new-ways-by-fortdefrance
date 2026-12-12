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
