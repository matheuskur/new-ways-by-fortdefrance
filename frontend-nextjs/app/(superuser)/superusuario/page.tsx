import { Building2 } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { requireSuperuser } from "@/lib/auth-server"
import { OrganizationsPanel } from "./_components/organizations-panel"

export default async function SuperuserOrganizationsPage() {
  const { user } = await requireSuperuser()
  return (
    <>
      <PageHeader
        icon={Building2}
        title="Empresas"
        subtitle="Todas as empresas do sistema, com os dados cadastrais e as equipes."
      />
      <OrganizationsPanel userId={user.id} />
    </>
  )
}
