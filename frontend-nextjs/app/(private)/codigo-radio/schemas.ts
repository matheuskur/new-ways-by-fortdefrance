import { z } from "zod"

import { calculateRadioCode, precodeLength } from "./radio-code"

export const radioCodeFormSchema = z.object({
  precode: z
    .string()
    .length(precodeLength, {
      error: `Informe um pré-código com exatamente ${precodeLength} caracteres.`,
      abort: true,
    })
    .refine(
      (value) => calculateRadioCode(value) !== null,
      "O pré-código informado não é válido."
    ),
})
export type RadioCodeForm = z.infer<typeof radioCodeFormSchema>
