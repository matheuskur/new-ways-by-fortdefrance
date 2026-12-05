import type { CSSProperties } from "react"
import { cn } from "cn"

/*
 * Grafismo de painel digital: mostrador central, de onde saem duas faixas
 * diagonais de escala, e arcos laterais colados a ele, com setores em gradiente
 * que brilham na borda. As áreas com gradiente não se sobrepõem, e a
 * transparência fica só no SVG inteiro. Ângulos em graus, no sentido horário a
 * partir das 3 horas.
 */
const middle = { cx: 300, cy: 150, r: 112 }
const left = { cx: 172, cy: 150, r: 88 }
const right = { cx: 428, cy: 150, r: 88 }

// Cores opacas, misturadas com o fundo da lateral.
const track = "stroke-[color-mix(in_oklab,var(--foreground)_30%,var(--muted))]"
const ink = "stroke-[color-mix(in_oklab,var(--foreground)_55%,var(--muted))]"
const body = "fill-[color-mix(in_oklab,var(--foreground)_55%,var(--muted))]"
const road = "fill-[color-mix(in_oklab,var(--foreground)_18%,var(--muted))]"

// Leituras dos mostradores laterais.
const fuel = 0.7
const speed = 80
const maxSpeed = 120

type Gauge = { cx: number; cy: number; r: number }

function point({ cx, cy }: Gauge, radius: number, angle: number) {
  const radians = (angle * Math.PI) / 180
  return {
    x: +(cx + radius * Math.cos(radians)).toFixed(2),
    y: +(cy + radius * Math.sin(radians)).toFixed(2),
  }
}

