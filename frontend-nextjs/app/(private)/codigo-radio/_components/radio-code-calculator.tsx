"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRound } from "lucide-react"
import { CarRadio } from "@/components/icons/car-radio"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SectionCard } from "@/components/ui/section-card"
import {
  calculateRadioCode,
  normalizePrecode,
  precodeLength,
} from "../radio-code"
import { radioCodeFormSchema, type RadioCodeForm } from "../schemas"
import { PrecodeHelp } from "./precode-help"
import { RadioCodeResult } from "./radio-code-result"

export function RadioCodeCalculator() {
  const [code, setCode] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RadioCodeForm>({
    resolver: zodResolver(radioCodeFormSchema),
    defaultValues: { precode: "" },
  })
  const precodeField = register("precode")

  return (
    <div className="flex w-full flex-1 flex-col gap-3">
      <PageHeader
        icon={CarRadio}
        title="Código Rádio Renault"
        subtitle="Informe o pré-código do rádio ou multimídia para calcular o código de desbloqueio."
      />
      <SectionCard
        icon={KeyRound}
        title="Código de desbloqueio"
        description="Digite o pré-código de 4 caracteres e calcule o código para desbloquear o aparelho."
      >
        <form
          noValidate
          onSubmit={handleSubmit((values) =>
            setCode(calculateRadioCode(values.precode))
          )}
          className="flex flex-col items-start gap-1.5"
        >
          <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-end">
            <div className="grid gap-2">
              <Label htmlFor="radio-precode">Pré-código</Label>
              <Input
                id="radio-precode"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={precodeLength}
                placeholder="Ex.: A123"
                className="h-10 bg-background text-lg font-semibold tracking-[0.2em] uppercase tabular-nums placeholder:font-normal placeholder:tracking-normal placeholder:normal-case sm:w-40"
                aria-invalid={!!errors.precode}
                aria-describedby={errors.precode ? "precode-error" : undefined}
                {...precodeField}
                onChange={(event) => {
                  event.target.value = normalizePrecode(event.target.value)
                  // Um resultado antigo ao lado de outro pré-código induziria a erro.
                  setCode(null)
                  void precodeField.onChange(event)
                }}
              />
            </div>
            <Button type="submit" size="lg" className="sm:min-w-40">
              Calcular
            </Button>
          </div>
          {errors.precode && (
            <p
              id="precode-error"
              role="alert"
              className="text-sm text-destructive"
            >
              {errors.precode.message}
            </p>
          )}
        </form>
        <RadioCodeResult code={code} />
      </SectionCard>
      <PrecodeHelp />
    </div>
  )
}
