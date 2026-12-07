"use client"

import { useCallback, useMemo, useState } from "react"
import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import { ChevronRight, Building2, Plus } from "lucide-react"
import { DataTable } from "@/components/data-table"
import { formatTimestamp } from "@/components/entity-timestamps"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/ui/icon-button"
import { SectionCard } from "@/components/ui/section-card"
import { QueryState } from "@/features/superuser/components/query-state"
import { SearchField } from "@/features/superuser/components/search-field"
import { useAdminOrganizations } from "@/features/superuser/hooks/use-organizations"
import type { AdminOrganization } from "@/features/superuser/schemas"
import { LazyCreateOrganizationDialog } from "./lazy-create-organization-dialog"

const getId = (row: AdminOrganization) => row.id
const detailHref = (id: string) =>
  `/superusuario/empresas/${encodeURIComponent(id)}`

export function OrganizationsPanel({ userId }: { userId: string }) {
  const [search, setSearch] = useState("")
  const [creating, setCreating] = useState(false)
  const query = useAdminOrganizations(userId, search)
  const organizations = query.data ?? []
  const onSearch = useCallback((value: string) => setSearch(value), [])

  const columns = useMemo<ColumnDef<AdminOrganization>[]>(
    () => [
      {
        id: "name",
        header: "Empresa",
        cell: ({ row: { original } }) => (
          <div className="grid gap-0.5">
            <Link
              href={detailHref(original.id)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {original.name}
            </Link>
            <span className="text-xs text-muted-foreground">
              Código <span className="font-mono">{original.slug}</span>
            </span>
          </div>
        ),
      },
      {
        id: "email",
        header: "E-mail",
        cell: ({ row: { original } }) => (
          <span className="text-muted-foreground">{original.email ?? "—"}</span>
        ),
      },
      {
        id: "members",
        header: "Membros",
        cell: ({ row: { original } }) => (
          <span className="tabular-nums">{original.memberCount}</span>
        ),
      },
      {
        id: "createdAt",
        header: "Criada em",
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
        id: "open",
        header: () => <span className="sr-only">Ações</span>,
        cell: ({ row: { original } }) => (
          <IconButton
            label={`Abrir ${original.name}`}
            tooltip="Abrir"
            variant="ghost"
            size="icon-sm"
            render={<Link href={detailHref(original.id)} />}
            nativeButton={false}
          >
            <ChevronRight aria-hidden="true" />
          </IconButton>
        ),
      },
    ],
    []
  )

  return (
    <SectionCard
      icon={Building2}
      title="Empresas cadastradas"
      description="Abra uma empresa para editar os dados e gerenciar a equipe."
      className="flex-1"
      action={
        <Button onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
          Nova empresa
        </Button>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchField
          id="organization-search"
          label="Buscar empresas"
          placeholder="Buscar por nome ou código"
          onSearch={onSearch}
        />
        {query.data && (
          <Badge>
            {organizations.length}{" "}
            {organizations.length === 1 ? "empresa" : "empresas"}
          </Badge>
        )}
      </div>
      {query.data ? (
        <DataTable
          columns={columns}
          data={organizations}
          getRowId={getId}
          caption="Empresas do sistema"
          columnClassNames={{ members: "w-px text-right", open: "w-px" }}
        />
      ) : (
        <QueryState
          pending={query.isPending}
          error={query.isError}
          pendingLabel="Carregando empresas…"
          errorLabel="Não foi possível carregar as empresas."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      <LazyCreateOrganizationDialog
        userId={userId}
        open={creating}
        onOpenChange={setCreating}
      />
    </SectionCard>
  )
}
