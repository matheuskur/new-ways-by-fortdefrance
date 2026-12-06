import { useId } from "react"
import { cn } from "cn"

const buttons = [1, 2, 3, 4, 5, 6]
const buttonWidth = 40
const buttonGap = 8
const firstButtonX = 40
const highlighted = new Set([1, 6])

const buttonCenter = (index: number) =>
  firstButtonX + index * (buttonWidth + buttonGap) + buttonWidth / 2

/** Rádio Renault antigo: segurar os botões 1 e 6 exibe o pré-código no visor. */
export function RadioButtonsIllustration({
  className,
}: {
  className?: string
}) {
  const id = useId()
  return (
    <svg
      viewBox="0 0 360 194"
      role="img"
      aria-labelledby={`${id}-title`}
      className={cn("h-auto", className)}
    >
      <title id={`${id}-title`}>
        Rádio antigo com os botões 1 e 6 pressionados ao mesmo tempo e o
        pré-código A123 exibido no visor.
      </title>
      <defs>
        <marker
          id={`${id}-arrow`}
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0 0 10 5 0 10z" className="fill-primary" />
        </marker>
      </defs>
      <rect
        x="8"
        y="8"
        width="344"
        height="140"
        rx="14"
        strokeWidth="1.5"
        className="fill-muted stroke-border"
      />
      {[52, 308].map((cx) => (
        <g key={cx}>
          <circle
            cx={cx}
            cy="52"
            r="22"
            strokeWidth="1.5"
            className="fill-background stroke-border"
          />
          <circle
            cx={cx}
            cy="52"
            r="6"
            className="fill-muted-foreground opacity-40"
          />
        </g>
      ))}
      <rect
        x="92"
        y="24"
        width="176"
        height="56"
        rx="6"
        className="fill-foreground"
      />
      <text
        x="180"
        y="62"
        fontSize="26"
        fontWeight="700"
        letterSpacing="6"
        textAnchor="middle"
        className="fill-background tabular-nums"
      >
        A123
      </text>
      <rect
        x="92"
        y="88"
        width="176"
        height="6"
        rx="3"
        className="fill-foreground opacity-15"
      />
      {buttons.map((label, index) => {
        const active = highlighted.has(label)
        const x = firstButtonX + index * (buttonWidth + buttonGap)
        return (
          <g key={label}>
            <rect
              x={x}
              y="104"
              width={buttonWidth}
              height="28"
              rx="5"
              strokeWidth="1.5"
              className={
                active
                  ? "fill-primary stroke-primary"
                  : "fill-background stroke-border"
              }
            />
            <text
              x={x + buttonWidth / 2}
              y="123"
              fontSize="13"
              fontWeight="700"
              textAnchor="middle"
              className={active ? "fill-primary-foreground" : "fill-foreground"}
            >
              {label}
            </text>
          </g>
        )
      })}
      {[0, 5].map((index) => (
        <g key={index}>
          <line
            x1={buttonCenter(index)}
            y1="168"
            x2={buttonCenter(index)}
            y2="140"
            strokeWidth="2"
            markerEnd={`url(#${id}-arrow)`}
            className="stroke-primary"
          />
          <text
            x={buttonCenter(index)}
            y="186"
            fontSize="12"
            fontWeight="600"
            textAnchor="middle"
            className="fill-primary"
          >
            Segure
          </text>
        </g>
      ))}
    </svg>
  )
}
