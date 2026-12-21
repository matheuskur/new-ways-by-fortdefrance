import { z } from "zod"

import { apiContract, type ApiResponse } from "@/lib/api-contract"
import type { CompanyRegistration } from "@/lib/minha-receita"
import {
  BRAZILIAN_STATES,
  isValidCnpj,
  isValidCpf,
  isValidMobilePhone,
  isValidPhone,
  normalizeCnpj,
} from "@/lib/documents"
import {
  maskAnyPhone,
  maskCnpj,
  maskCpf,
  maskPhone,
  maskZipCode,
  onlyDigits,
} from "@/lib/masks"

// Respostas: CPF, telefone, CEP e inscrição estadual chegam só com dígitos, e o
// CNPJ só com letras maiúsculas e dígitos; a tela formata.

const authorSchema = z.object({ id: z.string(), name: z.string() }).nullable()
const stateSchema = z.enum(BRAZILIAN_STATES)

export const customerTypeSchema = z.enum(["person", "company"])
export type CustomerType = z.infer<typeof customerTypeSchema>

export const customerSummarySchema = z.object({
  id: z.uuidv7(),
  type: customerTypeSchema,
  /** Nome da pessoa ou razão social. */
  name: z.string().min(1),
  /** Nome fantasia (pessoa jurídica). */
  tradeName: z.string().nullable(),
  /** CPF (11 dígitos) ou CNPJ (12 letras maiúsculas ou dígitos e 2 dígitos). */
  document: z.string().regex(/^(\d{11}|[A-Z0-9]{12}\d{2})$/),
  /** Celular (11 dígitos) ou, na pessoa jurídica, também fixo (10). */
  phone: z.string().regex(/^\d{10,11}$/),
  email: z.string().nullable(),
  city: z.string().nullable(),
  /** UF no Brasil; estado livre no exterior. */
  state: z.string().nullable(),
  /** País do endereço no exterior; nulo no Brasil ou sem endereço. */
  country: z.string().nullable(),
})
export type CustomerSummary = z.infer<typeof customerSummarySchema>

export const customerListSchema = apiContract<
  ApiResponse<"/customers", "get">
>()(
  z.object({
    customers: z.array(customerSummarySchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().nonnegative(),
    pageSize: z.number().int().positive(),
  })
)
export type CustomerList = z.infer<typeof customerListSchema>

/** `country` nulo indica o Brasil, com CEP, bairro e UF preenchidos. */
const customerAddressSchema = z.object({
  zipCode: z.string().nullable(),
  street: z.string(),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  district: z.string().nullable(),
  city: z.string(),
  state: z.string().nullable(),
  country: z.string().nullable(),
})

export const customerSchema = apiContract<
  ApiResponse<"/customers/{id}", "get">
>()(
  customerSummarySchema
    .omit({ city: true, state: true, country: true })
    .extend({
      /** Inscrição estadual (dígitos ou `ISENTO`); nula na pessoa física. */
      stateRegistration: z.string().nullable(),
      birthDate: z.iso.date().nullable(),
      address: customerAddressSchema.nullable(),
      createdAt: z.iso.datetime(),
      updatedAt: z.iso.datetime(),
      createdBy: authorSchema,
      updatedBy: authorSchema,
    })
)
export type Customer = z.infer<typeof customerSchema>

/** Corpo do `409 CUSTOMER_DOCUMENT_TAKEN`, com o cliente que já usa o CPF ou CNPJ. */
export const documentTakenSchema = z.object({
  code: z.literal("CUSTOMER_DOCUMENT_TAKEN"),
  customerId: z.uuidv7().nullable(),
})

// Formulário: os campos guardam o texto com máscara; o envio tira a pontuação.

const required = (message: string) => z.string().trim().min(1, message)

/** Data no fuso do Brasil, para o limite de "hoje" da data de nascimento. */
function todayInBrazil() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date())
}

