"use client"

import dynamic from "next/dynamic"
import { Suspense, type ComponentProps } from "react"
import { useOpenedOnce } from "@/hooks/use-opened-once"
import type { GrantSuperuserDialog as Dialog } from "./grant-superuser-dialog"

const GrantSuperuserDialog = dynamic(() =>
  import("./grant-superuser-dialog").then((mod) => mod.GrantSuperuserDialog)
)

export function LazyGrantSuperuserDialog(props: ComponentProps<typeof Dialog>) {
  const opened = useOpenedOnce(props.open)
  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <GrantSuperuserDialog {...props} />
    </Suspense>
  )
}
