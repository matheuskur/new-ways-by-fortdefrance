// A área é global (sem empresa ativa), mas o cache continua separado por usuário.
export const superuserKeys = {
  all: (userId: string) => ["superuser", userId] as const,
  organizations: (userId: string, search: string) =>
    [...superuserKeys.all(userId), "organizations", search] as const,
  organizationList: (userId: string) =>
    [...superuserKeys.all(userId), "organizations"] as const,
  organization: (userId: string, organizationId: string) =>
    [...superuserKeys.all(userId), "organization", organizationId] as const,
  users: (userId: string, search: string, status: string, page: number) =>
    [...superuserKeys.all(userId), "users", search, status, page] as const,
  superusers: (userId: string) =>
    [...superuserKeys.all(userId), "superusers"] as const,
}
