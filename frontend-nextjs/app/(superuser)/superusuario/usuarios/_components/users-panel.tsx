"use client"

import { useCallback, useMemo, useState } from "react"
import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  UserX,
  UsersRound,
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DataTable } from "@/components/data-table"
import { formatTimestamp } from "@/components/entity-timestamps"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/ui/icon-button"
import { SectionCard } from "@/components/ui/section-card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { AccountCell } from "@/features/superuser/components/account-cell"
import { QueryState } from "@/features/superuser/components/query-state"
import { SearchField } from "@/features/superuser/components/search-field"
import {
  useAdminUsers,
  useDeleteUser,
  useRestoreUser,
} from "@/features/superuser/hooks/use-users"
import {
  formatAdminRoles,
  userStatusOptions,
  type AdminUser,
  type UserStatus,
} from "@/features/superuser/schemas"

const getId = (user: AdminUser) => user.id

export function UsersPanel({ userId }: { userId: string }) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<UserStatus>("all")
  const [page, setPage] = useState(0)
  const query = useAdminUsers(userId, search, status, page)
  const remove = useDeleteUser(userId)
  const restore = useRestoreUser(userId)
  const [removal, setRemoval] = useState<AdminUser | null>(null)
  const [restoring, setRestoring] = useState<AdminUser | null>(null)
  const busy = remove.isPending || restore.isPending
  const data = query.data
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1
  const onSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(0)
  }, [])

  const columns = useMemo<ColumnDef<AdminUser>[]>(
    () => [
      {
        id: "account",
        header: "Usuário",
        cell: ({ row: { original } }) => (
          <AccountCell
            name={original.name}
            email={original.email}
            emailVerified={original.emailVerified}
            isCurrentUser={original.id === userId}
          />
        ),
      },
      {
        id: "memberships",
        header: "Empresas",
        cell: ({ row: { original } }) =>
          original.memberships.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {original.memberships.map((membership) => (
                <li key={membership.organizationId}>
                  <Link
                    href={`/superusuario/empresas/${encodeURIComponent(membership.organizationId)}`}
                    className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-0.5 text-xs hover:bg-muted"
                  >
                    <span className="font-medium text-foreground">
                      {membership.organizationName}
                    </span>
                    <span className="text-muted-foreground">
                      · {formatAdminRoles(membership.role)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-sm text-muted-foreground">Nenhuma</span>
          ),
      },
      {
        id: "access",
        header: "Acesso",
        cell: ({ row: { original } }) =>
          original.deletedAt ? (
            <Badge className="whitespace-nowrap">
              <UserX aria-hidden="true" />
              Excluída em {formatTimestamp(original.deletedAt)}
            </Badge>
          ) : original.isSuperuser ? (
            <Badge variant="brand">
              <ShieldCheck aria-hidden="true" />
              Superusuário
            </Badge>
          ) : (
            <span className="text-sm text-muted-foreground">Padrão</span>
          ),
      },
      {
        id: "createdAt",
        header: "Cadastro",
        cell: ({ row: { original } }) => (
          <time
            dateTime={original.createdAt}
            className="whitespace-nowrap text-muted-foreground"
          >
            {formatTimestamp(original.createdAt)}
          </time>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Ações</span>,
        cell: ({ row: { original } }) =>
          original.deletedAt ? (
            <IconButton
              label={`Restaurar conta de ${original.name}`}
              tooltip="Restaurar"
              variant="ghost"
              disabled={busy}
              onClick={() => setRestoring(original)}
            >
              <UserCheck aria-hidden="true" />
            </IconButton>
          ) : (
            <IconButton
              label={`Excluir conta de ${original.name}`}
              tooltip="Excluir"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={busy}
              onClick={() => setRemoval(original)}
            >
              <UserX aria-hidden="true" />
            </IconButton>
          ),
      },
    ],
    [busy, userId]
  )

  return (
    <SectionCard
      icon={UsersRound}
      title="Contas cadastradas"
      description="Para vincular uma conta a uma empresa, abra a empresa na aba Empresas."
      className="flex-1"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchField
            id="user-search"
            label="Buscar usuários"
            placeholder="Buscar por nome ou e-mail"
            onSearch={onSearch}
          />
          <Select
            items={userStatusOptions}
            value={status}
            onValueChange={(value) => {
              const match = userStatusOptions.find(
                (option) => option.value === value
              )
              if (!match) return
              setStatus(match.value)
              setPage(0)
            }}
          >
            <SelectTrigger
              aria-label="Situação da conta"
              className="w-44 shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {userStatusOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {data && (
          <Badge>
            {data.total} {data.total === 1 ? "conta" : "contas"}
          </Badge>
        )}
      </div>
      {data ? (
        <>
          <DataTable
            columns={columns}
            data={data.users}
            getRowId={getId}
            caption="Usuários do sistema"
            columnClassNames={{
              access: "w-px",
              createdAt: "w-px",
              actions: "w-px",
            }}
          />
          {data.total > data.pageSize && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Página {page + 1} de {pageCount}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={page === 0 || query.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  <ChevronLeft aria-hidden="true" /> Anterior
                </Button>
                <Button
                  variant="outline"
                  disabled={page + 1 >= pageCount || query.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Próxima <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <QueryState
          pending={query.isPending}
          error={query.isError}
          pendingLabel="Carregando usuários…"
          errorLabel="Não foi possível carregar os usuários."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      <ConfirmDialog
        open={removal !== null}
        icon={UserX}
        title="Excluir conta?"
        description={
          removal?.isSuperuser
            ? `${removal.name} perde o acesso de superusuário e todas as sessões são encerradas. Os dados e os vínculos com empresas ficam guardados para uma restauração, que devolve a conta como usuário comum. Todos os superusuários serão avisados por e-mail.`
            : `${removal?.name ?? "A pessoa"} não poderá mais entrar, e as sessões abertas serão encerradas. Os dados e os vínculos com empresas ficam guardados, e a conta pode ser restaurada depois.`
        }
        confirmLabel="Excluir conta"
        pendingLabel="Excluindo…"
        pending={remove.isPending}
        blockedReason={
          removal?.id === userId
            ? "Você não pode excluir a sua própria conta por aqui."
            : undefined
        }
        onCancel={() => setRemoval(null)}
        onConfirm={() => {
          if (!removal) return
          remove.mutate(removal.id, { onSettled: () => setRemoval(null) })
        }}
      />
      <ConfirmDialog
        open={restoring !== null}
        icon={UserCheck}
        tone="info"
        title="Restaurar conta?"
        description={`${restoring?.name ?? "A pessoa"} poderá entrar de novo e volta às mesmas empresas. Um acesso de superusuário anterior não é devolvido.`}
        confirmLabel="Restaurar conta"
        pendingLabel="Restaurando…"
        pending={restore.isPending}
        onCancel={() => setRestoring(null)}
        onConfirm={() => {
          if (!restoring) return
          restore.mutate(restoring.id, {
            onSettled: () => setRestoring(null),
          })
        }}
      />
    </SectionCard>
  )
}
