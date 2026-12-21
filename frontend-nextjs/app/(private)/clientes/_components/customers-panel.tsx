"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Search,
  Trash2,
  UserRoundPlus,
  Users,
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DataTable } from "@/components/data-table"
import { QueryState } from "@/components/query-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/ui/icon-button"
import { Input } from "@/components/ui/input"
import { SectionCard } from "@/components/ui/section-card"
import { toastManager } from "@/components/ui/toast"
import { LazyCustomerDialog } from "@/features/customers/components/lazy-customer-dialog"
import {
  useCustomers,
  useDeleteCustomer,
  type CustomerScope,
} from "@/features/customers/hooks/use-customers"
import type { CustomerSummary } from "@/features/customers/schemas"
import { formatAnyPhone, formatDocument } from "@/lib/masks"
import { customersUrl, readCustomersUrl } from "./customers-url"

const getId = (customer: CustomerSummary) => customer.id

/** Modal aberto: `customerId` ausente cadastra um cliente novo. */
type Editing = { customerId?: string }

/**
 * Tela Buscar. A busca e a página ficam na URL (`?busca=&pagina=`), atualizada
 * pela History API, sem nova renderização no servidor; `?cliente=` abre o modal.
 */
export function CustomersPanel({
  scope,
  canDelete,
}: {
  scope: CustomerScope
  canDelete: boolean
}) {
  const params = useSearchParams()
  const { search, page, customer: linkedCustomer } = readCustomersUrl(params)
  const query = useCustomers(scope, search, page)
  const removal = useDeleteCustomer(scope)
  const [editing, setEditing] = useState<Editing | null>(
    linkedCustomer ? { customerId: linkedCustomer } : null
  )
  const [dialogOpen, setDialogOpen] = useState(Boolean(linkedCustomer))
  const [removing, setRemoving] = useState<CustomerSummary | null>(null)
  const data = query.data
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1

  function navigate(next: { search: string; page: number }) {
    window.history.pushState(null, "", customersUrl(next))
  }

  function openDialog(customerId?: string) {
    setEditing({ customerId })
    setDialogOpen(true)
  }

  function closeDialog() {
    setDialogOpen(false)
    // O link direto (`?cliente=`) não reabre o modal ao recarregar a página.
    if (linkedCustomer)
      window.history.replaceState(null, "", customersUrl({ search, page }))
  }

  const columns = useMemo<ColumnDef<CustomerSummary>[]>(
    () => [
      {
        id: "name",
        header: "Nome",
        cell: ({ row: { original } }) => (
          <div className="grid">
            <span className="flex items-center gap-2 font-medium">
              {original.name}
              {original.type === "company" && (
                <Badge title="Pessoa jurídica">
                  PJ<span className="sr-only"> (pessoa jurídica)</span>
                </Badge>
              )}
            </span>
            {original.tradeName && (
              <span className="text-xs text-muted-foreground">
                {original.tradeName}
              </span>
            )}
          </div>
        ),
      },
      {
        id: "document",
        header: "CPF/CNPJ",
        cell: ({ row: { original } }) => (
          <span className="whitespace-nowrap">
            {formatDocument(original.type, original.document)}
          </span>
        ),
      },
      {
        id: "phone",
        header: "Telefone",
        cell: ({ row: { original } }) => (
          <span className="whitespace-nowrap">
            {formatAnyPhone(original.phone)}
          </span>
        ),
      },
      {
        id: "email",
        header: "E-mail",
        cell: ({ row: { original } }) =>
          original.email ?? <span className="text-muted-foreground">—</span>,
      },
      {
        id: "city",
        header: "Cidade/UF",
        cell: ({ row: { original } }) => {
          const { city, state, country } = original
          if (!city) return <span className="text-muted-foreground">—</span>
          // No exterior, o país no lugar da UF.
          return country ? `${city}, ${country}` : `${city}/${state}`
        },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Ações</span>,
        cell: ({ row: { original } }) => (
          <div className="flex justify-end gap-1">
            <IconButton
              label={`Editar ${original.name}`}
              tooltip="Editar"
              variant="ghost"
              onClick={() => openDialog(original.id)}
            >
              <Pencil aria-hidden="true" />
            </IconButton>
            {canDelete && (
              <IconButton
                label={`Excluir ${original.name}`}
                tooltip="Excluir"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={removal.isPending}
                onClick={() => setRemoving(original)}
              >
                <Trash2 aria-hidden="true" />
              </IconButton>
            )}
          </div>
        ),
      },
    ],
    [canDelete, removal.isPending]
  )

  return (
    <SectionCard
      icon={Users}
      title="Clientes cadastrados"
      description="Busque por parte do nome, do nome fantasia, do CPF/CNPJ, do telefone ou do e-mail. Acentos são ignorados."
      className="flex-1"
      action={
        <Button onClick={() => openDialog()}>
          <UserRoundPlus aria-hidden="true" /> Novo cliente
        </Button>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchForm
          // Recomeça o campo quando a busca muda pela URL (Voltar, link direto).
          key={search}
          initial={search}
          pending={query.isFetching}
          onSearch={(value) => navigate({ search: value, page: 0 })}
        />
        {data && (
          <Badge>
            {data.total} {data.total === 1 ? "cliente" : "clientes"}
          </Badge>
        )}
      </div>
      {data ? (
        data.total === 0 ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground"
          >
            {search
              ? `Nenhum cliente encontrado para “${search}”.`
              : "Nenhum cliente cadastrado nesta empresa."}
            <Button variant="outline" onClick={() => openDialog()}>
              <UserRoundPlus aria-hidden="true" /> Cadastrar cliente
            </Button>
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              data={data.customers}
              getRowId={getId}
              caption="Clientes da empresa"
              columnClassNames={{
                document: "w-px",
                phone: "w-px",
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
                    onClick={() => navigate({ search, page: page - 1 })}
                  >
                    <ChevronLeft aria-hidden="true" /> Anterior
                  </Button>
                  <Button
                    variant="outline"
                    disabled={page + 1 >= pageCount || query.isFetching}
                    onClick={() => navigate({ search, page: page + 1 })}
                  >
                    Próxima <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )
      ) : (
        <QueryState
          pending={query.isPending}
          error={query.isError}
          pendingLabel="Carregando clientes…"
          errorLabel="Não foi possível carregar os clientes."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      <LazyCustomerDialog
        open={dialogOpen}
        customerId={editing?.customerId}
        scope={scope}
        canDelete={canDelete}
        onSaved={(customer) => {
          // Depois do cadastro, a busca mostra o cliente criado.
          if (!editing?.customerId)
            navigate({ search: customer.document, page: 0 })
        }}
        onOpenCustomer={(customerId) => setEditing({ customerId })}
        onClose={closeDialog}
        onClosed={() => setEditing(null)}
      />
      <ConfirmDialog
        open={removing !== null}
        icon={Trash2}
        title="Excluir cliente?"
        description={`${removing?.name ?? "O cliente"} deixará de aparecer na busca. O cadastro fica guardado para o histórico, e o ${removing?.type === "company" ? "CNPJ" : "CPF"} poderá ser cadastrado de novo.`}
        confirmLabel="Excluir cliente"
        pendingLabel="Excluindo…"
        pending={removal.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return
          removal.mutate(removing.id, {
            onSuccess: () =>
              toastManager.add({ title: "Cliente excluído", type: "success" }),
            onSettled: () => setRemoving(null),
          })
        }}
      />
    </SectionCard>
  )
}

/** Campo de busca: consulta ao clicar na lupa ou ao pressionar Enter. */
function SearchForm({
  initial,
  pending,
  onSearch,
}: {
  initial: string
  pending: boolean
  onSearch: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <form
      role="search"
      className="flex w-full gap-2 sm:max-w-md"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(value.trim())
      }}
    >
      <label htmlFor="customer-search" className="sr-only">
        Buscar clientes
      </label>
      <Input
        id="customer-search"
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Nome, CPF/CNPJ, telefone ou e-mail"
        maxLength={200}
        autoComplete="off"
      />
      <IconButton
        type="submit"
        label="Buscar"
        variant="outline"
        aria-busy={pending}
      >
        <Search aria-hidden="true" />
      </IconButton>
    </form>
  )
}
