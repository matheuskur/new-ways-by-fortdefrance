"use client"

import { useCallback, useMemo, useState } from "react"
import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  UsersRound,
} from "lucide-react"
import { DataTable } from "@/components/data-table"
import { formatTimestamp } from "@/components/entity-timestamps"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SectionCard } from "@/components/ui/section-card"
import { AccountCell } from "@/features/superuser/components/account-cell"
import { QueryState } from "@/features/superuser/components/query-state"
import { SearchField } from "@/features/superuser/components/search-field"
import { useAdminUsers } from "@/features/superuser/hooks/use-users"
import { formatAdminRoles, type AdminUser } from "@/features/superuser/schemas"

const getId = (user: AdminUser) => user.id

export function UsersPanel({ userId }: { userId: string }) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const query = useAdminUsers(userId, search, page)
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
          original.isSuperuser ? (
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
    ],
    [userId]
  )

  return (
    <SectionCard
      icon={UsersRound}
      title="Contas cadastradas"
      description="Para vincular uma conta a uma empresa, abra a empresa na aba Empresas."
      className="flex-1"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchField
          id="user-search"
          label="Buscar usuários"
          placeholder="Buscar por nome ou e-mail"
          onSearch={onSearch}
        />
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
            columnClassNames={{ access: "w-px", createdAt: "w-px" }}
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
    </SectionCard>
  )
}
