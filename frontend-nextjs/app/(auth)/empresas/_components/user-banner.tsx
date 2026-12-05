"use client"

import { useState } from "react"
import { UserImage } from "@/components/user-image"
import { LoaderCircle, LogOut, UserRound, UserRoundCog } from "lucide-react"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/ui/icon-button"
import { useLogoutAction } from "@/features/session/hooks/use-logout"
import type { AuthSession } from "@/lib/session"
import { LazyUserSettingsDialog } from "@/features/user/components/lazy-user-settings-dialog"

export function UserBanner({ user }: { user: AuthSession["user"] }) {
  const { logout, disabled } = useLogoutAction()
  const [settingsOpen, setSettingsOpen] = useState(false)
  return (
    <footer className="mt-auto animate-in pt-2 duration-500 fade-in-0 motion-reduce:animate-none">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-muted/40 p-4">
        <span className="flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-background">
          <UserImage
            src={user.image}
            size={72}
            fallback={<UserRound className="size-8" aria-hidden="true" />}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-tight font-medium text-red-600">Olá,</p>
          <p className="-mt-0.5 text-lg leading-tight font-semibold tracking-tight wrap-break-word">
            {user.name}
          </p>
          <p className="mt-1 text-sm break-all text-muted-foreground">
            {user.email}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <IconButton
            label="Ajustes do usuário"
            variant="ghost"
            disabled={disabled}
            onClick={() => setSettingsOpen(true)}
          >
            <UserRoundCog aria-hidden="true" />
          </IconButton>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            aria-busy={logout.isPending}
            onClick={() => logout.mutate()}
          >
            {logout.isPending ? "Saindo…" : "Sair"}
            {logout.isPending ? (
              <LoaderCircle
                className="animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <LogOut aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
      <LazyUserSettingsDialog
        user={user}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </footer>
  )
}
