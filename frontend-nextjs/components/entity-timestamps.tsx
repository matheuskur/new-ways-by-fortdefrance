import { cn } from "cn"

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" })
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" })

export function formatTimestamp(value: string | Date) {
  const date = new Date(value)
  return `${dateFormat.format(date)} às ${timeFormat.format(date)}`
}

/** Autor exibido junto da data; nulo ou omitido quando não há registro. */
type Author = { name: string } | null | undefined

function Timestamp({
  label,
  value,
  author,
  className,
}: {
  label: string
  value: string | Date
  author: Author
  className?: string
}) {
  const date = new Date(value)
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <div className="flex gap-1">
        <dt className="font-semibold">{label}</dt>
        <dd>
          <time dateTime={date.toISOString()}>{formatTimestamp(date)}</time>
        </dd>
      </div>
      {author && (
        <div className="flex gap-1">
          <dt className="font-semibold">por</dt>
          <dd>{author.name}</dd>
        </div>
      )}
    </div>
  )
}

/**
 * Datas de criação e última edição de uma entidade, em texto pequeno e discreto:
 * criação à esquerda e edição à direita. Com `createdBy` e `updatedBy`, mostra
 * abaixo de cada data o nome de quem criou e de quem editou por último. A margem
 * negativa aproxima as datas do conteúdo e do rodapé no grid `gap-6` dos modais.
 */
export function EntityTimestamps({
  createdAt,
  updatedAt,
  createdBy,
  updatedBy,
  className,
}: {
  createdAt: string | Date
  updatedAt: string | Date
  createdBy?: Author
  updatedBy?: Author
  className?: string
}) {
  return (
    <dl
      className={cn(
        "-my-4.5 flex flex-wrap items-start justify-between gap-x-6 gap-y-1 text-xs text-muted-foreground",
        className
      )}
    >
      <Timestamp label="Criado em" value={createdAt} author={createdBy} />
      <Timestamp
        label="Editado em"
        value={updatedAt}
        author={updatedBy}
        className="items-end text-right"
      />
    </dl>
  )
}
