import { api, expectNoContent } from "@/lib/api"
import {
  adminOrganizationDetailSchema,
  adminOrganizationListSchema,
  adminUserListSchema,
  superuserListSchema,
  toOrganizationPayload,
  type UserStatus,
  type AddMemberFormData,
  type AdminRole,
  type CreateOrganizationFormData,
  type OrganizationFormData,
} from "../schemas"

const organizationPath = (id: string) =>
  `/superuser/organizations/${encodeURIComponent(id)}`

export async function listOrganizations(search: string, signal?: AbortSignal) {
  const response = await api.get<unknown>("/superuser/organizations", {
    params: search ? { search } : undefined,
    signal,
  })
  return adminOrganizationListSchema.parse(response.data)
}

export async function getOrganization(id: string, signal?: AbortSignal) {
  const response = await api.get<unknown>(organizationPath(id), { signal })
  return adminOrganizationDetailSchema.parse(response.data)
}

export async function createOrganization(data: CreateOrganizationFormData) {
  const response = await api.post<unknown>("/superuser/organizations", {
    ...toOrganizationPayload(data),
    slug: data.slug,
    ownerEmail: data.ownerEmail,
  })
  return adminOrganizationDetailSchema.parse(response.data)
}

export async function updateOrganization(
  id: string,
  data: OrganizationFormData
) {
  const response = await api.patch<unknown>(
    organizationPath(id),
    toOrganizationPayload(data)
  )
  return adminOrganizationDetailSchema.parse(response.data)
}

export async function addMember(id: string, data: AddMemberFormData) {
  const response = await api.post<unknown>(
    `${organizationPath(id)}/members`,
    data
  )
  return adminOrganizationDetailSchema.parse(response.data)
}

export async function changeMemberRole(
  id: string,
  memberId: string,
  role: AdminRole
) {
  const response = await api.patch<unknown>(
    `${organizationPath(id)}/members/${encodeURIComponent(memberId)}`,
    { role }
  )
  return adminOrganizationDetailSchema.parse(response.data)
}

export async function removeMember(id: string, memberId: string) {
  const response = await api.delete(
    `${organizationPath(id)}/members/${encodeURIComponent(memberId)}`
  )
  expectNoContent(response, "A remoção do membro não foi confirmada.")
}

export const USERS_PAGE_SIZE = 20

const userPath = (id: string) => `/superuser/users/${encodeURIComponent(id)}`

export async function listUsers(
  search: string,
  status: UserStatus,
  page: number,
  signal?: AbortSignal
) {
  const response = await api.get<unknown>("/superuser/users", {
    params: { ...(search ? { search } : {}), status, page },
    signal,
  })
  return adminUserListSchema.parse(response.data)
}

export async function deleteUser(userId: string) {
  const response = await api.delete(userPath(userId))
  expectNoContent(response, "A exclusão da conta não foi confirmada.")
}

export async function restoreUser(userId: string) {
  const response = await api.post(`${userPath(userId)}/restore`)
  expectNoContent(response, "A restauração da conta não foi confirmada.")
}

export async function listSuperusers(signal?: AbortSignal) {
  const response = await api.get<unknown>("/superuser/superusers", { signal })
  return superuserListSchema.parse(response.data)
}

export async function grantSuperuser(email: string) {
  const response = await api.put("/superuser/superusers", { email })
  expectNoContent(response, "A concessão não foi confirmada.")
}

export async function revokeSuperuser(userId: string) {
  const response = await api.delete(
    `/superuser/superusers/${encodeURIComponent(userId)}`
  )
  expectNoContent(response, "A revogação não foi confirmada.")
}
