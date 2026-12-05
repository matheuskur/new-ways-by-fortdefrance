import { useState } from "react"

/**
 * Indica se `open` já foi verdadeiro alguma vez. Permite montar um conteúdo
 * pesado só na primeira abertura e mantê-lo montado para as animações de saída.
 */
export function useOpenedOnce(open: boolean) {
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  return opened || open
}
