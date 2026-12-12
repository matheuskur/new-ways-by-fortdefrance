"use client"

import type { ComponentProps, ReactNode } from "react"
import { Controller, type UseFormReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { MapPin, UserRound } from "lucide-react"
import { cn } from "cn"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { SectionCard } from "@/components/ui/section-card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { BRAZILIAN_STATES } from "@/lib/documents"
import { maskCpf, maskPhone, maskZipCode, onlyDigits } from "@/lib/masks"
import {
  customerFormSchema,
  emptyCustomerForm,
  type CustomerFormData,
} from "../schemas"

const stateItems = [
  { value: null, label: "UF" },
  ...BRAZILIAN_STATES.map((state) => ({ value: state, label: state })),
]

/**
 * Formulário do cliente, criado por quem o exibe para controlar o envio e as
 * alterações não salvas. Cada campo é validado ao sair dele (o CPF, no blur).
 */
export function useCustomerForm(values?: CustomerFormData) {
  return useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: values ?? emptyCustomerForm,
    mode: "onTouched",
  })
}

/**
 * Campos do cliente em duas seções, usados no modal de cadastro e edição. O
 * botão de envio fica no rodapé do modal, ligado pelo atributo `form`.
 */
export function CustomerForm({
  id,
  form,
  pending,
  headingLevel = "h2",
  onSubmit,
}: {
  id: string
  form: UseFormReturn<CustomerFormData>
  pending: boolean
  headingLevel?: "h2" | "h3"
  onSubmit: (values: CustomerFormData) => void
}) {
  const { errors } = form.formState
  const hasAddress = form.watch("hasAddress")
  const withoutNumber = form.watch("address.withoutNumber")
  const field = (name: string) => `${id}-${name}`

  return (
    <form
      id={id}
      noValidate
      aria-busy={pending}
      className="grid gap-4 lg:grid-cols-2"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      <fieldset disabled={pending} className="contents">
        <SectionCard
          icon={UserRound}
          title="Dados pessoais"
          description="Nome, CPF e celular são obrigatórios."
          headingLevel={headingLevel}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              className="sm:col-span-2"
              id={field("name")}
              label="Nome completo"
              error={errors.name?.message}
              autoComplete="name"
              placeholder="Ex.: João da Silva"
              {...form.register("name")}
            />
            <Controller
              control={form.control}
              name="cpf"
              render={({ field: { onChange, ...rest }, fieldState }) => (
                <TextField
                  {...rest}
                  id={field("cpf")}
                  label="CPF"
                  error={fieldState.error?.message}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="000.000.000-00"
                  onChange={(event) => onChange(maskCpf(event.target.value))}
                />
              )}
            />
            <Controller
              control={form.control}
              name="phone"
              render={({ field: { onChange, ...rest }, fieldState }) => (
                <TextField
                  {...rest}
                  id={field("phone")}
                  label="Celular"
                  error={fieldState.error?.message}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="(51) 9 9999-9999"
                  onChange={(event) => onChange(maskPhone(event.target.value))}
                />
              )}
            />
            <TextField
              id={field("email")}
              label="E-mail (opcional)"
              error={errors.email?.message}
              type="email"
              autoComplete="email"
              placeholder="cliente@exemplo.com"
              {...form.register("email")}
            />
            <TextField
              id={field("birth-date")}
              label="Data de nascimento (opcional)"
              error={errors.birthDate?.message}
              type="date"
              min="1900-01-01"
              {...form.register("birthDate")}
            />
          </div>
        </SectionCard>

        <SectionCard
          icon={MapPin}
          title="Endereço"
          description={
            hasAddress
              ? "Com endereço, só o complemento é opcional."
              : "Opcional. Marque para informar o endereço do cliente."
          }
          headingLevel={headingLevel}
          action={
            <Controller
              control={form.control}
              name="hasAddress"
              render={({ field: { value, onChange } }) => (
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={value}
                    onCheckedChange={(checked) => {
                      onChange(checked)
                      // Sem endereço, os erros dos campos escondidos não valem mais.
                      if (!checked) form.clearErrors("address")
                    }}
                  />
                  Informar endereço
                </label>
              )}
            />
          }
        >
          {hasAddress && (
            <div className="grid gap-4 sm:grid-cols-6">
              <Controller
                control={form.control}
                name="address.zipCode"
                render={({ field: { onChange, ...rest }, fieldState }) => (
                  <TextField
                    {...rest}
                    className="sm:col-span-2"
                    id={field("zip-code")}
                    label="CEP"
                    error={fieldState.error?.message}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    placeholder="00000-000"
                    onChange={(event) =>
                      onChange(maskZipCode(event.target.value))
                    }
                  />
                )}
              />
              <TextField
                className="sm:col-span-4"
                id={field("street")}
                label="Logradouro"
                error={errors.address?.street?.message}
                autoComplete="address-line1"
                placeholder="Rua, avenida…"
                {...form.register("address.street")}
              />
              <div className="grid gap-2 sm:col-span-2">
                <Controller
                  control={form.control}
                  name="address.number"
                  render={({ field: { onChange, ...rest }, fieldState }) => (
                    <TextField
                      {...rest}
                      id={field("number")}
                      label="Número"
                      error={fieldState.error?.message}
                      inputMode="numeric"
                      maxLength={10}
                      disabled={withoutNumber}
                      placeholder={withoutNumber ? "S/N" : undefined}
                      onChange={(event) =>
                        onChange(onlyDigits(event.target.value).slice(0, 10))
                      }
                    />
                  )}
                />
                <Controller
                  control={form.control}
                  name="address.withoutNumber"
                  render={({ field: { value, onChange } }) => (
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={value}
                        onCheckedChange={(checked) => {
                          onChange(checked)
                          if (!checked) return
                          form.setValue("address.number", "", {
                            shouldDirty: true,
                          })
                          form.clearErrors("address.number")
                        }}
                      />
                      Sem número
                    </label>
                  )}
                />
              </div>
              <TextField
                className="sm:col-span-4"
                id={field("complement")}
                label="Complemento (opcional)"
                error={errors.address?.complement?.message}
                autoComplete="address-line2"
                placeholder="Apartamento, bloco…"
                {...form.register("address.complement")}
              />
              <TextField
                className="sm:col-span-3"
                id={field("district")}
                label="Bairro"
                error={errors.address?.district?.message}
                {...form.register("address.district")}
              />
              <TextField
                className="sm:col-span-2"
                id={field("city")}
                label="Cidade"
                error={errors.address?.city?.message}
                autoComplete="address-level2"
                {...form.register("address.city")}
              />
              <Controller
                control={form.control}
                name="address.state"
                render={({
                  field: { value, onChange, onBlur },
                  fieldState,
                }) => (
                  <Field className="sm:col-span-1">
                    <FieldLabel htmlFor={field("state")}>UF</FieldLabel>
                    <Select
                      items={stateItems}
                      value={value || null}
                      onValueChange={(next) => onChange(next ?? "")}
                    >
                      <SelectTrigger
                        id={field("state")}
                        className="w-full shadow-none"
                        aria-invalid={!!fieldState.error}
                        aria-describedby={`${field("state")}-error`}
                        onBlur={onBlur}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        {BRAZILIAN_STATES.map((state) => (
                          <SelectItem key={state} value={state}>
                            {state}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError
                      id={`${field("state")}-error`}
                      errors={[fieldState.error]}
                    />
                  </Field>
                )}
              />
            </div>
          )}
        </SectionCard>
      </fieldset>
    </form>
  )
}

/** Campo de texto com rótulo e erro ligados por id. */
function TextField({
  id,
  label,
  error,
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "id"> & {
  id: string
  label: ReactNode
  error?: string
}) {
  return (
    <Field className={cn(className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        aria-invalid={!!error}
        aria-describedby={`${id}-error`}
        {...props}
      />
      <FieldError
        id={`${id}-error`}
        errors={[error ? { message: error } : undefined]}
      />
    </Field>
  )
}
