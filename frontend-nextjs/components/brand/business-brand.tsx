import Image from "next/image"
import { cn } from "cn"

type BrandProps = {
  className?: string
  variant?: "logo" | "text" | "complete"
}

export function BusinessBrand({ className, variant = "complete" }: BrandProps) {
  return (
    <div className={cn("flex items-center", className)}>
      {variant !== "text" && (
        <Image
          src="/brand/logo-128.png"
          alt=""
          width={128}
          height={128}
          sizes="48px"
          className="h-auto w-12"
        />
      )}
      {variant !== "logo" && (
        <Image
          src="/brand/business-text.svg"
          alt="Fort de France — Diagnóstico Inteligente"
          width={683}
          height={167}
          className="h-auto w-56"
        />
      )}
    </div>
  )
}
