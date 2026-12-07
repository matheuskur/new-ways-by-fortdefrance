"use client"

import { useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { toastManager } from "@/components/ui/toast"
import { RadioCodeDigits } from "./radio-code-digits"

export function RadioCodeResult({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timeout)
  }, [copied])

  async function copy() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      toastManager.add({
        title: "Não foi possível copiar",
        description: "Selecione o código e copie manualmente.",
        type: "error",
      })
    }
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border bg-background sm:max-w-sm">
      <header className="border-b bg-muted/50 px-4 py-1.5 text-center">
        <h3 className="text-sm font-semibold">Resultado</h3>
      </header>
      <div
        aria-live="polite"
        className="flex flex-col items-center gap-3 px-4 py-5 text-center"
      >
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Código de desbloqueio
        </p>
        {code ? (
          <>
            <RadioCodeDigits key={code} code={code} />
            <Button
              className="animate-in duration-300 fade-in-0 fill-mode-both slide-in-from-bottom-1 motion-reduce:animate-none"
              style={{ animationDelay: "320ms" }}
              variant="outline"
              size="sm"
              onClick={() => void copy()}
              aria-label={copied ? "Código copiado" : `Copiar código ${code}`}
            >
              {copied ? (
                <Check className="text-success" aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
              {copied ? "Copiado" : "Copiar código"}
            </Button>
          </>
        ) : (
          <>
            <div aria-hidden="true" className="flex h-10 items-center gap-3">
              {[0, 1, 2, 3].map((key) => (
                <Skeleton
                  key={key}
                  className="h-8 w-6 animate-none rounded-md bg-muted"
                />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              Informe o pré-código e clique em Calcular.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
