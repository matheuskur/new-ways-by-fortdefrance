"use client"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { adminRoleLabels, adminRoles, type AdminRole } from "../schemas"

const items = adminRoles.map((value) => ({
  value,
  label: adminRoleLabels[value],
}))

/** Cargo na empresa, incluindo proprietário (só o superusuário o atribui direto). */
export function AdminRoleSelect({
  id,
  value,
  onChange,
  label,
  disabled,
  className = "w-40",
}: {
  id?: string
  value: AdminRole
  onChange: (role: AdminRole) => void
  label: string
  disabled?: boolean
  className?: string
}) {
  return (
    <Select
      disabled={disabled}
      items={items}
      value={value}
      onValueChange={(role) => {
        const match = adminRoles.find((item) => item === role)
        if (match) onChange(match)
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        className={`${className} shadow-none`}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectLabel>Cargo na empresa</SelectLabel>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
