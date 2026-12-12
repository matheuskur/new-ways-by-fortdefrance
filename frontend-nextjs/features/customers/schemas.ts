import { z } from "zod"

import { apiContract, type ApiResponse } from "@/lib/api-contract"
import {
  BRAZILIAN_STATES,
  isValidCpf,
  isValidMobilePhone,
} from "@/lib/documents"
import { maskCpf, maskPhone, maskZipCode, onlyDigits } from "@/lib/masks"

// Respostas: CPF, celular e CEP chegam só com dígitos; a tela formata.

const authorSchema = z.object({ id: z.string(), name: z.string() }).nullable()
const stateSchema = z.enum(BRAZILIAN_STATES)

export const customerSummarySchema = z.object({
  id: z.uuidv7(),
  name: z.string().min(1),
  cpf: z.string().regex(/^\d{11}$/),
  phone: z.string().regex(/^\d{11}$/),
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
      birthDate: z.iso.date().nullable(),
      address: customerAddressSchema.nullable(),
      createdAt: z.iso.datetime(),
      updatedAt: z.iso.datetime(),
      createdBy: authorSchema,
      updatedBy: authorSchema,
    })
)
export type Customer = z.infer<typeof customerSchema>

/** Corpo do `409 CUSTOMER_CPF_TAKEN`, com o cliente que já usa o CPF. */
export const cpfTakenSchema = z.object({
  code: z.literal("CUSTOMER_CPF_TAKEN"),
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
    name: z
      .string()
      .trim()
      .min(3, "Informe o nome completo.")
      .max(200, "Use no máximo 200 caracteres."),
    cpf: z
      .string()
      .refine((value) => isValidCpf(onlyDigits(value)), "CPF inválido."),
    phone: z
      .string()
      .refine(
        (value) => isValidMobilePhone(onlyDigits(value)),
        "Informe um celular com DDD e 9 dígitos."
      ),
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
  name: "",
  cpf: "",
  phone: "",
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
  return {
    name: customer.name,
    cpf: maskCpf(customer.cpf),
    phone: maskPhone(customer.phone),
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

/** Corpo enviado à API: sem máscaras, com nulos onde o campo ficou vazio. */
export function toCustomerPayload(data: CustomerFormData) {
  return {
    name: data.name.trim(),
    cpf: onlyDigits(data.cpf),
    phone: onlyDigits(data.phone),
    email: data.email.trim() || null,
    birthDate: data.birthDate || null,
    address: data.noAddress ? null : toAddressPayload(data.address),
  }
}
