import { Badge } from "@/components/ui/badge"

/** Nome e e-mail de uma conta, com o aviso de e-mail não confirmado. */
export function AccountCell({
  name,
  email,
  emailVerified,
  isCurrentUser,
}: {
  name: string
  email: string
  emailVerified: boolean
  isCurrentUser?: boolean
}) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="flex flex-wrap items-center gap-2 font-medium">
        <span className="truncate">{name}</span>
        {isCurrentUser && <Badge className="px-1.5 py-0">Você</Badge>}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="truncate">{email}</span>
        {!emailVerified && (
          <Badge className="border-warning/30 bg-warning/10 px-1.5 py-0 text-amber-700">
            E-mail não confirmado
          </Badge>
        )}
      </span>
    </div>
  )
}
