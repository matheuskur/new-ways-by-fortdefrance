import { ShieldCheck } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { requireSuperuser } from "@/lib/auth-server"
import { SuperusersPanel } from "./_components/superusers-panel"

export default async function SuperusersPage() {
  const { user } = await requireSuperuser()
  return (
    <>
      <PageHeader
        icon={ShieldCheck}
        title="Superusuários"
        subtitle="Quem administra o sistema. Toda promoção ou remoção avisa todos os superusuários."
      />
      <SuperusersPanel userId={user.id} />
    </>
  )
}
