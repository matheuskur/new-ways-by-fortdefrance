import assert from "node:assert/strict"
import { test } from "node:test"
import { registerHooks } from "node:module"
import { readFileSync } from "node:fs"
import {
  formatAnyPhone,
  formatCnpj,
  formatCpf,
  formatDateOnly,
  formatDocument,
  formatPhone,
  formatZipCode,
  maskAnyPhone,
  maskCnpj,
  maskCpf,
  maskPhone,
  maskZipCode,
} from "../lib/masks.ts"
import {
  isValidCnpj,
  isValidCpf,
  isValidMobilePhone,
  isValidPhone,
  normalizeCnpj,
} from "../lib/documents.ts"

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
  mergeCompanyRegistration,
  toCustomerForm,
  toCustomerPayload,
} = await import("../features/customers/schemas.ts")
const { minhaReceitaCompanySchema, toCompanyRegistration } =
  await import("../lib/minha-receita.ts")
const { customersUrl, readCustomersUrl } =
  await import("../app/(private)/clientes/_components/customers-url.ts")
resolver.deregister()

// Mesmos casos do backend (`backend-nestjs/test/unit/validation/cnpj.spec.ts`).
const validCnpjs = [
  "00000000000191",
  "23277143000140",
  "11222333000181",
  "12ABC34501DE35", // exemplo oficial da Receita (alfanumérico)
]
const invalidCnpjs = [
  "00000000000192",
  "00000000000181",
  "12ABC34501DE36",
  "11111111111111",
  "AAAAAAAAAAAAAA",
  "12abc34501de35",
  "12ABC34501DEAB",
  "0000000000019",
  "00.000.000/0001-91",
  "",
]

test("valida CNPJ numérico e alfanumérico pelos dígitos verificadores", () => {
  for (const cnpj of validCnpjs) assert.equal(isValidCnpj(cnpj), true, cnpj)
  for (const cnpj of invalidCnpjs) assert.equal(isValidCnpj(cnpj), false, cnpj)
  assert.equal(normalizeCnpj(" 12.abc.345/01de-35 "), "12ABC34501DE35")
})

test("aceita fixo ou celular com DDD válido para pessoa jurídica", () => {
  for (const phone of ["5121216600", "6134939002", "51996174061"])
    assert.equal(isValidPhone(phone), true, phone)
  for (const phone of [
    "5191216600",
    "2021216600",
    "5181234567",
    "519961740",
    "",
  ])
    assert.equal(isValidPhone(phone), false, phone)
})

test("mascara CNPJ alfanumérico e telefone fixo ou celular durante a digitação", () => {
  assert.equal(maskCnpj("12abc"), "12.ABC")
  assert.equal(maskCnpj("12abc345"), "12.ABC.345")
  assert.equal(maskCnpj("12abc34501de"), "12.ABC.345/01DE")
  // Os verificadores aceitam só dígitos.
  assert.equal(maskCnpj("12abc34501deX3"), "12.ABC.345/01DE-3")
  assert.equal(maskCnpj("12.ABC.345/01DE-35999"), "12.ABC.345/01DE-35")
  assert.equal(formatCnpj("00000000000191"), "00.000.000/0001-91")
  assert.equal(
    formatDocument("company", "12ABC34501DE35"),
    "12.ABC.345/01DE-35"
  )
  assert.equal(formatDocument("person", "52998224725"), "529.982.247-25")
  assert.equal(maskAnyPhone("5121216600"), "(51) 2121-6600")
  assert.equal(maskAnyPhone("51996174061"), "(51) 9 9617-4061")
  assert.equal(maskAnyPhone("512121"), "(51) 2121")
  assert.equal(formatAnyPhone("6134939002"), "(61) 3493-9002")
})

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
  document: "529.982.247-25",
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
  assert.deepEqual(paths({ ...person, document: "111.111.111-11" }), [
    "document",
  ])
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
    type: "person",
    name: "João da Silva",
    document: "52998224725",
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
    tradeName: null,
    stateRegistration: null,
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    createdBy: null,
    updatedBy: null,
  }
  const form = toCustomerForm(saved)
  assert.equal(form.type, "person")
  assert.equal(form.document, "529.982.247-25")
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

const companyForm = {
  ...emptyCustomerForm,
  type: "company",
  name: "Marisete de Oliveira Kur",
  document: "12.abc.345/01de-35",
  phone: "(51) 2121-6600",
  noAddress: true,
}

test("pessoa jurídica exige razão social, CNPJ e telefone; inscrição estadual opcional", () => {
  assert.deepEqual(paths(companyForm), [])
  assert.deepEqual(paths({ ...companyForm, document: "12.ABC.345/01DE-36" }), [
    "document",
  ])
  assert.deepEqual(paths({ ...companyForm, phone: "(51) 9121-6600" }), [
    "phone",
  ])
  assert.deepEqual(paths({ ...companyForm, name: "A" }), ["name"])
  assert.deepEqual(paths({ ...companyForm, stateRegistration: "1" }), [
    "stateRegistration",
  ])
  // Em branco é válida: a empresa é isenta.
  assert.deepEqual(paths({ ...companyForm, stateRegistration: "" }), [])
})

