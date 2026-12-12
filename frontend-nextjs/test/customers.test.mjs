import assert from "node:assert/strict"
import { test } from "node:test"
import { registerHooks } from "node:module"
import {
  formatCpf,
  formatDateOnly,
  formatPhone,
  formatZipCode,
  maskCpf,
  maskPhone,
  maskZipCode,
} from "../lib/masks.ts"
import { isValidCpf, isValidMobilePhone } from "../lib/documents.ts"

const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/"))
      return nextResolve(
        new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href,
        context
      )
    return nextResolve(specifier, context)
  },
})
const {
  customerFormSchema,
  emptyCustomerForm,
  toCustomerForm,
  toCustomerPayload,
} = await import("../features/customers/schemas.ts")
const { customersUrl, readCustomersUrl } =
  await import("../app/(private)/clientes/_components/customers-url.ts")
resolver.deregister()

// Mesmos casos do backend (`backend-nestjs/test/unit/validation/cpf.spec.ts`).
const validCpfs = ["52998224725", "11144477735", "39053344705", "00000000191"]
const invalidCpfs = [
  "52998224724",
  "52998224715",
  "11111111111",
  "00000000000",
  "5299822472",
  "529982247250",
  "529.982.247-25",
  "",
]

test("valida CPF pelos dígitos verificadores e recusa sequências repetidas", () => {
  for (const cpf of validCpfs) assert.equal(isValidCpf(cpf), true, cpf)
  for (const cpf of invalidCpfs) assert.equal(isValidCpf(cpf), false, cpf)
})

test("aceita só celular brasileiro com DDD válido e 9 na frente", () => {
  assert.equal(isValidMobilePhone("51996174061"), true)
  for (const phone of [
    "5133334444",
    "20996174061",
    "51896174061",
    "5199617406",
  ])
    assert.equal(isValidMobilePhone(phone), false, phone)
})

test("aplica as máscaras durante a digitação e formata os valores gravados", () => {
  assert.equal(maskCpf("529"), "529")
  assert.equal(maskCpf("5299"), "529.9")
  assert.equal(maskCpf("5299822472"), "529.982.247-2")
  assert.equal(maskCpf("529.982.247-25999"), "529.982.247-25")
  assert.equal(maskPhone("5"), "(5")
  assert.equal(maskPhone("519"), "(51) 9")
  assert.equal(maskPhone("519961"), "(51) 9 961")
  assert.equal(maskPhone("51996174061"), "(51) 9 9617-4061")
  assert.equal(maskZipCode("900100"), "90010-0")
  assert.equal(formatCpf("52998224725"), "529.982.247-25")
  assert.equal(formatPhone("51996174061"), "(51) 9 9617-4061")
  assert.equal(formatZipCode("90010000"), "90010-000")
  assert.equal(formatDateOnly("1990-05-20"), "20/05/1990")
})

const filled = {
  ...emptyCustomerForm,
  name: "João da Silva",
  cpf: "529.982.247-25",
  phone: "(51) 9 9617-4061",
}
const address = {
  ...emptyCustomerForm.address,
  zipCode: "90010-000",
  street: "Rua dos Andradas",
  number: "",
  withoutNumber: true,
  complement: "",
  district: "Centro Histórico",
  city: "Porto Alegre",
  state: "RS",
}
const paths = (data) => {
  const result = customerFormSchema.safeParse(data)
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."))
}

test("formulário exige nome, CPF e celular válidos; e-mail e nascimento são opcionais", () => {
  // Só os dados pessoais: o endereço fica como Não informado.
  const person = { ...filled, noAddress: true }
  assert.deepEqual(paths(person), [])
  assert.deepEqual(paths({ ...person, cpf: "111.111.111-11" }), ["cpf"])
  assert.deepEqual(paths({ ...person, phone: "(51) 3333-4444" }), ["phone"])
  assert.deepEqual(paths({ ...person, email: "sem-arroba" }), ["email"])
  assert.deepEqual(paths({ ...person, birthDate: "1899-12-31" }), ["birthDate"])
  assert.deepEqual(paths({ ...person, name: "Jo" }), ["name"])
})

