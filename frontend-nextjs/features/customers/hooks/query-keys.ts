// Clientes são da empresa ativa: o cache fica separado por usuário e empresa.
export const customerKeys = {
  scope: (userId: string, organizationId: string) =>
    ["customers", userId, organizationId] as const,
  list: (
    userId: string,
    organizationId: string,
    search: string,
    page: number
  ) =>
    [
      ...customerKeys.scope(userId, organizationId),
      "list",
      search,
      page,
    ] as const,
  detail: (userId: string, organizationId: string, id: string) =>
    [...customerKeys.scope(userId, organizationId), "detail", id] as const,
}
