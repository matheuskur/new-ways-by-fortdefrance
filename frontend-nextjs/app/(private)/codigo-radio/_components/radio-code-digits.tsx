/** Exibe o código com os números surgindo em sequência, da esquerda para a direita. */
export function RadioCodeDigits({ code }: { code: string }) {
  return (
    <p className="pl-[0.3em] text-4xl font-bold tracking-[0.3em] tabular-nums select-all">
      {[...code].map((char, index) => (
        <span
          key={index}
          className="inline-block animate-digit-pop motion-reduce:animate-none"
          style={{ animationDelay: `${index * 60}ms` }}
        >
          {char}
        </span>
      ))}
    </p>
  )
}
