"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { toastManager } from "@/components/ui/toast"
import { CpfTakenDialog } from "@/features/customers/components/cpf-taken-dialog"
import {
  CustomerForm,
  useCustomerForm,
} from "@/features/customers/components/customer-form"
import {
  cpfTakenCustomerId,
  isCpfTaken,
  useSaveCustomer,
  type CustomerScope,
} from "@/features/customers/hooks/use-customers"
import { customersUrl } from "./customers-url"

const formId = "new-customer-form"

/** Aba Novo: cadastra e volta para a busca filtrada pelo CPF do cliente criado. */
export function NewCustomer({ scope }: { scope: CustomerScope }) {
  const router = useRouter()
  const form = useCustomerForm()
  const saving = useSaveCustomer(scope)
  const [cpfOwner, setCpfOwner] = useState<string | null | undefined>()

  return (
    <div className="flex flex-1 flex-col gap-3">
      <CustomerForm
        id={formId}
        form={form}
        pending={saving.isPending || saving.isSuccess}
        onSubmit={(data) =>
          saving.mutate(
            { data },
            {
              onSuccess: (customer) => {
                toastManager.add({
                  title: "Cliente cadastrado",
                  description: customer.name,
                  type: "success",
                })
                router.push(customersUrl({ search: customer.cpf }))
              },
              onError: (error) => {
                if (isCpfTaken(error)) setCpfOwner(cpfTakenCustomerId(error))
              },
            }
          )
        }
      />
      <div className="flex justify-end">
        <Button
          type="submit"
          form={formId}
          disabled={saving.isPending || saving.isSuccess}
        >
          {saving.isPending ? "Salvando…" : "Cadastrar cliente"}
        </Button>
      </div>
      <CpfTakenDialog
        owner={cpfOwner}
        onCancel={() => setCpfOwner(undefined)}
        onOpen={(id) => router.push(customersUrl({ customer: id }))}
      />
    </div>
  )
}
