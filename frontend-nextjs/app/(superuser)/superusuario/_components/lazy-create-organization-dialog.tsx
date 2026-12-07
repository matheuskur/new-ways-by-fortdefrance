"use client"

import dynamic from "next/dynamic"
import { Suspense, type ComponentProps } from "react"
import { useOpenedOnce } from "@/hooks/use-opened-once"
import type { CreateOrganizationDialog as Dialog } from "./create-organization-dialog"

const CreateOrganizationDialog = dynamic(() =>
  import("./create-organization-dialog").then(
    (mod) => mod.CreateOrganizationDialog
  )
)

export function LazyCreateOrganizationDialog(
  props: ComponentProps<typeof Dialog>
) {
  const opened = useOpenedOnce(props.open)
  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <CreateOrganizationDialog {...props} />
    </Suspense>
  )
}
