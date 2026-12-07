import { UsersRound } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { requireSuperuser } from "@/lib/auth-server"
import { UsersPanel } from "./_components/users-panel"

export default async function SuperuserUsersPage() {
  const { user } = await requireSuperuser()
  return (
    <>
      <PageHeader
        icon={UsersRound}
        title="Usuários"
        subtitle="Contas do sistema e as empresas de cada uma. Dados pessoais limitados ao necessário."
      />
      <UsersPanel userId={user.id} />
    </>
  )
}
