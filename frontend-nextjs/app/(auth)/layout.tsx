import Image from "next/image"
import type { CSSProperties, ReactNode } from "react"
import { AuthShellTransition } from "@/components/auth-shell-transition"
import { Brand } from "@/components/brand/brand"
import { DashboardMotif } from "@/components/brand/dashboard-motif"
import { Card } from "@/components/ui/card"

/**
 * Nome próprio na View Transition do shell. Os retratos do cartão e da lateral
 * contêm só fundos e bordas, que esticam até o novo tamanho; marca, logo e
 * grafismo decorativo deslizam (`auth-shell-part`) e o formulário troca com
 * esmaecimento (`auth-shell-content`). `nearest` aninha cada parte no grupo do elemento pai,
 * que a recorta. Estilos em globals.css.
 */
function transitionName(
  name: string,
  className = "auth-shell-part"
): CSSProperties {
  return {
    viewTransitionName: name,
    viewTransitionClass: className,
    // Propriedade recente, ainda sem tipo no React.
    ...({ viewTransitionGroup: "nearest" } as CSSProperties),
  }
}

function CompanyIdentity({ name }: { name: string }) {
  return (
    <div
      style={transitionName(name)}
      className="relative z-10 flex items-center justify-center gap-0 sm:gap-2 lg:justify-start"
    >
      <Image
        src="/brand/logo.png"
        loading="eager"
        alt=""
        width={1000}
        height={1000}
        sizes="(min-width: 40rem) 80px, 48px"
        className="h-auto w-12 shrink-0 sm:w-20"
      />
      <Image
        src="/brand/business-text.svg"
        loading="eager"
        alt="Fort de France — Diagnóstico Inteligente"
        width={683}
        height={167}
        className="h-auto w-44 min-w-0 sm:w-72"
      />
    </div>
  )
}

export default function AuthLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-muted p-5 sm:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 bg-[url('/login-background.webp')] bg-cover bg-center blur-md"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-foreground/20"
      />
      <AuthShellTransition>
        <Card className="group/auth-shell grid w-full max-w-5xl gap-0 rounded-3xl border p-0 has-data-[auth-shell=wide]:max-w-384 lg:min-h-155 lg:grid-cols-2 lg:has-data-[auth-shell=compact]:min-h-145 lg:has-data-[auth-shell=wide]:min-h-0 lg:has-data-[auth-shell=wide]:grid-cols-[32rem_minmax(0,1fr)]">
          <aside
            style={transitionName("auth-aside", "auth-shell-panel")}
            className="relative flex flex-col justify-between gap-12 overflow-hidden border-b bg-muted p-8 text-center sm:p-12 lg:min-h-96 lg:border-r lg:border-b-0 lg:text-left"
          >
            <div style={transitionName("auth-brand")} className="relative z-10">
              <Brand />
              <div
                aria-hidden="true"
                className="mx-auto my-5 h-1 w-12 rounded-full bg-primary lg:mx-0"
              />
              <p className="text-base leading-snug text-muted-foreground sm:text-lg">
                Sistema de Gestão para Oficinas
              </p>
            </div>
            <div className="hidden lg:block">
              <CompanyIdentity name="auth-company-aside" />
              <DashboardMotif
                style={transitionName("auth-dashboard-aside")}
                className="absolute top-[55%] left-1/2 w-[26rem] -translate-x-1/2 -translate-y-1/2"
              />
            </div>
          </aside>
          <section
            style={transitionName("auth-content", "auth-shell-content")}
            className="relative flex min-w-0 flex-col justify-center px-7 py-10 [--card:color-mix(in_oklab,var(--muted)_40%,transparent)] has-data-[auth-shell=wide]:px-5 has-data-[auth-shell=wide]:py-5 sm:p-12 sm:has-data-[auth-shell=wide]:p-6"
          >
            {children}
          </section>
          <footer
            style={transitionName("auth-footer", "auth-shell-panel")}
            className="relative overflow-hidden border-t bg-muted p-8 text-center sm:p-12 lg:hidden"
          >
            <CompanyIdentity name="auth-company-footer" />
          </footer>
        </Card>
      </AuthShellTransition>
    </main>
  )
}
