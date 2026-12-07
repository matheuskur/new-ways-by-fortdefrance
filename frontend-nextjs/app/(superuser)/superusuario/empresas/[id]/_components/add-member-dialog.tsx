"use client"

import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LoaderCircle, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { AdminRoleSelect } from "@/features/superuser/components/admin-role-select"
import { useAddAdminMember } from "@/features/superuser/hooks/use-organizations"
import {
  addMemberFormSchema,
  type AddMemberFormData,
  type AdminOrganizationDetail,
} from "@/features/superuser/schemas"

const formId = "add-member-form"
const emptyForm: AddMemberFormData = { email: "", role: "member" }

export function AddMemberDialog({
  userId,
  organization,
  open,
  onOpenChange,
}: {
  userId: string
  organization: AdminOrganizationDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const add = useAddAdminMember(userId, organization.id)
  const form = useForm<AddMemberFormData>({
    resolver: zodResolver(addMemberFormSchema),
    defaultValues: emptyForm,
  })
  const { errors } = form.formState
  const pending = add.isPending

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
      <DialogContent showCloseButton={!pending} className="sm:max-w-md">
        <DialogHeader icon={UserPlus}>
          <DialogTitle>Adicionar membro</DialogTitle>
          <DialogDescription>
            A conta entra em {organization.name} sem convite e recebe um aviso
            por e-mail. Só contas com o e-mail confirmado podem ser adicionadas.
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          autoComplete="off"
          aria-busy={pending}
          onSubmit={form.handleSubmit((data) =>
            add.mutate(data, { onSuccess: () => onOpenChange(false) })
          )}
        >
          <FieldGroup className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field data-invalid={Boolean(errors.email)}>
              <FieldLabel htmlFor="add-member-email">
                E-mail da conta
              </FieldLabel>
              <Input
                id="add-member-email"
                type="email"
                {...form.register("email")}
                disabled={pending}
                placeholder="pessoa@empresa.com.br"
                aria-invalid={Boolean(errors.email)}
                aria-describedby="add-member-email-error"
              />
              <FieldError id="add-member-email-error" errors={[errors.email]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="add-member-role">Cargo</FieldLabel>
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <AdminRoleSelect
                    id="add-member-role"
                    value={field.value}
                    onChange={field.onChange}
                    label="Cargo na empresa"
                    disabled={pending}
                  />
                )}
              />
            </Field>
          </FieldGroup>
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
            {pending ? "Adicionando…" : "Adicionar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
