"use client"

import Link from "next/link"
import { Building2, ChevronLeft } from "lucide-react"
import { getHttpStatus } from "@/lib/api"
import { PageHeader } from "@/components/page-header"
import { SectionCard } from "@/components/ui/section-card"
import { QueryState } from "@/features/superuser/components/query-state"
import { useAdminOrganization } from "@/features/superuser/hooks/use-organizations"
import { OrganizationDetailsForm } from "./organization-details-form"
import { OrganizationMembers } from "./organization-members"

export function OrganizationDetail({
  userId,
  organizationId,
}: {
  userId: string
  organizationId: string
}) {
  const query = useAdminOrganization(userId, organizationId)
  const organization = query.data

  return (
    <>
      <nav aria-label="Navegação estrutural" className="-mb-2 px-1 text-sm">
        <Link
          href="/superusuario"
          className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Empresas
        </Link>
      </nav>
      {organization ? (
        <>
          <PageHeader
            icon={Building2}
            title={organization.name}
            subtitle={`Código ${organization.slug} · ${organization.members.length} ${organization.members.length === 1 ? "membro" : "membros"}`}
          />
          <div className="grid flex-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <OrganizationDetailsForm
              key={organization.id}
              userId={userId}
              organization={organization}
            />
            <OrganizationMembers userId={userId} organization={organization} />
          </div>
        </>
      ) : (
        <SectionCard icon={Building2} title="Empresa" className="flex-1">
          {getHttpStatus(query.error) === 404 ? (
            <p role="alert" className="py-2 text-sm text-muted-foreground">
              Esta empresa não existe ou foi removida.
            </p>
          ) : (
            <QueryState
              pending={query.isPending}
              error={query.isError}
              pendingLabel="Carregando empresa…"
              errorLabel="Não foi possível carregar a empresa."
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          )}
        </SectionCard>
      )}
    </>
  )
}
