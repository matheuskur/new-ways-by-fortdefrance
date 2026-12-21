"use client"

import { useEffect, useState, type ComponentProps, type ReactNode } from "react"
import { Controller, type UseFormReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { CircleAlert, IdCard, Landmark, MapPin, Search } from "lucide-react"
import { cn } from "cn"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { AnimatedHeight } from "@/components/ui/animated-height"
import { Badge } from "@/components/ui/badge"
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
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs"
import { BRAZILIAN_STATES, normalizeCnpj } from "@/lib/documents"
import {
  formatDateOnly,
  maskAnyPhone,
  maskCnpj,
  maskCpf,
  maskPhone,
  maskZipCode,
  onlyDigits,
} from "@/lib/masks"
import type { CnpjLookup } from "@/lib/minha-receita"
import { useCnpjAutofillPreference } from "../hooks/use-cnpj-autofill-preference"
import { useCnpjLookup } from "../hooks/use-cnpj-lookup"
import { useZipCodeLookup } from "../hooks/use-zip-code-lookup"
import {
  customerFormSchema,
  emptyCustomerForm,
  type CustomerFormData,
  type CustomerType,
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

/** Campos que só valem num dos tipos e são limpos ao trocar o tipo. */
const TYPE_FIELDS = [
  "document",
  "tradeName",
  "stateRegistration",
  "birthDate",
] as const

/**
 * Campos do cliente em duas seções, usados no modal de cadastro e edição. O
 * botão de envio fica no rodapé do modal, ligado pelo atributo `form`. O tipo
 * (pessoa física ou jurídica) é escolhido no canto da seção Dados e não muda
 * na edição (`typeLocked`). No cadastro de pessoa jurídica, a chave
 * "Preencher pelo CNPJ" consulta o Minha Receita ao sair do CNPJ.
 */
export function CustomerForm({
  id,
  form,
  pending,
  userId,
  typeLocked,
  headingLevel = "h2",
  onSubmit,
  onDocumentTaken,
}: {
  id: string
  form: UseFormReturn<CustomerFormData>
  pending: boolean
  /** Separa a preferência da chave "Preencher pelo CNPJ" por usuário. */
  userId: string
  /** Edição: o tipo aparece, mas não muda. */
  typeLocked: boolean
  headingLevel?: "h2" | "h3"
  onSubmit: (values: CustomerFormData) => void
  /** O CNPJ consultado já é cliente da empresa. */
  onDocumentTaken: (customerId: string) => void
}) {
  const { errors } = form.formState
  const type = form.watch("type")
  const company = type === "company"
  const document = form.watch("document")
  const [autofill, setAutofill] = useCnpjAutofillPreference(userId)
  const cnpjLookup = useCnpjLookup(form, onDocumentTaken)
  const lookupActive = company && !typeLocked && autofill
  // O resumo vale enquanto o CNPJ do campo for o consultado.
  const lookup =
    lookupActive &&
    cnpjLookup.result &&
    normalizeCnpj(document) === cnpjLookup.result.company.cnpj
      ? cnpjLookup.result
      : null
  const [pendingType, setPendingType] = useState<CustomerType | null>(null)

  function applyType(next: CustomerType) {
    form.setValue("type", next, { shouldDirty: true })
    for (const name of TYPE_FIELDS)
      form.setValue(name, "", { shouldDirty: true })
    form.clearErrors([...TYPE_FIELDS, "name", "phone"])
    cnpjLookup.reset()
  }

  function requestType(next: CustomerType) {
    if (next === type || typeLocked) return
    const values = form.getValues()
    const filled = TYPE_FIELDS.some((name) => values[name].trim())
    if (filled) setPendingType(next)
    else applyType(next)
  }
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
      className="grid gap-4 lg:grid-cols-[6fr_7fr]"
      onSubmit={form.handleSubmit(onSubmit)}
    >
      <fieldset disabled={pending} className="contents">
        <SectionCard
          icon={IdCard}
          title="Dados"
          description={
            company
              ? "Razão social, CNPJ e telefone são obrigatórios."
              : "Nome, CPF e celular são obrigatórios."
          }
          headingLevel={headingLevel}
          // O seletor fica sempre ao lado do título; quem quebra linha é a descrição.
          actionInline
          action={
            <Tabs
              value={type}
              onValueChange={(next) => requestType(next as CustomerType)}
            >
              {/* Variante em pílula, diferente das abas sublinhadas do cabeçalho. */}
              <TabsList variant="default" aria-label="Tipo de cliente">
                {(
                  [
                    ["person", "Física"],
                    ["company", "Jurídica"],
                  ] as const
                ).map(([value, label]) => (
                  <TabsTab
                    key={value}
                    value={value}
                    size="sm"
                    className="my-0"
                    disabled={typeLocked && value !== type}
                  >
                    {label}
                  </TabsTab>
                ))}
              </TabsList>
            </Tabs>
          }
        >
          {/*
            A altura acompanha a troca de tipo, e os campos do novo tipo entram
            com fade (nova chave). A margem negativa com o padding evita que o
            overflow-hidden da animação corte o anel de foco dos campos.
          */}
          <AnimatedHeight className="-m-1">
            <div
              key={type}
              className="grid animate-in gap-4 p-1 duration-300 ease-out fade-in-0 motion-reduce:animate-none"
            >
              {company && !typeLocked && (
                // No corpo, logo abaixo do subtítulo, como Não informado no endereço.
                <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
                  <Switch
                    checked={autofill}
                    onCheckedChange={(checked) => {
                      setAutofill(checked)
                      if (checked) void cnpjLookup.lookup()
                      else cnpjLookup.reset()
                    }}
                  />
                  Preencher pelo CNPJ
                </label>
              )}
              {company ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Controller
                    control={form.control}
                    name="document"
                    render={({
                      field: { onChange, onBlur, ...rest },
                      fieldState,
                    }) => (
                      <TextField
                        {...rest}
                        id={field("document")}
                        label={
                          <span className="flex items-center gap-2">
                            CNPJ
                            {lookup && (
                              <RegistrationStatusBadge lookup={lookup} />
                            )}
                          </span>
                        }
                        error={fieldState.error?.message}
                        description={
                          lookupActive
                            ? cnpjLookup.pending
                              ? "Consultando a Receita…"
                              : (cnpjLookup.notice ?? undefined)
                            : undefined
                        }
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        placeholder="00.000.000/0000-00"
                        onChange={(event) =>
                          onChange(maskCnpj(event.target.value))
                        }
                        onBlur={() => {
                          onBlur()
                          if (lookupActive) void cnpjLookup.lookup()
                        }}
                      />
                    )}
                  />
                  <Controller
                    control={form.control}
                    name="stateRegistration"
                    render={({ field: { onChange, ...rest }, fieldState }) => (
                      <TextField
                        {...rest}
                        id={field("state-registration")}
                        label="Inscrição estadual"
                        error={fieldState.error?.message}
                        // Em branco, a empresa é gravada como isenta.
                        description={
                          rest.value ? undefined : "Em branco: isenta."
                        }
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="ISENTO"
                        onChange={(event) =>
                          onChange(onlyDigits(event.target.value).slice(0, 14))
                        }
                      />
                    )}
                  />
                  <TextField
                    className="sm:col-span-2"
                    id={field("name")}
                    label="Razão social"
                    error={errors.name?.message}
                    autoComplete="organization"
                    placeholder="Ex.: Auto Peças Silva Ltda"
                    {...form.register("name")}
                  />
                  <TextField
                    className="sm:col-span-2"
                    id={field("trade-name")}
                    label="Nome fantasia (opcional)"
                    error={errors.tradeName?.message}
                    {...form.register("tradeName")}
                  />
                  <Controller
                    control={form.control}
                    name="phone"
                    render={({ field: { onChange, ...rest }, fieldState }) => (
                      <TextField
                        {...rest}
                        id={field("phone")}
                        label="Telefone"
                        error={fieldState.error?.message}
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        placeholder="(51) 2121-6600"
                        onChange={(event) =>
                          onChange(maskAnyPhone(event.target.value))
                        }
                      />
                    )}
                  />
                  <TextField
                    id={field("email")}
                    label="E-mail (opcional)"
                    error={errors.email?.message}
                    type="email"
                    autoComplete="email"
                    placeholder="contato@empresa.com"
                    {...form.register("email")}
                  />
                  {lookup && (
                    <ReceitaDetails className="sm:col-span-2" lookup={lookup} />
                  )}
                </div>
              ) : (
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
                    name="document"
                    render={({ field: { onChange, ...rest }, fieldState }) => (
                      <TextField
                        {...rest}
                        id={field("document")}
                        label="CPF"
                        error={fieldState.error?.message}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="000.000.000-00"
                        onChange={(event) =>
                          onChange(maskCpf(event.target.value))
                        }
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
                        onChange={(event) =>
                          onChange(maskPhone(event.target.value))
                        }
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
              )}
            </div>
          </AnimatedHeight>
          <ConfirmDialog
            open={pendingType !== null}
            icon={CircleAlert}
            tone="warning"
            title={
              pendingType === "company"
                ? "Mudar para pessoa jurídica?"
                : "Mudar para pessoa física?"
            }
            description="O documento, a data de nascimento, o nome fantasia e a inscrição estadual preenchidos serão apagados, porque não valem no outro tipo. Nome, contato e endereço são mantidos."
            confirmLabel="Mudar o tipo"
            cancelLabel="Manter"
            onCancel={() => setPendingType(null)}
            onConfirm={() => {
              if (pendingType) applyType(pendingType)
              setPendingType(null)
            }}
          />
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

/** Situação cadastral na Receita, ao lado do rótulo do CNPJ consultado. */
function RegistrationStatusBadge({
  lookup: { company },
}: {
  lookup: CnpjLookup
}) {
  const { description, date } = company.registrationStatus
  const active = description === "ATIVA"
  return (
    <Badge
      // Menor que a linha do rótulo, para não empurrar o campo para baixo e
      // manter o CNPJ alinhado à inscrição estadual.
      className={cn(
        "h-4 rounded px-1.5 py-0 text-[0.625rem] leading-none",
        active
          ? "border-emerald-600/20 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
          : "border-amber-600/25 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      )}
    >
      <span className="sr-only">Situação na Receita: </span>
      {description ?? "Situação não informada"}
      {!active && date ? ` desde ${formatDateOnly(date)}` : ""}
    </Badge>
  )
}

/**
 * Demais dados da consulta do CNPJ, no fim da seção: aviso de empresa não
 * ativa, natureza jurídica e atividade principal.
 */
function ReceitaDetails({
  lookup: { company },
  className,
}: {
  lookup: CnpjLookup
  className?: string
}) {
  const active = company.registrationStatus.description === "ATIVA"
  return (
    <div
      className={cn(
        "grid gap-2 rounded-md border bg-muted/40 p-3 text-sm",
        className
      )}
      aria-live="polite"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Landmark className="size-3.5" aria-hidden="true" />
        Dados da Receita Federal
      </p>
      {!active && (
        <p className="text-amber-700 dark:text-amber-400">
          A empresa não está ativa na Receita. Confira antes de cadastrar.
        </p>
      )}
      <dl className="grid gap-1">
        {company.legalNature && (
          <div>
            <dt className="sr-only">Natureza jurídica</dt>
            <dd>{company.legalNature}</dd>
          </div>
        )}
        {company.mainActivity && (
          <div>
            <dt className="sr-only">Atividade principal</dt>
            <dd className="text-muted-foreground">{company.mainActivity}</dd>
          </div>
        )}
      </dl>
      <p className="text-xs text-muted-foreground">
        Campos já preenchidos não foram alterados.
      </p>
    </div>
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
