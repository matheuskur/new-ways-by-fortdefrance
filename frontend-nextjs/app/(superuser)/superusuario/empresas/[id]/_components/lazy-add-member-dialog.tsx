"use client"

import dynamic from "next/dynamic"
import { Suspense, type ComponentProps } from "react"
import { useOpenedOnce } from "@/hooks/use-opened-once"
import type { AddMemberDialog as Dialog } from "./add-member-dialog"

const AddMemberDialog = dynamic(() =>
  import("./add-member-dialog").then((mod) => mod.AddMemberDialog)
)

export function LazyAddMemberDialog(props: ComponentProps<typeof Dialog>) {
  const opened = useOpenedOnce(props.open)
  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <AddMemberDialog {...props} />
    </Suspense>
  )
}
