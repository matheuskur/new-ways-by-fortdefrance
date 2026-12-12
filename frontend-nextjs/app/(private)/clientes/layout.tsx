import type { ReactNode } from "react"
import { requireActiveOrganization } from "@/features/organization/services/require-active-organization"

export default async function CustomersLayout({
  children,
}: {
  children: ReactNode
}) {
  await requireActiveOrganization()
  return (
    <section className="flex w-full min-w-0 flex-1 flex-col gap-3">
      {children}
    </section>
  )
}
