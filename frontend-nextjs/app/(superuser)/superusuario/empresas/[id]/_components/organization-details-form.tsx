"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FileText, LoaderCircle } from "lucide-react"
import { formatTimestamp } from "@/components/entity-timestamps"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { SectionCard } from "@/components/ui/section-card"
import { useUpdateAdminOrganization } from "@/features/superuser/hooks/use-organizations"
import {
  organizationFormSchema,
  type AdminOrganizationDetail,
  type OrganizationFormData,
} from "@/features/superuser/schemas"

function toForm(organization: AdminOrganizationDetail): OrganizationFormData {
  return {
    name: organization.name,
    email: organization.email ?? "",
    address: organization.address ?? "",
  }
}

export function OrganizationDetailsForm({
  userId,
  organization,
}: {
  userId: string
  organization: AdminOrganizationDetail
}) {
  const update = useUpdateAdminOrganization(userId, organization.id)
  const form = useForm<OrganizationFormData>({
    resolver: zodResolver(organizationFormSchema),
    defaultValues: toForm(organization),
  })
  const { errors, isDirty } = form.formState
  const pending = update.isPending

  function onSubmit(data: OrganizationFormData) {
    update.mutate(data, { onSuccess: (saved) => form.reset(toForm(saved)) })
  }

  return (
    <SectionCard
      icon={FileText}
      title="Dados cadastrais"
      description="Nome e contatos exibidos para a equipe da empresa."
    >
      <form
        noValidate
        autoComplete="off"
        aria-busy={pending}
        onSubmit={form.handleSubmit(onSubmit)}
        className="grid gap-4"
      >
        <FieldGroup className="grid gap-3">
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel htmlFor="admin-company-name">
              Nome da empresa
            </FieldLabel>
            <Input
              id="admin-company-name"
              {...form.register("name")}
              disabled={pending}
              aria-invalid={Boolean(errors.name)}
              aria-describedby="admin-company-name-error"
            />
            <FieldError id="admin-company-name-error" errors={[errors.name]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="admin-company-code">Código</FieldLabel>
            <Input
              id="admin-company-code"
              value={organization.slug}
              disabled
              className="font-mono"
              aria-describedby="admin-company-code-description"
            />
            <FieldDescription id="admin-company-code-description">
              Definido na criação; não pode ser alterado.
            </FieldDescription>
          </Field>
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="admin-company-email">
              E-mail da empresa
            </FieldLabel>
            <Input
              id="admin-company-email"
              type="email"
              {...form.register("email")}
              disabled={pending}
              placeholder="contato@empresa.com.br"
              aria-invalid={Boolean(errors.email)}
              aria-describedby="admin-company-email-error"
            />
            <FieldError
              id="admin-company-email-error"
              errors={[errors.email]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.address)}>
            <FieldLabel htmlFor="admin-company-address">Endereço</FieldLabel>
            <Input
              id="admin-company-address"
              {...form.register("address")}
              disabled={pending}
              maxLength={500}
              placeholder="Rua, número, bairro, cidade e CEP"
              aria-invalid={Boolean(errors.address)}
              aria-describedby="admin-company-address-error"
            />
            <FieldError
              id="admin-company-address-error"
              errors={[errors.address]}
            />
          </Field>
        </FieldGroup>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold">Criada em</span>{" "}
            <time dateTime={organization.createdAt}>
              {formatTimestamp(organization.createdAt)}
            </time>
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty || pending}
              onClick={() => form.reset(toForm(organization))}
            >
              Descartar
            </Button>
            <Button type="submit" disabled={!isDirty || pending}>
              {pending && (
                <LoaderCircle
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              {pending ? "Salvando…" : "Salvar alterações"}
            </Button>
          </div>
        </div>
      </form>
    </SectionCard>
  )
}
