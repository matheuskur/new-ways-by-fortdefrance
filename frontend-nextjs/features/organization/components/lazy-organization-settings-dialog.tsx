"use client"

import dynamic from "next/dynamic"
import { Suspense, type ComponentProps } from "react"
import { useOpenedOnce } from "@/hooks/use-opened-once"
import type { OrganizationSettingsDialog as Dialog } from "./organization-settings-dialog"

const OrganizationSettingsDialog = dynamic(() =>
  import("./organization-settings-dialog").then(
    (mod) => mod.OrganizationSettingsDialog
  )
)

/** Modal de gerenciamento da empresa com o código carregado na primeira abertura. */
export function LazyOrganizationSettingsDialog(
  props: ComponentProps<typeof Dialog>
) {
  const opened = useOpenedOnce(props.open)
  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <OrganizationSettingsDialog {...props} />
    </Suspense>
  )
}
