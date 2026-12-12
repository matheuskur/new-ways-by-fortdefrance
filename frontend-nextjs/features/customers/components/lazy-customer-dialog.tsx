"use client"

import dynamic from "next/dynamic"
import { Suspense, type ComponentProps } from "react"
import { useOpenedOnce } from "@/hooks/use-opened-once"
import type { CustomerDialog as Dialog } from "./customer-dialog"

const CustomerDialog = dynamic(() =>
  import("./customer-dialog").then((mod) => mod.CustomerDialog)
)

/** Modal do cliente com o código carregado na primeira abertura. */
export function LazyCustomerDialog(props: ComponentProps<typeof Dialog>) {
  const opened = useOpenedOnce(props.open)
  if (!opened) return null
  return (
    <Suspense fallback={null}>
      <CustomerDialog {...props} />
    </Suspense>
  )
}
