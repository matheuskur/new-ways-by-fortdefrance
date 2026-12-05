"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { z } from "zod"
import { Calculator, CreditCard } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SectionCard } from "@/components/ui/section-card"
import { Skeleton } from "@/components/ui/skeleton"
import { saleAmountFormSchema } from "@/features/card-fees/schemas"
import { useCardFees } from "@/features/card-fees/hooks/use-card-fees"
import { maskCurrency, parseBrazilianAmount } from "@/lib/masks"
import { ProviderSelect } from "./provider-select"
import { FeeTable } from "./fee-table"

export function FeeCalculator({
  userId,
  organizationId,
}: {
  userId: string
  organizationId: string
}) {
  const [amount, setAmount] = useState<number | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof saleAmountFormSchema>>({
    resolver: zodResolver(saleAmountFormSchema),
    defaultValues: { amount: "" },
  })
  const amountField = register("amount")
  const query = useCardFees(userId, organizationId)
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(
    null
  )
  const providers = query.data ?? []
  const provider =
    providers.find((item) => item.id === selectedProviderId) ?? providers[0]
  const brands = provider?.brands ?? []
  return (
    <div className="flex w-full flex-1 flex-col gap-3">
      <PageHeader
        icon={Calculator}
        title="Calculadora de Taxas de Cartão"
        subtitle="Informe o valor da venda para calcular as opções de parcelamento."
      />
      <SectionCard
        className="flex-1"
        icon={CreditCard}
        title="Simulação de parcelamento"
        description="Escolha o provedor e veja o valor total e das parcelas por bandeira."
      >
        <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
          <form
            onSubmit={handleSubmit((values) =>
              setAmount(parseBrazilianAmount(values.amount))
            )}
            className="flex flex-col items-start gap-1.5"
          >
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end">
              <div className="grid w-40 max-w-full gap-2">
                <Label htmlFor="sale-amount">Valor da venda (R$)</Label>
                <Input
                  id="sale-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0,00"
                  className="h-10 bg-background text-lg"
                  aria-invalid={!!errors.amount}
                  aria-describedby={errors.amount ? "amount-error" : undefined}
                  {...amountField}
                  onChange={(event) => {
                    event.target.value = maskCurrency(event.target.value)
                    void amountField.onChange(event)
                  }}
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="sm:min-w-40"
                disabled={!brands.length || query.isError}
              >
                Calcular
              </Button>
            </div>
            {errors.amount && (
              <p
                id="amount-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {errors.amount.message}
              </p>
            )}
          </form>
          <ProviderSelect
            providers={providers}
            value={provider?.id ?? null}
            onChange={setSelectedProviderId}
            disabled={query.isPending || query.isError}
          />
        </div>
        {query.isPending && (
          <div
            role="status"
            aria-label="Carregando taxas"
            className="grid gap-2 lg:grid-cols-3"
          >
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-128 w-full" />
            ))}
          </div>
        )}
        {query.isError && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 text-sm text-destructive"
          >
            Não foi possível carregar as taxas.
            <Button
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        )}
        {query.data?.length === 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            Nenhum provedor de taxas cadastrado.
          </p>
        )}
        {!query.isError && (
          <div className="flex flex-wrap gap-2">
            {brands.map((brand) => (
              <FeeTable key={brand.id} brand={brand} amount={amount} />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
