import { z } from 'zod';
import { organizationDetailsSchema } from '../../organization/dto/organization-details.dto.js';

export const memberRoles = ['owner', 'admin', 'member'] as const;
export const memberRoleSchema = z.enum(memberRoles);
export type MemberRole = z.infer<typeof memberRoleSchema>;

const emailInput = z.string().trim().toLowerCase().pipe(z.email().max(254));
const searchSchema = z.string().trim().max(200).optional();

// Entrada

export const organizationIdParamsSchema = z.object({ id: z.string().min(1).max(200) });
export type OrganizationIdParams = z.infer<typeof organizationIdParamsSchema>;

export const memberParamsSchema = organizationIdParamsSchema.extend({
  memberId: z.string().min(1).max(200),
});
export type MemberParams = z.infer<typeof memberParamsSchema>;

export const userIdParamsSchema = z.object({ id: z.string().min(1).max(200) });
export type UserIdParams = z.infer<typeof userIdParamsSchema>;

export const organizationListQuerySchema = z.object({ search: searchSchema });
export type OrganizationListQuery = z.infer<typeof organizationListQuerySchema>;

export const USERS_PAGE_SIZE = 20;
/** Situação da conta na listagem: ativas, excluídas ou todas. */
export const userStatuses = ['all', 'active', 'deleted'] as const;
export type UserStatus = (typeof userStatuses)[number];

export const userListQuerySchema = z.object({
  search: searchSchema,
  status: z.enum(userStatuses).default('all'),
  page: z.coerce.number().int().min(0).max(100000).default(0),
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const createOrganizationSchema = z.strictObject({
  ...organizationDetailsSchema.shape,
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  ownerEmail: emailInput,
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const updateOrganizationSchema = z
  .strictObject(organizationDetailsSchema.shape)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Informe ao menos um campo.');
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const addMemberSchema = z.strictObject({ email: emailInput, role: memberRoleSchema });
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const updateMemberRoleSchema = z.strictObject({ role: memberRoleSchema });
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;

export const grantSuperuserSchema = z.strictObject({ email: emailInput });
export type GrantSuperuserInput = z.infer<typeof grantSuperuserSchema>;

// Respostas: somente os campos de usuário permitidos nesta área.

const isoDate = z.iso.datetime();

export const restrictedUserSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
});

export const organizationSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  email: z.email().nullable(),
  address: z.string().nullable(),
  memberCount: z.number().int().nonnegative(),
  createdAt: isoDate,
});
export const organizationListResponseSchema = z.array(organizationSummarySchema);

export const organizationMemberSchema = z.object({
  id: z.string().min(1),
  role: z.string().min(1),
  createdAt: isoDate,
  user: restrictedUserSchema,
});
export type OrganizationMemberDto = z.infer<typeof organizationMemberSchema>;

export const organizationDetailSchema = organizationSummarySchema
  .omit({ memberCount: true })
  .extend({
    members: z.array(organizationMemberSchema),
  });
export type OrganizationDetailDto = z.infer<typeof organizationDetailSchema>;

export const userMembershipSchema = z.object({
  organizationId: z.string().min(1),
  organizationName: z.string().min(1),
  role: z.string().min(1),
});

export const userSummarySchema = restrictedUserSchema.extend({
  isSuperuser: z.boolean(),
  createdAt: isoDate,
  /** Data da exclusão lógica; nulo para contas ativas. */
  deletedAt: isoDate.nullable(),
  memberships: z.array(userMembershipSchema),
});
export const userListResponseSchema = z.object({
  users: z.array(userSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().nonnegative(),
  pageSize: z.number().int().positive(),
});

export const superuserSchema = restrictedUserSchema.extend({
  /** Última concessão registrada na auditoria; nulo quando o papel foi dado fora do sistema. */
  grantedAt: isoDate.nullable(),
  grantedBy: z.string().nullable(),
});
export type SuperuserDto = z.infer<typeof superuserSchema>;
export const superuserListResponseSchema = z.array(superuserSchema);
