import { createLucideIcon } from "lucide-react"

/** Rádio automotivo (visor e teclas), no traço dos ícones do Lucide. */
export const CarRadio = createLucideIcon("car-radio", [
  ["rect", { x: "2", y: "5", width: "20", height: "14", rx: "2", key: "body" }],
  [
    "rect",
    { x: "6", y: "8", width: "12", height: "4", rx: "1", key: "display" },
  ],
  ["path", { d: "M6 16h.01", key: "button-1" }],
  ["path", { d: "M9 16h.01", key: "button-2" }],
  ["path", { d: "M12 16h.01", key: "button-3" }],
  ["path", { d: "M15 16h.01", key: "button-4" }],
  ["path", { d: "M18 16h.01", key: "button-5" }],
])