export const customerFormSchema = z
  .object({
    /** Pessoa física ou jurídica; não muda na edição. */
    type: customerTypeSchema,
    /** Nome completo (pessoa física) ou razão social (jurídica). */
    name: z.string().trim().max(200, "Use no máximo 200 caracteres."),
    /** CPF ou CNPJ com máscara. */
    document: z.string(),
    /** Celular (pessoa física) ou fixo e celular (jurídica). */
    phone: z.string(),
    tradeName: z.string().trim().max(200, "Use no máximo 200 caracteres."),
    /** Só dígitos; em branco, a empresa é isenta (`ISENTO`). */
    stateRegistration: z.string(),
    email: z.union([
      z.literal(""),
      z.email("E-mail inválido.").max(254, "E-mail muito longo."),
    ]),
    birthDate: z
      .string()
      .refine(
        (value) =>
          !value || (value >= "1900-01-01" && value <= todayInBrazil()),
        "A data de nascimento deve estar entre 1900 e hoje."
      ),
    /** "Não informado": cadastra sem endereço. Sem ela, o endereço é obrigatório. */
    noAddress: z.boolean(),
    address: z.object({
      /** "Estrangeiro": endereço no exterior, com país e sem consulta de CEP. */
      foreign: z.boolean(),
      country: z.string(),
      zipCode: z.string(),
      /**
       * CEP (só dígitos) cujo endereço veio do ViaCEP. Enquanto o CEP do campo
       * for este, Cidade e UF ficam travados; vazio quando não houve consulta.
       */
      lookedUpZipCode: z.string(),
      street: z.string(),
      number: z.string(),
      withoutNumber: z.boolean(),
      complement: z.string().max(200, "Use no máximo 200 caracteres."),
      district: z.string(),
      city: z.string(),
      state: z.string(),
    }),
  })
  .superRefine((data, context) => {
    const issue = (path: string, message: string) =>
      context.addIssue({ code: "custom", message, path: [path] })
    if (data.type === "person") {
      if (data.name.length < 3) issue("name", "Informe o nome completo.")
      if (!isValidCpf(onlyDigits(data.document)))
        issue("document", "CPF inválido.")
      if (!isValidMobilePhone(onlyDigits(data.phone)))
        issue("phone", "Informe um celular com DDD e 9 dígitos.")
    } else {
      if (data.name.length < 2) issue("name", "Informe a razão social.")
      if (!isValidCnpj(normalizeCnpj(data.document)))
        issue("document", "CNPJ inválido.")
      if (!isValidPhone(onlyDigits(data.phone)))
        issue("phone", "Informe um telefone com DDD: fixo ou celular.")
      const registration = onlyDigits(data.stateRegistration)
      if (
        data.stateRegistration.trim() &&
        (registration.length < 2 || registration.length > 14)
      )
        issue(
          "stateRegistration",
          "Informe de 2 a 14 dígitos ou deixe em branco se for isenta."
        )
    }
  })
  .superRefine(({ noAddress, address }, context) => {
    // Endereço é tudo ou nada: sem ele, os campos não são validados.
    if (noAddress) return
    const shared = {
      street: required("Informe o logradouro.").max(
        200,
        "Use no máximo 200 caracteres."
      ),
      number: address.withoutNumber
        ? z.string()
        : z
            .string()
            .regex(/^\d{1,10}$/, "Informe o número ou marque Sem número."),
      city: required("Informe a cidade.").max(
        120,
        "Use no máximo 120 caracteres."
      ),
    }
    const fields = address.foreign
      ? z.object({
          ...shared,
          country: required("Informe o país.").max(
            80,
            "Use no máximo 80 caracteres."
          ),
          zipCode: z.string().trim().max(20, "Use no máximo 20 caracteres."),
          district: z.string().trim().max(120, "Use no máximo 120 caracteres."),
          state: z.string().trim().max(120, "Use no máximo 120 caracteres."),
        })
      : z.object({
          ...shared,
          zipCode: z
            .string()
            .refine(
              (value) => /^\d{8}$/.test(onlyDigits(value)),
              "CEP inválido."
            ),
          district: required("Informe o bairro.").max(
            120,
            "Use no máximo 120 caracteres."
          ),
          state: stateSchema,
        })
    const result = fields.safeParse(address)
    if (result.success) return
    for (const issue of result.error.issues)
      context.addIssue({
        code: "custom",
        message:
          issue.code === "invalid_value" ? "Selecione a UF." : issue.message,
        path: ["address", ...issue.path],
      })
  })
export type CustomerFormData = z.infer<typeof customerFormSchema>

export const emptyCustomerForm: CustomerFormData = {
  type: "person",
  name: "",
  document: "",
  phone: "",
  tradeName: "",
  stateRegistration: "",
  email: "",
  birthDate: "",
  noAddress: false,
  address: {
    foreign: false,
    country: "",
    zipCode: "",
    lookedUpZipCode: "",
    street: "",
    number: "",
    withoutNumber: false,
    complement: "",
    district: "",
    city: "",
    state: "",
  },
}

/** Valores do formulário a partir do cliente salvo, com as máscaras aplicadas. */
export function toCustomerForm(customer: Customer): CustomerFormData {
  const { address } = customer
  const foreign = address?.country != null
  const company = customer.type === "company"
  return {
    type: customer.type,
    name: customer.name,
    document: company
      ? maskCnpj(customer.document)
      : maskCpf(customer.document),
    phone: company ? maskAnyPhone(customer.phone) : maskPhone(customer.phone),
    tradeName: customer.tradeName ?? "",
    // Isenta aparece em branco, como foi cadastrada.
    stateRegistration:
      customer.stateRegistration === "ISENTO"
        ? ""
        : (customer.stateRegistration ?? ""),
    email: customer.email ?? "",
    birthDate: customer.birthDate ?? "",
    noAddress: address === null,
    address: address
      ? {
          foreign,
          country: address.country ?? "",
          zipCode: foreign
            ? (address.zipCode ?? "")
            : maskZipCode(address.zipCode ?? ""),
          lookedUpZipCode: "",
          street: address.street,
          number: address.number ?? "",
          withoutNumber: address.number === null,
          complement: address.complement ?? "",
          district: address.district ?? "",
          city: address.city,
          state: address.state ?? "",
        }
      : emptyCustomerForm.address,
  }
}

