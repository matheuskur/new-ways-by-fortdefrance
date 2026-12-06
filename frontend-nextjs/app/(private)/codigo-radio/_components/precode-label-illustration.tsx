import { useId } from "react"
import { cn } from "cn"

// Larguras alternadas de barras e espaços (em unidades) de um código de barras ilustrativo.
const barcodePattern =
  "211231312113221121311231213121112321311213212311322112131213"
const barcodeWidth = 272

function barcodeBars() {
  const widths = Array.from(barcodePattern, Number)
  const total = widths.reduce((sum, width) => sum + width, 0)
  const scale = barcodeWidth / total
  const bars: { x: number; width: number }[] = []
  let x = 0
  widths.forEach((width, index) => {
    if (index % 2 === 0) bars.push({ x: x * scale, width: width * scale })
    x += width
  })
  return bars
}

const bars = barcodeBars()

/** Etiqueta do aparelho com o pré-código nos 4 últimos caracteres do código de barras. */
export function PrecodeLabelIllustration({
  className,
}: {
  className?: string
}) {
  const id = useId()
  return (
    <svg
      viewBox="0 0 320 196"
      role="img"
      aria-labelledby={`${id}-title`}
      className={cn("h-auto", className)}
    >
      <title id={`${id}-title`}>
        Etiqueta do aparelho com o código de barras; o pré-código são os quatro
        últimos caracteres, A123.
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
        width="304"
        height="180"
        rx="10"
        strokeWidth="1.5"
        className="fill-background stroke-border"
      />
      <text
        x="24"
        y="34"
        fontSize="12"
        fontWeight="700"
        letterSpacing="2"
        className="fill-foreground"
      >
        RENAULT
      </text>
      <rect
        x="200"
        y="24"
        width="96"
        height="5"
        rx="2.5"
        className="fill-muted-foreground opacity-30"
      />
      <rect
        x="224"
        y="34"
        width="72"
        height="5"
        rx="2.5"
        className="fill-muted-foreground opacity-30"
      />
      <g transform="translate(24 50)" className="fill-foreground">
        {bars.map((bar) => (
          <rect key={bar.x} x={bar.x} width={bar.width} height="54" />
        ))}
      </g>
      <text
        x="24"
        y="130"
        fontSize="15"
        fontWeight="500"
        letterSpacing="1.5"
        className="fill-muted-foreground tabular-nums"
      >
        CK1 7203 4815 9
      </text>
      <rect
        x="234"
        y="111"
        width="64"
        height="27"
        rx="5"
        strokeWidth="2"
        className="fill-primary/10 stroke-primary"
      />
      <text
        x="266"
        y="130"
        fontSize="16"
        fontWeight="700"
        letterSpacing="2"
        textAnchor="middle"
        className="fill-foreground tabular-nums"
      >
        A123
      </text>
      <line
        x1="266"
        y1="158"
        x2="266"
        y2="143"
        strokeWidth="2"
        markerEnd={`url(#${id}-arrow)`}
        className="stroke-primary"
      />
      <text
        x="266"
        y="176"
        fontSize="12"
        fontWeight="600"
        textAnchor="middle"
        className="fill-primary"
      >
        Pré-código
      </text>
    </svg>
  )
}