test("endereço é obrigatório, salvo com Não informado; o número pode faltar com Sem número", () => {
  // O formulário vazio exige endereço; Não informado dispensa os campos.
  assert.ok(paths(filled).includes("address.zipCode"))
  assert.deepEqual(paths({ ...filled, noAddress: true }), [])
  assert.deepEqual(paths({ ...filled, address }), [])
  assert.deepEqual(
    paths({ ...filled, address: { ...address, withoutNumber: false } }),
    ["address.number"]
  )
  assert.deepEqual(
    paths({ ...filled, address: { ...address, zipCode: "9001", state: "" } }),
    ["address.zipCode", "address.state"]
  )
})

const foreign = {
  ...emptyCustomerForm.address,
  foreign: true,
  country: " Portugal ",
  street: "Rua Augusta",
  number: "100",
  city: "Lisboa",
}

test("estrangeiro exige país e deixa CEP, bairro e estado livres e opcionais", () => {
  assert.deepEqual(paths({ ...filled, address: foreign }), [])
  assert.deepEqual(
    paths({ ...filled, address: { ...foreign, zipCode: "SW1A 1AA" } }),
    []
  )
  assert.deepEqual(
    paths({ ...filled, address: { ...foreign, country: " " } }),
    ["address.country"]
  )
  assert.deepEqual(toCustomerPayload({ ...filled, address: foreign }).address, {
    street: "Rua Augusta",
    number: "100",
    complement: null,
    city: "Lisboa",
    country: "Portugal",
    zipCode: null,
    district: null,
    state: null,
  })
})

test("envia sem máscaras e com nulos; lê o cliente salvo com as máscaras", () => {
  const payload = toCustomerPayload({ ...filled, address })
  assert.deepEqual(payload, {
    name: "João da Silva",
    cpf: "52998224725",
    phone: "51996174061",
    email: null,
    birthDate: null,
    address: {
      zipCode: "90010000",
      street: "Rua dos Andradas",
      number: null,
      complement: null,
      district: "Centro Histórico",
      city: "Porto Alegre",
      state: "RS",
      country: null,
    },
  })
  assert.equal(toCustomerPayload({ ...filled, noAddress: true }).address, null)

  const saved = {
    id: "019a1234-5678-7000-8000-123456789001",
    ...payload,
    name: "JOÃO DA SILVA",
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    createdBy: null,
    updatedBy: null,
  }
  const form = toCustomerForm(saved)
  assert.equal(form.cpf, "529.982.247-25")
  assert.equal(form.phone, "(51) 9 9617-4061")
  assert.equal(form.noAddress, false)
  assert.equal(form.address.foreign, false)
  assert.equal(form.address.zipCode, "90010-000")
  assert.equal(form.address.withoutNumber, true)
  // Na edição, Cidade e UF começam liberados: não houve consulta ao ViaCEP.
  assert.equal(form.address.lookedUpZipCode, "")
  assert.equal(toCustomerForm({ ...saved, address: null }).noAddress, true)

  const abroad = toCustomerForm({
    ...saved,
    address: {
      ...payload.address,
      country: "Portugal",
      zipCode: "1100-053",
      state: null,
      district: null,
    },
  })
  assert.equal(abroad.address.foreign, true)
  assert.equal(abroad.address.country, "Portugal")
  // Código postal estrangeiro fica como foi salvo, sem a máscara de CEP.
  assert.equal(abroad.address.zipCode, "1100-053")
})

test("busca, página e cliente aberto ficam na URL da tela Buscar", () => {
  assert.equal(customersUrl({}), "/clientes")
  assert.equal(
    customersUrl({ search: "joão", page: 2 }),
    "/clientes?busca=jo%C3%A3o&pagina=3"
  )
  assert.deepEqual(
    readCustomersUrl(new URLSearchParams("busca=+joão+&pagina=3&cliente=abc")),
    { search: "joão", page: 2, customer: "abc" }
  )
  for (const page of ["0", "-1", "abc", "1.5", ""])
    assert.equal(
      readCustomersUrl(new URLSearchParams({ pagina: page })).page,
      0
    )
})
