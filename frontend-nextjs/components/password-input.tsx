"use client"

import { useState } from "react"
import type * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import { cn } from "cn"
import { IconButton } from "@/components/ui/icon-button"
import { Input } from "@/components/ui/input"

/** Campo de senha com botão para mostrar ou ocultar o conteúdo. */
export function PasswordInput({
  id,
  className,
  disabled,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type"> & { id: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        {...props}
        id={id}
        type={visible ? "text" : "password"}
        disabled={disabled}
        className={cn("h-12 pr-12", className)}
      />
      <IconButton
        label={visible ? "Ocultar senha" : "Mostrar senha"}
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-2 right-2"
        aria-controls={id}
        aria-pressed={visible}
        disabled={disabled}
        onClick={() => setVisible((value) => !value)}
      >
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </IconButton>
    </div>
  )
}
