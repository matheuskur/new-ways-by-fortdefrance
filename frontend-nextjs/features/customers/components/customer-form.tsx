"use client"

import { useEffect, useState, type ComponentProps, type ReactNode } from "react"
import { Controller, type UseFormReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { MapPin, Search, UserRound } from "lucide-react"
import { cn } from "cn"
import { AnimatedHeight } from "@/components/ui/animated-height"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { IconButton } from "@/components/ui/icon-button"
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
import { useZipCodeLookup } from "../hooks/use-zip-code-lookup"
import {
  customerFormSchema,
  emptyCustomerForm,
  type CustomerFormData,
} from "../schemas"

/** Duração do fade-out dos campos ao marcar Não informado, antes de removê-los. */
const FIELDS_EXIT_MS = 200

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
  const noAddress = form.watch("noAddress")
  const foreign = form.watch("address.foreign")
  const withoutNumber = form.watch("address.withoutNumber")
  const zipCode = form.watch("address.zipCode")
  const lookedUpZipCode = form.watch("address.lookedUpZipCode")
  const zipCodeLookup = useZipCodeLookup(form)
  // Ao marcar Não informado, os campos ficam na tela durante o fade-out e só
  // depois saem, para a altura da seção encolher em seguida.
  const [showAddressFields, setShowAddressFields] = useState(!noAddress)
  if (!noAddress && !showAddressFields) setShowAddressFields(true)
  const leavingAddress = noAddress && showAddressFields
  useEffect(() => {
    if (!leavingAddress) return
    // Timer, e não animationend: com movimento reduzido não há animação.
    const timer = setTimeout(() => setShowAddressFields(false), FIELDS_EXIT_MS)
    return () => clearTimeout(timer)
  }, [leavingAddress])
  // Cidade e UF vêm do ViaCEP enquanto o CEP for o consultado.
  const locationLocked =
    zipCodeLookup.pending ||
    (!!lookedUpZipCode && onlyDigits(zipCode) === lookedUpZipCode)
  const field = (name: string) => `${id}-${name}`

  return (
    <form
      id={id}
      noValidate
      aria-busy={pending}
      className="grid gap-4 lg:grid-cols-[5fr_7fr]"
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
            noAddress
              ? "Endereço não informado."
              : foreign
                ? "No exterior: país, logradouro, número e cidade são obrigatórios."
                : "Informe o CEP para preencher o endereço. Só o complemento é opcional."
          }
          headingLevel={headingLevel}
        >
          {/* No corpo, e não em `action`, para ficar sempre abaixo do subtítulo. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Controller
              control={form.control}
              name="noAddress"
              render={({ field: { value, onChange } }) => (
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={value}
                    onCheckedChange={(checked) => {
                      onChange(checked)
                      // Sem endereço, os erros dos campos escondidos não valem mais.
                      if (checked) form.clearErrors("address")
                    }}
                  />
                  Não informado
                </label>
              )}
            />
            {/*
              Último da linha e sempre montado: com Não informado, só some com
              um fade rápido, sem mover nada; nem foco nem leitor de tela o
              alcançam enquanto oculto.
            */}
            <Controller
              control={form.control}
              name="address.foreign"
              render={({ field: { value, onChange } }) => (
                <label
                  inert={noAddress}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 text-sm font-medium transition-opacity motion-reduce:transition-none",
                    noAddress
                      ? "opacity-0 duration-150 ease-in"
                      : "opacity-100 duration-200 ease-out"
                  )}
                >
                  <Checkbox
                    checked={value}
                    onCheckedChange={(checked) => {
                      onChange(checked)
                      // CEP, UF e país não valem de um formato para o outro.
                      zipCodeLookup.reset()
                      for (const name of [
                        "address.zipCode",
                        "address.state",
                        "address.country",
                        "address.lookedUpZipCode",
                      ] as const)
                        form.setValue(name, "", { shouldDirty: true })
                      form.clearErrors("address")
                    }}
                  />
                  Estrangeiro
                </label>
              )}
            />
          </div>
          {/*
            A altura acompanha a troca de campos (Estrangeiro) e o recolhimento
            (Não informado). A margem negativa com o padding evita que o
            overflow-hidden da animação corte o anel de foco dos campos.
          */}
          <AnimatedHeight className="-m-1">
            {showAddressFields && (
              <div
                // Nova chave ao trocar Brasil/exterior: os campos entram com fade.
                key={foreign ? "exterior" : "brasil"}
                // Saindo, os campos não recebem foco nem cliques.
                inert={leavingAddress}
                className={cn(
                  "grid gap-4 p-1 motion-reduce:animate-none sm:grid-cols-15",
                  leavingAddress
                    ? "animate-out duration-200 ease-in fade-out-0 fill-mode-forwards"
                    : "animate-in duration-300 ease-out fade-in-0"
                )}
              >
                {foreign && (
                  <TextField
                    className="sm:col-span-7"
                    id={field("country")}
                    label="País"
                    error={errors.address?.country?.message}
                    autoComplete="country-name"
                    placeholder="Ex.: Portugal"
                    {...form.register("address.country")}
                  />
                )}
                <Controller
                  control={form.control}
                  name="address.zipCode"
                  render={({
                    field: { onChange, onBlur, ...rest },
                    fieldState,
                  }) => (
                    <TextField
                      {...rest}
                      className={foreign ? "sm:col-span-8" : "sm:col-span-6"}
                      id={field("zip-code")}
                      label={foreign ? "Código postal (opcional)" : "CEP"}
                      error={fieldState.error?.message}
                      description={
                        zipCodeLookup.pending
                          ? "Buscando o endereço…"
                          : undefined
                      }
                      inputMode={foreign ? "text" : "numeric"}
                      autoComplete="postal-code"
                      placeholder={foreign ? undefined : "00000-000"}
                      maxLength={foreign ? 20 : undefined}
                      endAdornment={
                        foreign ? undefined : (
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            label="Buscar o endereço pelo CEP"
                            tooltip="Buscar CEP"
                            disabled={
                              zipCodeLookup.pending ||
                              onlyDigits(rest.value).length !== 8
                            }
                            // Mantém o foco no campo: sem blur, não há consulta dupla.
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => void zipCodeLookup.lookup(true)}
                          >
                            <Search aria-hidden="true" />
                          </IconButton>
                        )
                      }
                      onChange={(event) =>
                        onChange(
                          foreign
                            ? event.target.value
                            : maskZipCode(event.target.value)
                        )
                      }
                      onBlur={() => {
                        onBlur()
                        void zipCodeLookup.lookup()
                      }}
                    />
                  )}
                />
                <TextField
                  className="sm:col-span-9"
                  id={field("street")}
                  label="Logradouro"
                  error={errors.address?.street?.message}
                  autoComplete="address-line1"
                  placeholder="Rua, avenida…"
                  {...form.register("address.street")}
                />
                <div className="grid gap-2 sm:col-span-6">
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
                  className="sm:col-span-9"
                  id={field("complement")}
                  label="Complemento (opcional)"
                  error={errors.address?.complement?.message}
                  autoComplete="address-line2"
                  placeholder="Apartamento, bloco…"
                  {...form.register("address.complement")}
                />
                <TextField
                  className={foreign ? "sm:col-span-6" : "sm:col-span-7"}
                  id={field("district")}
                  label={foreign ? "Bairro (opcional)" : "Bairro"}
                  error={errors.address?.district?.message}
                  {...form.register("address.district")}
                />
                {/* Controller, e não register: campo desativado mantém o valor no envio. */}
                <Controller
                  control={form.control}
                  name="address.city"
                  render={({ field: { ref, ...rest }, fieldState }) => (
                    <TextField
                      {...rest}
                      ref={ref}
                      className={foreign ? "sm:col-span-8" : "sm:col-span-5"}
                      id={field("city")}
                      label="Cidade"
                      error={fieldState.error?.message}
                      autoComplete="address-level2"
                      disabled={!foreign && locationLocked}
                    />
                  )}
                />
                {foreign ? (
                  <TextField
                    className="sm:col-span-7"
                    id={field("state")}
                    label="Estado/Província (opcional)"
                    error={errors.address?.state?.message}
                    autoComplete="address-level1"
                    {...form.register("address.state")}
                  />
                ) : (
                  <Controller
                    control={form.control}
                    name="address.state"
                    render={({
                      field: { value, onChange, onBlur },
                      fieldState,
                    }) => (
                      <Field className="sm:col-span-3">
                        <FieldLabel htmlFor={field("state")}>UF</FieldLabel>
                        <Select
                          items={stateItems}
                          value={value || null}
                          disabled={locationLocked}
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
                )}
              </div>
            )}
          </AnimatedHeight>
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
  description,
  endAdornment,
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "id"> & {
  id: string
  label: ReactNode
  error?: string
  /** Texto de apoio sob o campo, anunciado pelo leitor de tela. */
  description?: string
  /** Botão dentro do campo, à direita (como a lupa do CEP). */
  endAdornment?: ReactNode
}) {
  const input = (
    <Input
      id={id}
      aria-invalid={!!error}
      aria-describedby={
        description ? `${id}-error ${id}-description` : `${id}-error`
      }
      className={endAdornment ? "pr-9" : undefined}
      {...props}
    />
  )
  return (
    <Field className={cn(className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {endAdornment ? (
        <div className="relative">
          {input}
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            {endAdornment}
          </div>
        </div>
      ) : (
        input
      )}
      {description && (
        <FieldDescription id={`${id}-description`} aria-live="polite">
          {description}
        </FieldDescription>
      )}
      <FieldError
        id={`${id}-error`}
        errors={[error ? { message: error } : undefined]}
      />
    </Field>
  )
}
