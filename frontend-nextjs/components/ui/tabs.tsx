"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import * as React from "react"
import {
  type SegmentedControlSize,
  segmentedControlItemLayoutClassName,
  segmentedControlItemSizeClassNames,
} from "@/lib/segmented-control"
import { cn } from "@/lib/utils"

type TabsVariant = "default" | "underline"
type TabsSize = SegmentedControlSize

const TabsListContext: React.Context<TabsSize> =
  React.createContext<TabsSize>("default")
const TabsVariantContext: React.Context<TabsVariant> =
  React.createContext<TabsVariant>("default")

/**
 * Variante em pílula: trilho cinza e a aba ativa como cartão branco de cantos
 * retos, com sombra e contorno na cor de destaque. O ícone da aba ativa também
 * usa essa cor (`--tab-accent`, padrão: a marca). Toda aba desta variante leva
 * um ícone (lucide, `aria-hidden`) antes do rótulo.
 */
const pillClassNames = {
  list: "rounded-md bg-muted/80 p-1 text-muted-foreground",
  indicator:
    "-z-1 rounded-sm bg-background shadow-md ring-1 ring-[color-mix(in_oklab,var(--tab-accent,var(--primary))_45%,white)] transition-[width,translate,box-shadow] motion-reduce:transition-none",
  tab: "rounded-sm data-active:[&_svg]:text-[var(--tab-accent,var(--primary))] data-active:[&_svg]:opacity-100 not-data-active:[&_svg]:opacity-60",
}

export function Tabs({
  className,
  ...props
}: TabsPrimitive.Root.Props): React.ReactElement {
  return (
    <TabsPrimitive.Root
      className={cn(
        "flex flex-col gap-2 data-[orientation=vertical]:flex-row",
        className
      )}
      data-slot="tabs"
      {...props}
    />
  )
}

export function TabsList({
  variant = "default",
  size = "default",
  className,
  children,
  ...props
}: TabsPrimitive.List.Props & {
  size?: TabsSize
  variant?: TabsVariant
}): React.ReactElement {
  return (
    <TabsPrimitive.List
      className={cn(
        "relative z-0 flex w-fit items-center justify-center gap-x-0.5 text-muted-foreground",
        "data-[orientation=vertical]:flex-col",
        variant === "default"
          ? pillClassNames.list
          : "data-[orientation=horizontal]:py-0 data-[orientation=vertical]:px-1 *:data-[slot=tabs-tab]:hover:bg-accent",
        className
      )}
      data-size={size}
      data-slot="tabs-list"
      {...props}
    >
      <TabsVariantContext.Provider value={variant}>
        <TabsListContext.Provider value={size}>
          {children}
        </TabsListContext.Provider>
      </TabsVariantContext.Provider>
      <TabsPrimitive.Indicator
        className={cn(
          "absolute bottom-0 left-0 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) -translate-y-(--active-tab-bottom) transition-[width,translate] duration-200 ease-in-out",
          variant === "underline"
            ? "z-10 bg-primary data-[orientation=horizontal]:h-0.5 data-[orientation=horizontal]:translate-y-px data-[orientation=vertical]:w-0.5 data-[orientation=vertical]:-translate-x-px"
            : pillClassNames.indicator
        )}
        data-slot="tab-indicator"
      />
    </TabsPrimitive.List>
  )
}

export function TabsTab({
  className,
  size,
  ...props
}: TabsPrimitive.Tab.Props & {
  size?: TabsSize
}): React.ReactElement {
  const contextSize: TabsSize = React.useContext(TabsListContext)
  const variant: TabsVariant = React.useContext(TabsVariantContext)
  const resolvedSize: TabsSize = size ?? contextSize

  return (
    <TabsPrimitive.Tab
      className={cn(
        "relative my-2 flex shrink-0 grow cursor-pointer items-center justify-center rounded-md border border-transparent text-base font-medium whitespace-nowrap transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[orientation=vertical]:w-full data-[orientation=vertical]:justify-start motion-reduce:transition-none sm:text-sm data-disabled:pointer-events-none data-disabled:opacity-64 data-active:text-foreground",
        segmentedControlItemLayoutClassName,
        segmentedControlItemSizeClassNames[resolvedSize],
        variant === "default" && pillClassNames.tab,
        className
      )}
      data-size={resolvedSize}
      data-slot="tabs-tab"
      {...props}
    />
  )
}

export function TabsPanel({
  className,
  ...props
}: TabsPrimitive.Panel.Props): React.ReactElement {
  return (
    <TabsPrimitive.Panel
      className={cn("flex-1 outline-none", className)}
      data-slot="tabs-content"
      {...props}
    />
  )
}

export {
  TabsPrimitive,
  TabsTab as TabsTrigger,
  TabsPanel as TabsContent,
  type TabsSize,
  type TabsVariant,
}
