import { LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Carregamento e falha de uma consulta, no padrão das tabelas do sistema. */
export function QueryState({
  pending,
  error,
  pendingLabel,
  errorLabel,
  retrying,
  onRetry,
}: {
  pending: boolean
  error: boolean
  pendingLabel: string
  errorLabel: string
  retrying: boolean
  onRetry: () => void
}) {
  if (pending)
    return (
      <p
        role="status"
        className="flex items-center gap-2 py-6 text-sm text-muted-foreground"
      >
        <LoaderCircle
          className="size-4 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        {pendingLabel}
      </p>
    )
  if (error)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 py-2">
        <p role="alert" className="text-sm text-muted-foreground">
          {errorLabel}
        </p>
        <Button variant="outline" onClick={onRetry} disabled={retrying}>
          Tentar novamente
        </Button>
      </div>
    )
  return null
}
