"use client"

import dynamic from "next/dynamic"
import { Suspense, type ComponentProps } from "react"
import { useOpenedOnce } from "@/hooks/use-opened-once"
import type { UserSettingsDialog as Dialog } from "./user-settings-dialog"

const UserSettingsDialog = dynamic(() =>
  import("./user-settings-dialog").then((mod) => mod.UserSettingsDialog)
)

/** Modal de ajustes do usuário com o código carregado na primeira abertura. */
export function LazyUserSettingsDialog(props: ComponentProps<typeof Dialog>) {
  const opened = useOpenedOnce(props.open)
  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <UserSettingsDialog {...props} />
    </Suspense>
  )
}
