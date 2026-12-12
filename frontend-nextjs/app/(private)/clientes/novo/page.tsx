import { UserRoundPlus } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { requireActiveOrganization } from "@/features/organization/services/require-active-organization"
import { requireSession } from "@/lib/auth-server"
import { NewCustomer } from "../_components/new-customer"

export default async function NewCustomerPage() {
  const [{ user }, organization] = await Promise.all([
    requireSession(),
    requireActiveOrganization(),
  ])
  return (
    <div
      id="customers-new-panel"
      role="tabpanel"
      aria-labelledby="customers-new-tab"
      className="flex flex-1 flex-col gap-3"
    >
      <PageHeader
        icon={UserRoundPlus}
        title="Novo cliente"
        subtitle="Cadastre o cliente na empresa ativa. Ao salvar, você volta para a busca."
      />
      <NewCustomer
        key={organization.id}
        scope={{ userId: user.id, organizationId: organization.id }}
      />
    </div>
  )
}
