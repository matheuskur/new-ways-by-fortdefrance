import type { ReactNode } from "react"
import { SuperuserHeader } from "@/components/layout/superuser-header"
import { requireSuperuser } from "@/lib/auth-server"

/**
 * Área do superusuário, com layout próprio: sem sidebar nem empresa ativa, porque
 * administra todas as empresas. Cada página também chama `requireSuperuser()`.
 */
export default async function SuperuserLayout({
  children,
}: {
  children: ReactNode
}) {
  const { user } = await requireSuperuser()
  return (
    <div className="flex min-h-svh flex-col bg-muted/40">
      <a
        href="#page-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:p-3 focus:ring-2 focus:ring-primary"
      >
        Ir para o conteúdo
      </a>
      <SuperuserHeader user={user} />
      <main
        id="page-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 px-3 py-3 outline-none sm:px-6 sm:py-4"
      >
        {children}
      </main>
    </div>
  )
}
