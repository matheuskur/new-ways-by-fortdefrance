import type { z } from "zod"

import type { paths } from "./api-types"

// Tipos gerados de backend-nestjs/openapi.json por `pnpm api:types`.
type Method = "get" | "post" | "put" | "patch" | "delete"
type ApiPath = keyof paths
type MethodOf<P extends ApiPath> = {
  [M in Method]: [NonNullable<paths[P][M]>] extends [never] ? never : M
}[Method]
type Responses<P extends ApiPath, M extends MethodOf<P>> =
  NonNullable<paths[P][M]> extends { responses: infer R } ? R : never
type JsonBody<R> = R extends { content: { "application/json": infer B } }
  ? B
  : never

/** Corpo JSON da resposta de sucesso (200 ou 201) de uma rota Nest, conforme o contrato. */
export type ApiResponse<P extends ApiPath, M extends MethodOf<P>> = JsonBody<
  Responses<P, M>[Extract<keyof Responses<P, M>, 200 | 201>]
>

type ContractMismatch<Expected> = {
  "O schema não aceita a resposta do contrato": Expected
}

/**
 * Liga um schema de resposta ao contrato da API. Falha na compilação se o schema
 * não aceitar o tipo da resposta: campo removido ou renomeado no backend, tipo
 * diferente ou `null` não previsto. Campos extras do backend e restrições a mais
 * do frontend (`min`, `uuidv7`...) continuam permitidos. Retorna o próprio schema.
 */
export function apiContract<T>() {
  return <S extends z.ZodType>(
    schema: S & ([T] extends [z.input<S>] ? unknown : ContractMismatch<T>)
  ): S => schema
}