test("envia pessoa jurídica só com os campos do tipo, sem máscaras", () => {
  const payload = toCustomerPayload({
    ...companyForm,
    tradeName: " Fort de France ",
    stateRegistration: "0960123456",
    birthDate: "1990-01-01",
  })
  assert.deepEqual(payload, {
    type: "company",
    name: "Marisete de Oliveira Kur",
    document: "12ABC34501DE35",
    tradeName: "Fort de France",
    stateRegistration: "0960123456",
    phone: "5121216600",
    email: null,
    address: null,
  })
  // Em branco, vai como isenta.
  assert.equal(toCustomerPayload(companyForm).stateRegistration, "ISENTO")

  const form = toCustomerForm({
    id: "019a1234-5678-7000-8000-123456789001",
    ...payload,
    stateRegistration: "ISENTO",
    birthDate: null,
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    createdBy: null,
    updatedBy: null,
  })
  assert.equal(form.document, "12.ABC.345/01DE-35")
  assert.equal(form.phone, "(51) 2121-6600")
  // Isenta volta em branco ao formulário.
  assert.equal(form.stateRegistration, "")
})

// Respostas reais do Minha Receita (dados públicos), com o quadro de sócios vazio.
const fixture = (cnpj) =>
  JSON.parse(
    readFileSync(
      new URL(`./fixtures/minha-receita/${cnpj}.json`, import.meta.url),
      "utf8"
    )
  )
const parse = (raw) =>
  toCompanyRegistration(minhaReceitaCompanySchema.parse(raw))
const bancoDoBrasil = fixture("00000000000191")
const fortDeFrance = fixture("23277143000140")

test("Minha Receita: endereço completo, fixo, tipo de logradouro e número SN", () => {
  const company = parse(bancoDoBrasil)
  assert.equal(company.legalName, "BANCO DO BRASIL SA")
  assert.equal(company.tradeName, "DIRECAO GERAL")
  assert.equal(company.phone, "6134939002")
  assert.deepEqual(
    { ...company.address, complement: undefined },
    {
      zipCode: "70040912",
      street: "QUADRA SAUN QUADRA 5 BLOCO B TORRE I, II, III",
      number: null,
      withoutNumber: true,
      complement: undefined,
      district: "ASA NORTE",
      city: "BRASILIA",
      state: "DF",
    }
  )
  assert.ok(company.address.complement.length <= 200)
  assert.deepEqual(company.registrationStatus, {
    description: "ATIVA",
    date: "2005-11-03",
  })
})

test("Minha Receita: campos vazios viram nulos, e os sócios são descartados", () => {
  const company = parse({
    ...fortDeFrance,
    qsa: [{ nome_socio: "FULANO", cnpj_cpf_do_socio: "***123456**" }],
  })
  assert.equal(JSON.stringify(company).includes("FULANO"), false)
  assert.deepEqual(company.address, {
    zipCode: "92727200",
    street: null,
    number: null,
    withoutNumber: false,
    complement: null,
    district: "ALEGRIA",
    city: "GUAIBA",
    state: "RS",
  })
  assert.equal(company.phone, null)
  assert.equal(company.email, null)
  assert.equal(company.tradeName, "FORT DE FRANCE - SERVICOS AUTOMOTIVOS")
  const other = parse({
    ...fortDeFrance,
    nome_fantasia: "marisete de oliveira kur",
    numero: "1234",
    descricao_tipo_de_logradouro: "RUA",
    logradouro: "RUA SERGIO JUNGBLUT DIETERICH",
    ddd_telefone_1: "519",
    ddd_telefone_2: "51996174061",
    email: " CONTATO@EXEMPLO.COM ",
  })
  assert.equal(other.tradeName, null)
  assert.equal(other.phone, "51996174061")
  assert.equal(other.email, "contato@exemplo.com")
  assert.equal(other.address.number, "1234")
  assert.equal(other.address.street, "RUA SERGIO JUNGBLUT DIETERICH")
  assert.equal(parse({ ...fortDeFrance, numero: "KM 5" }).address.number, null)
})

test("dados da Receita preenchem só os campos vazios", () => {
  const company = parse(fortDeFrance)
  const typed = {
    ...companyForm,
    name: "Nome digitado",
    noAddress: false,
    address: { ...emptyCustomerForm.address, street: "Rua digitada" },
  }
  const merged = mergeCompanyRegistration(typed, company)
  assert.equal(merged.name, "Nome digitado")
  assert.equal(merged.tradeName, "FORT DE FRANCE - SERVICOS AUTOMOTIVOS")
  // O telefone digitado fica; a Receita não tem telefone.
  assert.equal(merged.phone, "(51) 2121-6600")
  assert.equal(merged.address.street, "Rua digitada")
  assert.equal(merged.address.zipCode, "92727-200")
  assert.equal(merged.address.city, "GUAIBA")
  assert.equal(merged.address.state, "RS")

  // Endereço marcado como Não informado ou no exterior não é tocado.
  const noAddress = { ...typed, noAddress: true }
  assert.deepEqual(
    mergeCompanyRegistration(noAddress, company).address,
    typed.address
  )
  assert.equal(mergeCompanyRegistration(noAddress, company).noAddress, true)

  // "SN" da Receita marca Sem número; número digitado ou Sem número marcado ficam.
  const empty = { ...typed, address: emptyCustomerForm.address }
  const bb = parse(bancoDoBrasil)
  assert.equal(mergeCompanyRegistration(empty, bb).address.withoutNumber, true)
  const withNumber = parse({ ...fortDeFrance, numero: "100" })
  assert.equal(
    mergeCompanyRegistration(empty, withNumber).address.number,
    "100"
  )
  const markedWithout = {
    ...empty,
    address: { ...empty.address, withoutNumber: true },
  }
  assert.equal(
    mergeCompanyRegistration(markedWithout, withNumber).address.number,
    ""
  )
})
