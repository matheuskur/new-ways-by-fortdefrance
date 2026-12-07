"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ArrowLeft,
  Building2,
  LoaderCircle,
  LogOut,
  ShieldCheck,
  UsersRound,
} from "lucide-react"
import { cn } from "cn"
import { BusinessBrand } from "@/components/brand/business-brand"
import { IconButton } from "@/components/ui/icon-button"
import { useLogoutAction } from "@/features/session/hooks/use-logout"
import type { AuthSession } from "@/lib/session"

const sections = [
  {
    href: "/superusuario",
    label: "Empresas",
    icon: Building2,
    // O detalhe de uma empresa pertence à aba Empresas.
    match: (pathname: string) =>
      pathname === "/superusuario" ||
      pathname.startsWith("/superusuario/empresas/"),
  },
  {
    href: "/superusuario/usuarios",
    label: "Usuários",
    icon: UsersRound,
    match: (pathname: string) => pathname === "/superusuario/usuarios",
  },
  {
    href: "/superusuario/superusuarios",
    label: "Superusuários",
    icon: ShieldCheck,
    match: (pathname: string) => pathname === "/superusuario/superusuarios",
  },
]

/**
 * Cabeçalho da área do superusuário. A faixa escura, com o filete vermelho da
 * marca, separa visualmente a administração do sistema do dia a dia das
 * empresas; a navegação fica logo abaixo, em abas.
 */
export function SuperuserHeader({ user }: { user: AuthSession["user"] }) {
  const pathname = usePathname()
  const { logout, disabled } = useLogoutAction()

  return (
    <header className="sticky top-0 z-20">
      <div className="border-t-2 border-primary bg-neutral-900 text-neutral-100">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-3 sm:px-6">
          <Link
            href="/superusuario"
            className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white p-0.5">
              <BusinessBrand variant="logo" className="[&_img]:w-full" />
            </span>
            <span
              className="hidden text-lg leading-none font-bold tracking-tight sm:inline"
              style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
            >
              <span className="text-primary italic">New</span> Ways
            </span>
          </Link>
          <span
            aria-hidden="true"
            className="hidden h-6 w-px bg-neutral-700 sm:block"
          />
          <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium tracking-wider text-neutral-300 uppercase">
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Administração do sistema</span>
          </p>
          <div className="ml-auto flex items-center gap-1">
            <div className="mr-2 hidden min-w-0 text-right md:block">
              <p className="truncate text-sm leading-tight font-medium">
                {user.name}
              </p>
              <p className="truncate text-xs text-neutral-400">{user.email}</p>
            </div>
            <Link
              href="/empresas"
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-neutral-200 transition-colors outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Voltar às empresas</span>
              <span className="sm:hidden">Empresas</span>
            </Link>
            <IconButton
              label={logout.isPending ? "Saindo…" : "Sair da conta"}
              tooltip="Sair"
              variant="ghost"
              size="icon-sm"
              className="text-neutral-200 hover:bg-white/10 hover:text-white"
              disabled={disabled}
              onClick={() => logout.mutate()}
            >
              {logout.isPending ? (
                <LoaderCircle
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <LogOut aria-hidden="true" />
              )}
            </IconButton>
          </div>
        </div>
      </div>
      <nav
        aria-label="Seções da administração"
        className="border-b bg-background"
      >
        <ul className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto overflow-y-hidden px-3 sm:px-6">
          {sections.map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname)
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:bg-muted",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </header>
  )
}