/** Endereço enviado à API: no exterior, campos opcionais vazios viram `null`. */
function toAddressPayload(address: CustomerFormData["address"]) {
  const shared = {
    street: address.street.trim(),
    number: address.withoutNumber ? null : address.number,
    complement: address.complement.trim() || null,
    city: address.city.trim(),
  }
  if (address.foreign)
    return {
      ...shared,
      country: address.country.trim(),
      zipCode: address.zipCode.trim() || null,
      district: address.district.trim() || null,
      state: address.state.trim() || null,
    }
  return {
    ...shared,
    country: null,
    zipCode: onlyDigits(address.zipCode),
    district: address.district.trim(),
    state: stateSchema.parse(address.state),
  }
}

/**
 * Corpo enviado à API: sem máscaras (CPF, telefone e inscrição estadual só com
 * dígitos; CNPJ só com letras maiúsculas e dígitos), com nulos onde o campo
 * ficou vazio e só os campos do tipo.
 */
export function toCustomerPayload(data: CustomerFormData) {
  const shared = {
    name: data.name.trim(),
    phone: onlyDigits(data.phone),
    email: data.email.trim() || null,
    address: data.noAddress ? null : toAddressPayload(data.address),
  }
  if (data.type === "person")
    return {
      ...shared,
      type: "person" as const,
      document: onlyDigits(data.document),
      birthDate: data.birthDate || null,
    }
  return {
    ...shared,
    type: "company" as const,
    document: normalizeCnpj(data.document),
    tradeName: data.tradeName.trim() || null,
    stateRegistration: onlyDigits(data.stateRegistration) || "ISENTO",
  }
}

/** Campos do formulário que a consulta do CNPJ pode preencher. */
export type CompanyFormField =
  | "name"
  | "tradeName"
  | "phone"
  | "email"
  | "address.zipCode"
  | "address.street"
  | "address.number"
  | "address.complement"
  | "address.district"
  | "address.city"
  | "address.state"

/**
 * Valores da consulta do CNPJ para o formulário, já com as máscaras. Só os que
 * vieram da Receita; o endereço só no Brasil e com CEP.
 */
export function companyFormValues(company: CompanyRegistration) {
  const values: Partial<Record<CompanyFormField, string>> = {
    name: company.legalName,
  }
  if (company.tradeName) values.tradeName = company.tradeName
  if (company.phone) values.phone = maskAnyPhone(company.phone)
  if (company.email) values.email = company.email
  const { address } = company
  if (address.zipCode) {
    values["address.zipCode"] = maskZipCode(address.zipCode)
    for (const field of [
      "street",
      "number",
      "complement",
      "district",
      "city",
      "state",
    ] as const) {
      const value = address[field]
      if (value) values[`address.${field}`] = value
    }
  }
  return values
}

/**
 * Aplica os dados da Receita ao formulário, só nos campos vazios: o que foi
 * digitado não é sobrescrito. Não mexe num endereço marcado como Não
 * informado ou no exterior, nem no número com Sem número marcado.
 */
export function mergeCompanyRegistration(
  data: CustomerFormData,
  company: CompanyRegistration
): CustomerFormData {
  const values = companyFormValues(company)
  const touchAddress =
    Boolean(values["address.zipCode"]) &&
    !data.noAddress &&
    !data.address.foreign
  const fill = (current: string, next: string | undefined) =>
    next !== undefined && !current.trim() ? next : current
  const address = { ...data.address }
  if (touchAddress) {
    address.zipCode = fill(address.zipCode, values["address.zipCode"])
    address.street = fill(address.street, values["address.street"])
    address.complement = fill(address.complement, values["address.complement"])
    address.district = fill(address.district, values["address.district"])
    address.city = fill(address.city, values["address.city"])
    address.state = fill(address.state, values["address.state"])
    if (!address.withoutNumber && !address.number.trim()) {
      if (values["address.number"]) address.number = values["address.number"]
      else if (company.address.withoutNumber) address.withoutNumber = true
    }
  }
  return {
    ...data,
    name: fill(data.name, values.name),
    tradeName: fill(data.tradeName, values.tradeName),
    phone: fill(data.phone, values.phone),
    email: fill(data.email, values.email),
    address,
  }
}
