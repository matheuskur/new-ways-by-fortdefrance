import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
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
const { lookupCompany } = await import("../lib/minha-receita.ts")

const fortDeFrance = JSON.parse(
  readFileSync(
    new URL("./fixtures/minha-receita/23277143000140.json", import.meta.url),
    "utf8"
  )
)

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

/** Simula o Minha Receita e guarda as URLs consultadas. */
function minhaReceita(body, status = 200) {
  const urls = []
  globalThis.fetch = async (url) => {
    urls.push(String(url))
    return new Response(JSON.stringify(body), { status })
  }
  return urls
}

test("Minha Receita: devolve a empresa normalizada, numa única chamada", async () => {
  const urls = minhaReceita(fortDeFrance)
  const result = await lookupCompany("23277143000140")
  assert.equal(result.company.legalName, "MARISETE DE OLIVEIRA KUR")
  assert.deepEqual(urls, ["https://minhareceita.org/23277143000140"])
})

test("Minha Receita: não encontrado ou recusado devolve null; falha lança", async () => {
  minhaReceita({ message: "não encontrado" }, 404)
  assert.equal(await lookupCompany("11222333000181"), null)
  minhaReceita({ message: "inválido" }, 400)
  assert.equal(await lookupCompany("11222333000181"), null)
  minhaReceita({}, 503)
  await assert.rejects(lookupCompany("23277143000140"))
  minhaReceita({ cnpj: 1 })
  await assert.rejects(lookupCompany("23277143000140"))
})

test("Minha Receita: não consulta CNPJ fora do formato", async () => {
  const urls = minhaReceita(fortDeFrance)
  await assert.rejects(lookupCompany("23.277.143/0001-40"))
  await assert.rejects(lookupCompany("12abc34501de35"))
  assert.deepEqual(urls, [])
})
