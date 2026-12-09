import { z } from "zod"

import { apiContract, type ApiResponse } from "@/lib/api-contract"

// Respostas: a área expõe somente estes campos de usuário.

const restrictedUserSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
})

const organizationBaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  email: z.email().nullable(),
  address: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export const adminOrganizationListSchema = apiContract<
  ApiResponse<"/superuser/organizations", "get">
>()(
  z.array(
    organizationBaseSchema.extend({
      memberCount: z.number().int().nonnegative(),
    })
  )
)
export type AdminOrganization = z.infer<
  typeof adminOrganizationListSchema
>[number]

const adminMemberSchema = z.object({
  id: z.string().min(1),
  role: z.string().min(1),
  createdAt: z.iso.datetime(),
  user: restrictedUserSchema,
})
export type AdminMember = z.infer<typeof adminMemberSchema>

export const adminOrganizationDetailSchema = apiContract<
  ApiResponse<"/superuser/organizations/{id}", "get">
>()(organizationBaseSchema.extend({ members: z.array(adminMemberSchema) }))
export type AdminOrganizationDetail = z.infer<
  typeof adminOrganizationDetailSchema
>

export const adminUserListSchema = apiContract<
  ApiResponse<"/superuser/users", "get">
>()(
  z.object({
    users: z.array(
      restrictedUserSchema.extend({
        isSuperuser: z.boolean(),
        createdAt: z.iso.datetime(),
        deletedAt: z.iso.datetime().nullable(),
        memberships: z.array(
          z.object({
            organizationId: z.string().min(1),
            organizationName: z.string().min(1),
            role: z.string().min(1),
          })
        ),
      })
    ),
    total: z.number().int().nonnegative(),
    page: z.number().int().nonnegative(),
    pageSize: z.number().int().positive(),
  })
)
export type AdminUserList = z.infer<typeof adminUserListSchema>
export type AdminUser = AdminUserList["users"][number]

/** Filtro de situação da aba Usuários (exclusão lógica). */
export const userStatusOptions = [
  { value: "all", label: "Todas as contas" },
  { value: "active", label: "Ativas" },
  { value: "deleted", label: "Excluídas" },
] as const
export type UserStatus = (typeof userStatusOptions)[number]["value"]

export const superuserListSchema = apiContract<
  ApiResponse<"/superuser/superusers", "get">
>()(
  z.array(
    restrictedUserSchema.extend({
      grantedAt: z.iso.datetime().nullable(),
      grantedBy: z.string().nullable(),
    })
  )
)
export type Superuser = z.infer<typeof superuserListSchema>[number]

// Formulários

export const adminRoles = ["owner", "admin", "member"] as const
export const adminRoleSchema = z.enum(adminRoles)
export type AdminRole = z.infer<typeof adminRoleSchema>
export const adminRoleLabels: Record<AdminRole, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  member: "Membro",
}

const accountEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z.email("Informe um e-mail válido.").max(254, "Use até 254 caracteres.")
  )

const optionalText = (max: number) =>
  z.string().trim().max(max, `Use até ${max} caracteres.`)
const optionalEmail = z
  .string()
  .trim()
  .pipe(z.union([z.literal(""), z.email("Informe um e-mail válido.").max(254)]))

export const organizationFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Informe o nome da empresa.")
    .max(200, "Use até 200 caracteres."),
  email: optionalEmail,
  address: optionalText(500),
})
export type OrganizationFormData = z.infer<typeof organizationFormSchema>

export const createOrganizationFormSchema = organizationFormSchema.extend({
  slug: z
    .string()
    .trim()
    .min(2, "Use ao menos 2 caracteres.")
    .max(60, "Use até 60 caracteres.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use letras minúsculas, números e hífens, sem espaços."
    ),
  ownerEmail: accountEmailSchema,
})
export type CreateOrganizationFormData = z.infer<
  typeof createOrganizationFormSchema
>

export const addMemberFormSchema = z.object({
  email: accountEmailSchema,
  role: adminRoleSchema,
})
export type AddMemberFormData = z.infer<typeof addMemberFormSchema>

export const grantSuperuserFormSchema = z.object({ email: accountEmailSchema })
export type GrantSuperuserFormData = z.infer<typeof grantSuperuserFormSchema>

/** Converte campos opcionais vazios do formulário em `null` para a API. */
export function toOrganizationPayload(data: OrganizationFormData) {
  return {
    name: data.name,
    email: data.email || null,
    address: data.address || null,
  }
}

/** Sugere um código a partir do nome: minúsculas, sem acentos, com hífens. */
export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "")
}

export function hasOwnerRole(role: string) {
  return role.split(",").some((value) => value.trim() === "owner")
}

export function formatAdminRoles(role: string) {
  return role
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => adminRoleLabels[value as AdminRole] ?? value)
    .join(", ")
}

const actorLabels: Record<string, string> = {
  cli: "Linha de comando",
  seed: "Seed do banco",
}

/** Autor de uma concessão: e-mail do superusuário, linha de comando ou seed. */
export function formatActor(actor: string) {
  return actorLabels[actor] ?? actor
}

/** Mensagens dos erros previsíveis da área, pelo código devolvido pela API. */
export const superuserErrorMessages: Record<string, string> = {
  USER_NOT_FOUND: "Nenhuma conta encontrada com este e-mail.",
  USER_NOT_VERIFIED:
    "Esta conta ainda não confirmou o e-mail. Peça para a pessoa confirmar antes.",
  ORGANIZATION_NOT_FOUND: "A empresa não foi encontrada.",
  ORGANIZATION_SLUG_TAKEN: "Já existe uma empresa com este código.",
  MEMBER_NOT_FOUND: "O membro não faz mais parte da empresa.",
  ALREADY_MEMBER: "Esta conta já faz parte da empresa.",
  MEMBERSHIP_LIMIT_REACHED: "A empresa atingiu o limite de membros.",
  LAST_OWNER: "A empresa precisa de ao menos um proprietário.",
  SUPERUSER_SELF_REVOKE:
    "Você não pode remover o seu próprio acesso de superusuário.",
  LAST_SUPERUSER: "O sistema precisa de ao menos um superusuário.",
  USER_DELETED: "Esta conta foi excluída. Restaure-a na aba Usuários antes.",
  USER_ALREADY_DELETED: "Esta conta já estava excluída.",
  USER_NOT_DELETED: "Esta conta já estava ativa.",
  SELF_DELETE: "Você não pode excluir a sua própria conta por aqui.",
}