function arc(g: Gauge, radius: number, from: number, to: number) {
  const a = point(g, radius, from)
  const b = point(g, radius, to)
  const large = to - from > 180 ? 1 : 0
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${large} 1 ${b.x} ${b.y}`
}

// Setor de coroa: entre os raios `inner` e `outer`, de `from` a `to`.
function band(
  g: Gauge,
  inner: number,
  outer: number,
  from: number,
  to: number
) {
  const a = point(g, inner, from)
  const b = point(g, outer, from)
  const c = point(g, outer, to)
  const d = point(g, inner, to)
  return [
    `M ${a.x} ${a.y}`,
    `L ${b.x} ${b.y}`,
    `A ${outer} ${outer} 0 0 1 ${c.x} ${c.y}`,
    `L ${d.x} ${d.y}`,
    `A ${inner} ${inner} 0 0 0 ${a.x} ${a.y}`,
    "Z",
  ].join(" ")
}

function Ray({
  g,
  from,
  to,
  angle,
  width = 2.5,
  className = ink,
}: {
  g: Gauge
  from: number
  to: number
  angle: number
  width?: number
  className?: string
}) {
  const a = point(g, from, angle)
  const b = point(g, to, angle)
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      strokeWidth={width}
      className={className}
    />
  )
}

function Glow({
  id,
  g,
  inner,
  outer,
  color = "var(--primary)",
  peak = 0.55,
}: {
  id: string
  g: Gauge
  inner: number
  outer: number
  color?: string
  peak?: number
}) {
  return (
    <radialGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      cx={g.cx}
      cy={g.cy}
      r={outer}
    >
      <stop offset={inner / outer} stopColor={color} stopOpacity="0" />
      <stop offset="0.8" stopColor={color} stopOpacity={peak * 0.35} />
      <stop offset="1" stopColor={color} stopOpacity={peak} />
    </radialGradient>
  )
}

/*
 * Navegação por GPS no centro do mostrador: estrada em perspectiva com ruas
 * transversais, rota em vermelho virando à direita e a seta de posição.
 */
function Navigation() {
  return (
    <g clipPath="url(#dashboard-motif-map)">
      <g className={road}>
        <polygon points="236,262 364,262 304,66 296,66" />
        <polygon points="321,124 420,92 420,106 326,160" />
        <polygon points="291,100 196,84 196,92 289,112" />
      </g>
      <g fill="none" strokeLinecap="round" strokeWidth="2.5" className={track}>
        <line x1="236" y1="262" x2="296" y2="66" />
        <line x1="364" y1="262" x2="304" y2="66" />
      </g>
      <path
        d="M 300 262 L 300 182 Q 300 152 324 143 L 420 99"
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary"
      />
      <polygon
        points="300,184 318,226 300,216 282,226"
        strokeWidth="4"
        strokeLinejoin="round"
        className={`${body} stroke-muted`}
      />
    </g>
  )
}

// Ícone de bomba de combustível, com o canto superior esquerdo em (x, y).
function FuelPump({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="18" height="26" rx="3" />
      <rect x="4" y="4" width="10" height="7" rx="1.5" className="fill-muted" />
      <path
        d="M 18 6 h 4 l 4 4 v 12 a 2.5 2.5 0 0 1 -5 0 v -6 h -3"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={ink}
      />
    </g>
  )
}

export function DashboardMotif({
  className,
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  const sideTicks = (g: Gauge, angles: number[], red: number) =>
    angles.map((angle) => (
      <Ray
        key={angle}
        g={g}
        from={g.r + 7}
        to={g.r + (angle === red ? 22 : 15)}
        angle={angle}
        width={angle === red ? 4 : 2.5}
        className={angle === red ? "stroke-primary" : ink}
      />
    ))

  return (
    <svg
      viewBox="20 20 560 264"
      aria-hidden="true"
      focusable="false"
      style={style}
      className={cn("pointer-events-none opacity-30", className)}
    >
      <defs>
        <clipPath id="dashboard-motif-map">
          <circle cx={middle.cx} cy={middle.cy} r={middle.r - 3} />
        </clipPath>
        <Glow
          id="dashboard-motif-scale"
          g={middle}
          inner={middle.r}
          outer={235}
          color="var(--foreground)"
          peak={0.18}
        />
        <Glow
          id="dashboard-motif-reading"
          g={middle}
          inner={middle.r}
          outer={235}
          peak={0.6}
        />
      </defs>

      {/* Faixas diagonais da escala, saindo do mostrador central. */}
      <path
        d={band(middle, middle.r, 235, 150, 162)}
        fill="url(#dashboard-motif-scale)"
      />
      <path
        d={band(middle, middle.r, 235, 18, 30)}
        fill="url(#dashboard-motif-reading)"
      />

      <g fill="none" strokeLinecap="round">
        {/* Combustível: de vazio (embaixo, com a reserva em vermelho) a cheio. */}
        <path
          d={arc(left, left.r, 90, 270)}
          strokeWidth="3"
          className={track}
        />
        <path
          d={arc(left, left.r, 90, 90 + 180 * fuel)}
          strokeWidth="7"
          className="stroke-primary"
        />
        {sideTicks(left, [90, 135, 180, 225, 270], 90)}

        {/* Velocidade: de 0 (embaixo) a 120 km/h (no topo). */}
        <path
          d={arc(right, right.r, -90, 90)}
          strokeWidth="3"
          className={track}
        />
        <path
          d={arc(right, right.r, 90 - (180 * speed) / maxSpeed, 90)}
          strokeWidth="7"
          className="stroke-primary"
        />
        {sideTicks(right, [-90, -45, 0, 45, 90], 999)}

        {/* Mostrador central, com o mapa de navegação no meio. */}
        <circle
          cx={middle.cx}
          cy={middle.cy}
          r={middle.r}
          strokeWidth="3"
          className={track}
        />
        <path
          d={arc(middle, middle.r, -40, 30)}
          strokeWidth="6"
          className="stroke-primary"
        />

        {/* Borda inferior das faixas diagonais. */}
        <Ray
          g={middle}
          from={middle.r}
          to={235}
          angle={150}
          className={track}
        />
        <Ray
          g={middle}
          from={middle.r}
          to={235}
          angle={30}
          width={5}
          className="stroke-primary"
        />
      </g>
      <Navigation />
      <g className={body} fontWeight="600" textAnchor="middle">
        <text x={left.cx} y="40" fontSize="20">
          F
        </text>
        <text x="50" y="157" fontSize="20">
          ½
        </text>
        <text x={left.cx} y="275" fontSize="20" className="fill-primary">
          E
        </text>
        <FuelPump x={128} y={116} />
        <text x={right.cx} y="40" fontSize="20">
          {maxSpeed}
        </text>
        <text x="552" y="157" fontSize="20">
          {maxSpeed / 2}
        </text>
        <text x={right.cx} y="275" fontSize="20">
          0
        </text>
        <text x="472" y="152" fontSize="40" fontWeight="700">
          {speed}
        </text>
        <text x="472" y="174" fontSize="14">
          km/h
        </text>
      </g>
    </svg>
  )
}
