"use client"

import { useEffect, useState } from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"

/** Busca com espera de 300 ms após a digitação, para não consultar a cada tecla. */
export function SearchField({
  id,
  label,
  placeholder,
  onSearch,
}: {
  id: string
  label: string
  placeholder: string
  onSearch: (value: string) => void
}) {
  const [value, setValue] = useState("")

  useEffect(() => {
    const timeout = setTimeout(() => onSearch(value.trim()), 300)
    return () => clearTimeout(timeout)
  }, [value, onSearch])

  return (
    <div className="relative w-full sm:max-w-xs">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        maxLength={200}
        autoComplete="off"
        className="pl-8"
      />
    </div>
  )
}
