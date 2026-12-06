import { ScanBarcode } from "lucide-react"
import { SectionCard } from "@/components/ui/section-card"
import { PrecodeLabelIllustration } from "./precode-label-illustration"
import { RadioButtonsIllustration } from "./radio-buttons-illustration"

export function PrecodeHelp() {
  return (
    <SectionCard
      className="flex-1"
      icon={ScanBarcode}
      title="Onde encontrar o pré-código"
      description="São quatro caracteres, como A123, encontrados na etiqueta do aparelho ou no visor dos rádios mais antigos."
    >
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="grid content-start gap-3 rounded-lg border bg-background p-4">
          <PrecodeLabelIllustration className="mx-auto w-full max-w-sm" />
          <figcaption className="text-sm text-muted-foreground">
            <strong className="font-medium text-foreground">
              Multimídias e rádios com etiqueta.
            </strong>{" "}
            O pré-código são os 4 últimos caracteres do código de barras, na
            etiqueta do aparelho.
          </figcaption>
        </figure>
        <figure className="grid content-start gap-3 rounded-lg border bg-background p-4">
          <RadioButtonsIllustration className="mx-auto w-full max-w-sm" />
          <figcaption className="text-sm text-muted-foreground">
            <strong className="font-medium text-foreground">
              Rádios mais antigos.
            </strong>{" "}
            Com o rádio ligado, segure os botões 1 e 6 ao mesmo tempo até o
            pré-código aparecer no visor.
          </figcaption>
        </figure>
      </div>
    </SectionCard>
  )
}
