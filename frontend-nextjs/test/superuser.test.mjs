import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { test } from "node:test"

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/"))
      return nextResolve(
        new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href,
        context
      )
    return nextResolve(specifier, context)
  },
})

const {
  addMemberFormSchema,
  adminOrganizationDetailSchema,
  adminUserListSchema,
  createOrganizationFormSchema,
  formatActor,
  formatAdminRoles,
  hasOwnerRole,
  slugify,
  superuserErrorMessages,
  superuserListSchema,
  toOrganizationPayload,
  userStatusOptions,
} = await import("../features/superuser/schemas.ts")

test("sugere o código da empresa a partir do nome", () => {
  assert.equal(
    slugify("Fort de França — Filial Sul"),
    "fort-de-franca-filial-sul"
  )
  assert.equal(slugify("  --Ótica  & Cia!! "), "otica-cia")
  assert.equal(slugify("a".repeat(70)).length, 60)
})

test("valida a criação de empresa com código e e-mail do proprietário", () => {
  const valid = createOrganizationFormSchema.parse({
    name: " Filial ",
    slug: "filial-sul",
    email: "",
    address: "",
    ownerEmail: " DONO@Example.com ",
  })
  assert.equal(valid.name, "Filial")
  assert.equal(valid.ownerEmail, "dono@example.com")
  for (const slug of ["Filial", "filial sul", "-filial", "a"]) {
    assert.equal(
      createOrganizationFormSchema.safeParse({ ...valid, slug }).success,
      false,
      slug
    )
  }
})

test("envia campos opcionais vazios como null", () => {
  assert.deepEqual(
    toOrganizationPayload({ name: "Matriz", email: "", address: "" }),
    { name: "Matriz", email: null, address: null }
  )
})

test("aceita os três cargos ao adicionar membro", () => {
  for (const role of ["owner", "admin", "member"])
    assert.equal(
      addMemberFormSchema.safeParse({ email: "a@example.com", role }).success,
      true
    )
  assert.equal(
    addMemberFormSchema.safeParse({ email: "a@example.com", role: "root" })
      .success,
    false
  )
})

test("reconhece proprietários e traduz cargos e autores", () => {
  assert.equal(hasOwnerRole("admin, owner"), true)
  assert.equal(hasOwnerRole("admin"), false)
  assert.equal(formatAdminRoles("admin,owner"), "Administrador, Proprietário")
  assert.equal(formatActor("cli"), "Linha de comando")
  assert.equal(formatActor("seed"), "Seed do banco")
  assert.equal(formatActor("root@example.com"), "root@example.com")
})

test("respostas da área não aceitam dados de usuário fora do permitido", () => {
  const detail = adminOrganizationDetailSchema.parse({
    id: "org-1",
    name: "Matriz",
    slug: "matriz",
    email: null,
    address: null,
    createdAt: "2026-12-01T12:00:00.000Z",
    members: [
      {
        id: "m-1",
        role: "owner",
        createdAt: "2026-12-01T12:00:00.000Z",
        user: {
          id: "ana",
          name: "Ana",
          email: "ana@example.com",
          emailVerified: true,
          ipAddress: "10.0.0.1",
        },
      },
    ],
  })
  // Campos extras são descartados pelo schema.
  assert.equal("ipAddress" in detail.members[0].user, false)
  const [superuser] = superuserListSchema.parse([
    {
      id: "root",
      name: "Root",
      email: "root@example.com",
      emailVerified: true,
      grantedAt: null,
      grantedBy: null,
    },
  ])
  assert.equal(superuser.grantedAt, null)
})

test("lista contas com a data de exclusão e traduz as recusas da exclusão", () => {
  const user = {
    id: "ana",
    name: "Ana",
    email: "ana@example.com",
    emailVerified: true,
    isSuperuser: false,
    createdAt: "2026-12-01T12:00:00.000Z",
    memberships: [],
  }
  const list = adminUserListSchema.parse({
    users: [
      { ...user, deletedAt: "2026-12-08T12:00:00.000Z" },
      { ...user, id: "bia", deletedAt: null },
    ],
    total: 2,
    page: 0,
    pageSize: 20,
  })
  assert.equal(list.users[0].deletedAt, "2026-12-08T12:00:00.000Z")
  assert.equal(list.users[1].deletedAt, null)
  // Sem o campo, a resposta é recusada: o contrato exige a situação da conta.
  assert.throws(() =>
    adminUserListSchema.parse({
      users: [user],
      total: 1,
      page: 0,
      pageSize: 20,
    })
  )
  assert.deepEqual(
    userStatusOptions.map((option) => option.value),
    ["all", "active", "deleted"]
  )
  for (const code of [
    "USER_DELETED",
    "USER_ALREADY_DELETED",
    "USER_NOT_DELETED",
    "SELF_DELETE",
  ])
    assert.ok(superuserErrorMessages[code])
})
