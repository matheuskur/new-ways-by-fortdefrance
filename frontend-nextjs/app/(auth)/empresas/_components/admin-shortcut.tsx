import Link from "next/link"
import { ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Acesso à área do superusuário. Só exibe o atalho: a área e o backend verificam o papel de novo. */
export function AdminShortcut() {
  return (
    <Button
      variant="outline"
      size="sm"
      nativeButton={false}
      render={<Link href="/superusuario" />}
      className="absolute top-3 right-3 sm:top-4 sm:right-4"
    >
      <ShieldCheck className="text-primary" aria-hidden="true" />
      Administração
    </Button>
  )
}
