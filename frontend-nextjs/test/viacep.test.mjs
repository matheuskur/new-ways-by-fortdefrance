import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { registerHooks } from "node:module"

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/"))
      return nextResolve(
        new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href,
        context
      )
    return nextResolve(specifier, context)
  },
})
const { lookupZipCode } = await import("../lib/viacep.ts")

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})
/** Simula o ViaCEP e guarda as URLs consultadas. */
function viaCep(body, status = 200) {
  const urls = []
  globalThis.fetch = async (url) => {
    urls.push(String(url))
    return new Response(JSON.stringify(body), { status })
  }
  return urls
}

test("ViaCEP: devolve logradouro, bairro, cidade e UF do CEP", async () => {
  const urls = viaCep({
    cep: "90010-000",
    logradouro: "Rua dos Andradas",
    bairro: "Centro Histórico",
    localidade: "Porto Alegre",
    uf: "RS",
    ibge: "4314902",
  })
  assert.deepEqual(await lookupZipCode("90010000"), {
    street: "Rua dos Andradas",
    district: "Centro Histórico",
    city: "Porto Alegre",
    state: "RS",
  })
  assert.deepEqual(urls, ["https://viacep.com.br/ws/90010000/json/"])
})

test("ViaCEP: CEP inexistente devolve null; resposta estranha ou erro lançam", async () => {
  viaCep({ erro: true })
  assert.equal(await lookupZipCode("99999999"), null)
  viaCep({ erro: "true" })
  assert.equal(await lookupZipCode("99999999"), null)
  viaCep({ localidade: "X", uf: "ZZ", logradouro: "", bairro: "" })
  await assert.rejects(lookupZipCode("90010000"))
  viaCep({}, 500)
  await assert.rejects(lookupZipCode("90010000"))
})

test("ViaCEP: não consulta CEP que não tenha 8 dígitos", async () => {
  const urls = viaCep({})
  await assert.rejects(lookupZipCode("9001000"))
  await assert.rejects(lookupZipCode("90010-000"))
  assert.deepEqual(urls, [])
})
