import assert from "node:assert/strict"
import { test } from "node:test"
import { registerHooks } from "node:module"

// Os imports relativos do Next.js omitem a extensão `.ts`.
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !specifier.endsWith(".ts"))
      return nextResolve(`${specifier}.ts`, context)
    return nextResolve(specifier, context)
  },
})
const { calculateRadioCode, normalizePrecode } =
  await import("../app/(private)/codigo-radio/radio-code.ts")
const { radioCodeFormSchema } =
  await import("../app/(private)/codigo-radio/schemas.ts")
resolver.deregister()

// Resultados obtidos na calculadora publicada em fortdefrance.com.br/renault-radio-code.
const expected = {
  A123: "0086",
  B456: "0709",
  C789: "1621",
  E900: "1434",
  G222: "1188",
  K345: "5363",
  M5A7: "0941",
  Q0Z9: "9932",
  X100: "2871",
  Z999: "0060",
  AB12: "0701",
  1234: "0013",
}

test("calcula o código de desbloqueio igual à calculadora original", () => {
  for (const [precode, code] of Object.entries(expected)) {
    assert.equal(calculateRadioCode(precode), code, precode)
  }
})

test("recusa pré-códigos sem código válido ou fora do formato", () => {
  // Gera módulo por zero no algoritmo.
  assert.equal(calculateRadioCode("A000"), null)
  for (const precode of ["", "A12", "A1234", "a123", "A-12"]) {
    assert.equal(calculateRadioCode(precode), null, precode)
  }
})

test("normaliza o texto digitado para o formato do pré-código", () => {
  assert.equal(normalizePrecode("a1-2 3"), "A123")
  assert.equal(normalizePrecode(" b4567 "), "B456")
  assert.equal(normalizePrecode("ç!?"), "")
})

test("valida o formulário com a mensagem adequada a cada erro", () => {
  const message = (precode) =>
    radioCodeFormSchema
      .safeParse({ precode })
      .error?.issues.map((issue) => issue.message)
  assert.deepEqual(message("A12"), [
    "Informe um pré-código com exatamente 4 caracteres.",
  ])
  assert.deepEqual(message("A000"), ["O pré-código informado não é válido."])
  assert.equal(message("A123"), undefined)
})
