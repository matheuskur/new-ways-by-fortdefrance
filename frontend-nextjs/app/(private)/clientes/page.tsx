import { Suspense } from "react"
import { Users } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { canManageOrganization } from "@/features/organization/schemas"
import { requireActiveOrganization } from "@/features/organization/services/require-active-organization"
import { requireSession } from "@/lib/auth-server"
import { CustomersPanel } from "./_components/customers-panel"

export default async function CustomersPage() {
  const [{ user }, organization] = await Promise.all([
    requireSession(),
    requireActiveOrganization(),
  ])
  return (
    <div
      id="customers-search-panel"
      role="tabpanel"
      aria-labelledby="customers-search-tab"
      className="flex flex-1 flex-col gap-3"
    >
      <PageHeader
        icon={Users}
        title="Clientes"
        subtitle="Busque por nome, CPF, celular ou e-mail."
      />
      {/* O painel lê a busca e a página da URL. */}
      <Suspense fallback={null}>
        <CustomersPanel
          key={organization.id}
          scope={{ userId: user.id, organizationId: organization.id }}
          canDelete={canManageOrganization(organization.role)}
        />
      </Suspense>
    </div>
  )
}
