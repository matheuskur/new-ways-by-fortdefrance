"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LoaderCircle, ShieldPlus, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useGrantSuperuser } from "@/features/superuser/hooks/use-users"
import {
  grantSuperuserFormSchema,
  type GrantSuperuserFormData,
} from "@/features/superuser/schemas"

const formId = "grant-superuser-form"

/** Concede o acesso; o próprio envio é a confirmação, com o aviso de gravidade. */
export function GrantSuperuserDialog({
  userId,
  open,
  onOpenChange,
}: {
  userId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const grant = useGrantSuperuser(userId)
  const form = useForm<GrantSuperuserFormData>({
    resolver: zodResolver(grantSuperuserFormSchema),
    defaultValues: { email: "" },
  })
  const { errors } = form.formState
  const pending = grant.isPending

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next)
      }}
      onOpenChangeComplete={(next) => {
        if (!next) form.reset({ email: "" })
      }}
    >
      <DialogContent showCloseButton={!pending} className="sm:max-w-md">
        <DialogHeader icon={ShieldPlus}>
          <DialogTitle>Adicionar superusuário</DialogTitle>
          <DialogDescription>
            A conta passa a administrar todas as empresas e contas do sistema.
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          noValidate
          autoComplete="off"
          aria-busy={pending}
          className="grid gap-4"
          onSubmit={form.handleSubmit((data) =>
            grant.mutate(data.email, { onSuccess: () => onOpenChange(false) })
          )}
        >
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor="grant-superuser-email">
              E-mail da conta
            </FieldLabel>
            <Input
              id="grant-superuser-email"
              type="email"
              {...form.register("email")}
              disabled={pending}
              placeholder="pessoa@empresa.com.br"
              aria-invalid={Boolean(errors.email)}
              aria-describedby="grant-superuser-email-error"
            />
            <FieldError
              id="grant-superuser-email-error"
              errors={[errors.email]}
            />
          </Field>
          <p className="flex gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-amber-800">
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            Conceda apenas a pessoas de confiança, com o e-mail confirmado.
            Todos os superusuários serão avisados por e-mail.
          </p>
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
            {pending ? "Concedendo…" : "Conceder acesso"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
