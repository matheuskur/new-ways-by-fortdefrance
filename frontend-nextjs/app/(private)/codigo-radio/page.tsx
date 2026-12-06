import { requireSession } from "@/lib/auth-server"
import { RadioCodeCalculator } from "./_components/radio-code-calculator"

export default async function RadioCodePage() {
  await requireSession()
  return <RadioCodeCalculator />
}
