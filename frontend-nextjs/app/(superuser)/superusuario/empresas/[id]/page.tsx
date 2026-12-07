import { requireSuperuser } from "@/lib/auth-server"
import { OrganizationDetail } from "./_components/organization-detail"

export default async function SuperuserOrganizationPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ user }, { id }] = await Promise.all([requireSuperuser(), params])
  return <OrganizationDetail userId={user.id} organizationId={id} />
}
