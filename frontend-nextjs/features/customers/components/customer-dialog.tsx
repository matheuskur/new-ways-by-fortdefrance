"use client"

import { useEffect, useState } from "react"
import {
  CircleAlert,
  Trash2,
  UserRoundPlus,
  UserRoundPen,
  UserRoundSearch,
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { EntityTimestamps } from "@/components/entity-timestamps"
import { QueryState } from "@/components/query-state"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toastManager } from "@/components/ui/toast"
import {
  documentTakenCustomerId,
  isDocumentTaken,
  useCustomer,
  useDeleteCustomer,
  useSaveCustomer,
  type CustomerScope,
} from "../hooks/use-customers"
import {
  toCustomerForm,
  type Customer,
  type CustomerFormData,
} from "../schemas"
import { DocumentTakenDialog } from "./document-taken-dialog"
import { CustomerForm, useCustomerForm } from "./customer-form"

const formId = "customer-dialog-form"

/**
 * Modal de cadastro (sem `customerId`) e de edição do cliente. Na edição, mostra
 * datas e autores e permite excluir a quem pode (`canDelete`).
 */
export function CustomerDialog({
  open,
  customerId,
  scope,
  canDelete,
  onSaved,
  onOpenCustomer,
  onClose,
  onClosed,
}: {
  open: boolean
  customerId?: string
  scope: CustomerScope
  canDelete: boolean
  onSaved?: (customer: Customer) => void
  /** Abre outro cliente no modal: o dono do CPF ou CNPJ repetido. */
  onOpenCustomer: (id: string) => void
  onClose: () => void
  onClosed: () => void
}) {
  const query = useCustomer(scope, customerId)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const creating = !customerId

  function close() {
    if (busy) return
    if (dirty) setDiscarding(true)
    else onClose()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close()
      }}
      onOpenChangeComplete={(next) => {
        if (next) return
        setDirty(false)
        setDiscarding(false)
        onClosed()
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[min(72rem,calc(100%-3rem))]"
      >
        {creating || query.data ? (
          <CustomerDialogBody
            // Outro cliente (documento repetido) recomeça o formulário.
            key={customerId ?? "new"}
            customer={creating ? undefined : query.data}
            scope={scope}
            canDelete={canDelete}
            onDirtyChange={setDirty}
            onBusyChange={setBusy}
            onSaved={onSaved}
            onOpenCustomer={onOpenCustomer}
            onClose={onClose}
          />
        ) : (
          <>
            <DialogHeader icon={UserRoundSearch}>
              <DialogTitle>Cliente</DialogTitle>
              <DialogDescription>
                Dados do cliente da empresa ativa.
              </DialogDescription>
            </DialogHeader>
            <QueryState
              pending={query.isPending}
              error={query.isError}
              pendingLabel="Carregando cliente…"
              errorLabel="Não foi possível carregar o cliente. Ele pode ter sido excluído."
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          </>
        )}
        <ConfirmDialog
          open={discarding}
          icon={CircleAlert}
          tone="warning"
          title={creating ? "Descartar cadastro?" : "Descartar alterações?"}
          description={
            creating
              ? "Os dados preenchidos ainda não foram salvos e serão perdidos."
              : "As alterações feitas ainda não foram salvas e serão perdidas."
          }
          confirmLabel="Descartar"
          cancelLabel="Continuar editando"
          onCancel={() => setDiscarding(false)}
          onConfirm={() => {
            setDiscarding(false)
            onClose()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function CustomerDialogBody({
  customer,
  scope,
  canDelete,
  onDirtyChange,
  onBusyChange,
  onSaved,
  onOpenCustomer,
  onClose,
}: {
  customer?: Customer
  scope: CustomerScope
  canDelete: boolean
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSaved?: (customer: Customer) => void
  onOpenCustomer: (id: string) => void
  onClose: () => void
}) {
  const form = useCustomerForm(customer && toCustomerForm(customer))
  const saving = useSaveCustomer(scope)
  const removal = useDeleteCustomer(scope)
  const [removing, setRemoving] = useState(false)
  // Cliente que já usa o CPF ou CNPJ informado; `null` quando a API não o identificou.
  const [documentOwner, setDocumentOwner] = useState<
    string | null | undefined
  >()
  const dirty = form.formState.isDirty
  const busy = saving.isPending || removal.isPending

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => onBusyChange(busy), [busy, onBusyChange])

  function save(data: CustomerFormData) {
    saving.mutate(
      { id: customer?.id, data },
      {
        onSuccess: (saved) => {
          form.reset(toCustomerForm(saved))
          toastManager.add({
            title: customer ? "Alterações salvas" : "Cliente cadastrado",
            type: "success",
          })
          onSaved?.(saved)
          if (!customer) onClose()
        },
        onError: (error) => {
          if (isDocumentTaken(error))
            setDocumentOwner(documentTakenCustomerId(error))
        },
      }
    )
  }

  return (
    <>
      <DialogHeader icon={customer ? UserRoundPen : UserRoundPlus}>
        <DialogTitle>{customer ? customer.name : "Novo cliente"}</DialogTitle>
        <DialogDescription>
          {customer
            ? "Edite os dados do cliente. Documento, telefone e CEP são gravados sem pontuação."
            : "Cadastre o cliente na empresa ativa."}
        </DialogDescription>
      </DialogHeader>
      <CustomerForm
        id={formId}
        form={form}
        pending={busy}
        userId={scope.userId}
        typeLocked={!!customer}
        headingLevel="h3"
        onSubmit={save}
        onDocumentTaken={setDocumentOwner}
      />
      {customer && (
        <EntityTimestamps
          createdAt={customer.createdAt}
          updatedAt={customer.updatedAt}
          createdBy={customer.createdBy}
          updatedBy={customer.updatedBy}
        />
      )}
      <DialogFooter className="-mx-6 -mb-6 border-t bg-muted/60 px-6 py-4 sm:justify-between">
        {customer && canDelete ? (
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => setRemoving(true)}
          >
            <Trash2 aria-hidden="true" /> Excluir
          </Button>
        ) : (
          <span aria-hidden="true" />
        )}
        <Button
          type="submit"
          form={formId}
          disabled={busy || (!!customer && !dirty)}
        >
          {saving.isPending
            ? "Salvando…"
            : customer
              ? "Salvar"
              : "Cadastrar cliente"}
        </Button>
      </DialogFooter>
      {customer && (
        <ConfirmDialog
          open={removing}
          icon={Trash2}
          title="Excluir cliente?"
          description={`${customer.name} deixará de aparecer na busca. O cadastro fica guardado para o histórico, e o ${customer.type === "company" ? "CNPJ" : "CPF"} poderá ser cadastrado de novo.`}
          confirmLabel="Excluir cliente"
          pendingLabel="Excluindo…"
          pending={removal.isPending}
          onCancel={() => setRemoving(false)}
          onConfirm={() =>
            removal.mutate(customer.id, {
              onSuccess: () => {
                setRemoving(false)
                toastManager.add({ title: "Cliente excluído", type: "success" })
                onClose()
              },
              onError: () => setRemoving(false),
            })
          }
        />
      )}
      <DocumentTakenDialog
        owner={documentOwner}
        onCancel={() => setDocumentOwner(undefined)}
        onOpen={(id) => {
          setDocumentOwner(undefined)
          onOpenCustomer(id)
        }}
      />
    </>
  )
}
