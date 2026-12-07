"use client"

import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  Info,
  ShieldAlert,
  ShieldCheck,
  ShieldMinus,
  ShieldPlus,
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DataTable } from "@/components/data-table"
import { formatTimestamp } from "@/components/entity-timestamps"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/ui/icon-button"
import { SectionCard } from "@/components/ui/section-card"
import { AccountCell } from "@/features/superuser/components/account-cell"
import { QueryState } from "@/features/superuser/components/query-state"
import {
  useRevokeSuperuser,
  useSuperusers,
} from "@/features/superuser/hooks/use-users"
import { formatActor, type Superuser } from "@/features/superuser/schemas"
import { LazyGrantSuperuserDialog } from "./lazy-grant-superuser-dialog"

const getId = (row: Superuser) => row.id

export function SuperusersPanel({ userId }: { userId: string }) {
  const query = useSuperusers(userId)
  const revoke = useRevokeSuperuser(userId)
  const [granting, setGranting] = useState(false)
  const [removal, setRemoval] = useState<Superuser | null>(null)
  const superusers = query.data ?? []
  const unrecorded = superusers.filter((row) => !row.grantedAt).length

  const columns = useMemo<ColumnDef<Superuser>[]>(
    () => [
      {
        id: "account",
        header: "Superusuário",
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
        id: "status",
        header: "Situação",
        cell: ({ row: { original } }) =>
          original.emailVerified ? (
            <Badge variant="brand">
              <ShieldCheck aria-hidden="true" />
              Ativo
            </Badge>
          ) : (
            <Badge>Sem acesso até confirmar o e-mail</Badge>
          ),
      },
      {
        id: "grant",
        header: "Última concessão",
        cell: ({ row: { original } }) =>
          original.grantedAt ? (
            <div className="grid gap-0.5 text-sm">
              <time dateTime={original.grantedAt} className="whitespace-nowrap">
                {formatTimestamp(original.grantedAt)}
              </time>
              <span className="text-xs text-muted-foreground">
                por {formatActor(original.grantedBy ?? "")}
              </span>
            </div>
          ) : (
            <Badge className="border-warning/40 bg-warning/10 text-amber-700">
              <ShieldAlert aria-hidden="true" />
              Sem registro de concessão
            </Badge>
          ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Ações</span>,
        cell: ({ row: { original } }) => (
          <IconButton
            label={`Remover acesso de ${original.name}`}
            tooltip="Remover acesso"
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={revoke.isPending}
            onClick={() => setRemoval(original)}
          >
            <ShieldMinus aria-hidden="true" />
          </IconButton>
        ),
      },
    ],
    [revoke.isPending, userId]
  )

  const blockedReason =
    removal?.id === userId
      ? "Você não pode remover o seu próprio acesso. Peça a outro superusuário."
      : superusers.length <= 1
        ? "O sistema precisa de ao menos um superusuário."
        : undefined

  return (
    <SectionCard
      icon={ShieldCheck}
      title="Acesso à administração"
      description="Superusuários gerenciam todas as empresas e contas do sistema."
      className="flex-1"
      action={
        <Button onClick={() => setGranting(true)}>
          <ShieldPlus aria-hidden="true" />
          Adicionar superusuário
        </Button>
      }
    >
      <div className="flex gap-3 rounded-md border border-info/25 bg-info/5 p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
        <div className="grid gap-1">
          <p>
            Promoções e remoções feitas aqui, pela linha de comando do servidor
            ou pelo seed avisam todos os superusuários por e-mail.
          </p>
          <p className="text-muted-foreground">
            Uma conta marcada como{" "}
            <strong className="font-medium text-foreground">
              sem registro de concessão
            </strong>{" "}
            recebeu o acesso fora do sistema, direto no banco de dados. Se você
            não reconhece a alteração, remova o acesso e revise quem acessa o
            servidor.
          </p>
        </div>
      </div>
      {query.data ? (
        <>
          {unrecorded > 0 && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm font-medium text-amber-700"
            >
              <ShieldAlert className="size-4" aria-hidden="true" />
              {unrecorded === 1
                ? "1 superusuário sem registro de concessão."
                : `${unrecorded} superusuários sem registro de concessão.`}
            </p>
          )}
          <DataTable
            columns={columns}
            data={superusers}
            getRowId={getId}
            caption="Superusuários do sistema"
            columnClassNames={{ status: "w-px", actions: "w-px" }}
          />
        </>
      ) : (
        <QueryState
          pending={query.isPending}
          error={query.isError}
          pendingLabel="Carregando superusuários…"
          errorLabel="Não foi possível carregar os superusuários."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      <LazyGrantSuperuserDialog
        userId={userId}
        open={granting}
        onOpenChange={setGranting}
      />
      <ConfirmDialog
        open={removal !== null}
        icon={ShieldMinus}
        title="Remover acesso de superusuário?"
        description={`${removal?.name ?? "A conta"} deixará de administrar o sistema na próxima ação. A conta e os vínculos com empresas não mudam. Todos os superusuários serão avisados por e-mail.`}
        confirmLabel="Remover acesso"
        pendingLabel="Removendo…"
        pending={revoke.isPending}
        blockedReason={blockedReason}
        onCancel={() => setRemoval(null)}
        onConfirm={() => {
          if (!removal) return
          revoke.mutate(removal.id, { onSettled: () => setRemoval(null) })
        }}
      />
    </SectionCard>
  )
}
