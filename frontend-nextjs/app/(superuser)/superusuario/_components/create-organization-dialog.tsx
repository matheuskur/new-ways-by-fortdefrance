"use client"

import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Building2, LoaderCircle, UserRoundCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useCreateOrganization } from "@/features/superuser/hooks/use-organizations"
import {
  createOrganizationFormSchema,
  slugify,
  type CreateOrganizationFormData,
} from "@/features/superuser/schemas"

const formId = "create-organization-form"
const emptyForm: CreateOrganizationFormData = {
  name: "",
  slug: "",
  email: "",
  address: "",
  ownerEmail: "",
}

export function CreateOrganizationDialog({
  userId,
  open,
  onOpenChange,
}: {
  userId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const create = useCreateOrganization(userId)
  const form = useForm<CreateOrganizationFormData>({
    resolver: zodResolver(createOrganizationFormSchema),
    defaultValues: emptyForm,
  })
  const { errors, dirtyFields } = form.formState
  const pending = create.isPending
  const nameField = form.register("name")

  function onSubmit(data: CreateOrganizationFormData) {
    create.mutate(data, {
      onSuccess: (detail) => {
        onOpenChange(false)
        router.push(`/superusuario/empresas/${encodeURIComponent(detail.id)}`)
      },
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next)
      }}
      onOpenChangeComplete={(next) => {
        if (!next) form.reset(emptyForm)
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      >
        <DialogHeader icon={Building2}>
          <DialogTitle>Nova empresa</DialogTitle>
          <DialogDescription>
            A empresa é criada já com o proprietário, que recebe um aviso por
            e-mail. Você não passa a fazer parte dela.
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          autoComplete="off"
          aria-busy={pending}
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-4"
        >
          <DialogSection icon={Building2} title="Dados da empresa">
            <FieldGroup className="grid gap-3 sm:grid-cols-2">
              <Field data-invalid={Boolean(errors.name)}>
                <FieldLabel htmlFor="new-company-name">
                  Nome da empresa
                </FieldLabel>
                <Input
                  id="new-company-name"
                  {...nameField}
                  onChange={(event) => {
                    void nameField.onChange(event)
                    // Sugere o código enquanto ele não for editado à mão.
                    if (!dirtyFields.slug)
                      form.setValue("slug", slugify(event.target.value))
                  }}
                  disabled={pending}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby="new-company-name-error"
                />
                <FieldError
                  id="new-company-name-error"
                  errors={[errors.name]}
                />
              </Field>
              <Field data-invalid={Boolean(errors.slug)}>
                <FieldLabel htmlFor="new-company-slug">Código</FieldLabel>
                <Input
                  id="new-company-slug"
                  {...form.register("slug")}
                  disabled={pending}
                  className="font-mono"
                  aria-invalid={Boolean(errors.slug)}
                  aria-describedby="new-company-slug-description new-company-slug-error"
                />
                <FieldDescription id="new-company-slug-description">
                  Não pode ser alterado depois.
                </FieldDescription>
                <FieldError
                  id="new-company-slug-error"
                  errors={[errors.slug]}
                />
              </Field>
              <Field
                className="sm:col-span-2"
                data-invalid={Boolean(errors.email)}
              >
                <FieldLabel htmlFor="new-company-email">
                  E-mail da empresa{" "}
                  <span className="font-normal text-muted-foreground">
                    (opcional)
                  </span>
                </FieldLabel>
                <Input
                  id="new-company-email"
                  type="email"
                  {...form.register("email")}
                  disabled={pending}
                  placeholder="contato@empresa.com.br"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby="new-company-email-error"
                />
                <FieldError
                  id="new-company-email-error"
                  errors={[errors.email]}
                />
              </Field>
              <Field
                className="sm:col-span-2"
                data-invalid={Boolean(errors.address)}
              >
                <FieldLabel htmlFor="new-company-address">
                  Endereço{" "}
                  <span className="font-normal text-muted-foreground">
                    (opcional)
                  </span>
                </FieldLabel>
                <Input
                  id="new-company-address"
                  {...form.register("address")}
                  disabled={pending}
                  maxLength={500}
                  placeholder="Rua, número, bairro, cidade e CEP"
                  aria-invalid={Boolean(errors.address)}
                  aria-describedby="new-company-address-error"
                />
                <FieldError
                  id="new-company-address-error"
                  errors={[errors.address]}
                />
              </Field>
            </FieldGroup>
          </DialogSection>
          <DialogSection
            icon={UserRoundCheck}
            title="Proprietário"
            description="Precisa ser uma conta existente, com o e-mail confirmado."
          >
            <Field data-invalid={Boolean(errors.ownerEmail)}>
              <FieldLabel htmlFor="new-company-owner">
                E-mail do proprietário
              </FieldLabel>
              <Input
                id="new-company-owner"
                type="email"
                {...form.register("ownerEmail")}
                disabled={pending}
                placeholder="pessoa@empresa.com.br"
                aria-invalid={Boolean(errors.ownerEmail)}
                aria-describedby="new-company-owner-error"
              />
              <FieldError
                id="new-company-owner-error"
                errors={[errors.ownerEmail]}
              />
            </Field>
          </DialogSection>
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {pending && (
              <LoaderCircle
                className="animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {pending ? "Criando…" : "Criar empresa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
