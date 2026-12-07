/** Exibe o código com os números surgindo em sequência, da esquerda para a direita. */
export function RadioCodeDigits({ code }: { code: string }) {
  return (
    <p className="pl-[0.3em] text-4xl font-bold tracking-[0.3em] tabular-nums select-all">
      {[...code].map((char, index) => (
        <span
          key={index}
          className="inline-block animate-in duration-200 ease-out fade-in-0 fill-mode-both slide-in-from-bottom-2 motion-reduce:animate-none"
          style={{ animationDelay: `${index * 60}ms` }}
        >
          {char}
        </span>
      ))}
    </p>
  )
}
