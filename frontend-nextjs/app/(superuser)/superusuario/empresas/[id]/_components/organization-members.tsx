"use client"

import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { UserCog, UserMinus, UserPlus, UsersRound } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DataTable } from "@/components/data-table"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/ui/icon-button"
import { SectionCard } from "@/components/ui/section-card"
import { AccountCell } from "@/features/superuser/components/account-cell"
import { AdminRoleSelect } from "@/features/superuser/components/admin-role-select"
import {
  useChangeAdminMemberRole,
  useRemoveAdminMember,
} from "@/features/superuser/hooks/use-organizations"
import {
  adminRoleLabels,
  adminRoles,
  formatAdminRoles,
  hasOwnerRole,
  type AdminMember,
  type AdminOrganizationDetail,
  type AdminRole,
} from "@/features/superuser/schemas"
import { LazyAddMemberDialog } from "./lazy-add-member-dialog"

const getId = (member: AdminMember) => member.id
const lastOwnerReason =
  "Esta pessoa é a única proprietária. Defina outro proprietário antes."

export function OrganizationMembers({
  userId,
  organization,
}: {
  userId: string
  organization: AdminOrganizationDetail
}) {
  const changeRole = useChangeAdminMemberRole(userId, organization.id)
  const remove = useRemoveAdminMember(userId, organization.id)
  const [adding, setAdding] = useState(false)
  const [roleChange, setRoleChange] = useState<{
    member: AdminMember
    role: AdminRole
  } | null>(null)
  const [removal, setRemoval] = useState<AdminMember | null>(null)
  const busy = changeRole.isPending || remove.isPending
  const owners = organization.members.filter((member) =>
    hasOwnerRole(member.role)
  ).length
  const isSoleOwner = (member: AdminMember) =>
    hasOwnerRole(member.role) && owners === 1

  const columns = useMemo<ColumnDef<AdminMember>[]>(
    () => [
      {
        id: "account",
        header: "Membro",
        cell: ({ row: { original } }) => (
          <AccountCell
            name={original.user.name}
            email={original.user.email}
            emailVerified={original.user.emailVerified}
            isCurrentUser={original.user.id === userId}
          />
        ),
      },
      {
        id: "role",
        header: "Cargo",
        cell: ({ row: { original } }) => {
          const role = adminRoles.find((item) => item === original.role)
          return role ? (
            <AdminRoleSelect
              value={role}
              disabled={busy}
              label={`Cargo de ${original.user.name}`}
              onChange={(next) => {
                if (next !== role)
                  setRoleChange({ member: original, role: next })
              }}
            />
          ) : (
            // Vínculos com mais de um cargo ("admin,owner") são exibidos como estão.
            <span className="text-muted-foreground">
              {formatAdminRoles(original.role)}
            </span>
          )
        },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Ações</span>,
        cell: ({ row: { original } }) => (
          <IconButton
            label={`Remover ${original.user.name}`}
            tooltip="Remover"
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={busy}
            onClick={() => setRemoval(original)}
          >
            <UserMinus aria-hidden="true" />
          </IconButton>
        ),
      },
    ],
    [busy, userId]
  )

  const roleChangeBlocked =
    roleChange && isSoleOwner(roleChange.member) && roleChange.role !== "owner"
      ? lastOwnerReason
      : undefined

  return (
    <SectionCard
      icon={UsersRound}
      title="Equipe"
      description="Vínculos e cargos. Cada alteração avisa a pessoa por e-mail."
      action={
        <Button variant="outline" onClick={() => setAdding(true)}>
          <UserPlus aria-hidden="true" />
          Adicionar membro
        </Button>
      }
    >
      <DataTable
        columns={columns}
        data={organization.members}
        getRowId={getId}
        caption={`Membros de ${organization.name}`}
        columnClassNames={{ role: "w-px", actions: "w-px" }}
      />
      <LazyAddMemberDialog
        userId={userId}
        organization={organization}
        open={adding}
        onOpenChange={setAdding}
      />
      <ConfirmDialog
        open={roleChange !== null}
        icon={UserCog}
        tone="warning"
        title="Alterar o cargo?"
        description={`${roleChange?.member.user.name ?? "O membro"} passará de ${formatAdminRoles(roleChange?.member.role ?? "")} para ${roleChange ? adminRoleLabels[roleChange.role] : ""} em ${organization.name}.`}
        confirmLabel="Alterar cargo"
        pendingLabel="Alterando…"
        pending={changeRole.isPending}
        blockedReason={roleChangeBlocked}
        onCancel={() => setRoleChange(null)}
        onConfirm={() => {
          if (!roleChange) return
          changeRole.mutate(
            { memberId: roleChange.member.id, role: roleChange.role },
            { onSettled: () => setRoleChange(null) }
          )
        }}
      />
      <ConfirmDialog
        open={removal !== null}
        icon={UserMinus}
        title="Remover da empresa?"
        description={`${removal?.user.name ?? "O membro"} perderá o acesso a ${organization.name} imediatamente. A conta e os vínculos com outras empresas não mudam.`}
        confirmLabel="Remover membro"
        pendingLabel="Removendo…"
        pending={remove.isPending}
        blockedReason={
          removal && isSoleOwner(removal) ? lastOwnerReason : undefined
        }
        onCancel={() => setRemoval(null)}
        onConfirm={() => {
          if (!removal) return
          remove.mutate(removal.id, { onSettled: () => setRemoval(null) })
        }}
      />
    </SectionCard>
  )
}
