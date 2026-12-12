/** Parâmetros da tela Buscar na URL, para links diretos e o botão Voltar. */
export const customerParams = {
  search: "busca",
  page: "pagina",
  customer: "cliente",
} as const

/** Endereço da tela Buscar com a busca, a página (a partir de 1) e o cliente aberto. */
export function customersUrl({
  search,
  page = 0,
  customer,
}: {
  search?: string
  page?: number
  customer?: string
}) {
  const params = new URLSearchParams()
  if (search) params.set(customerParams.search, search)
  if (page > 0) params.set(customerParams.page, String(page + 1))
  if (customer) params.set(customerParams.customer, customer)
  const query = params.toString()
  return query ? `/clientes?${query}` : "/clientes"
}

/** Busca, página (a partir de 0) e cliente aberto lidos da URL. */
export function readCustomersUrl(params: URLSearchParams) {
  const page = Number(params.get(customerParams.page))
  return {
    search: params.get(customerParams.search)?.trim().slice(0, 200) ?? "",
    page: Number.isInteger(page) && page > 1 ? Math.min(page, 100001) - 1 : 0,
    customer: params.get(customerParams.customer) ?? undefined,
  }
}
