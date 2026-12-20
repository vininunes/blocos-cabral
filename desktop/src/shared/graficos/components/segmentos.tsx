import { ToggleGroup, ToggleGroupItem } from '@/atomic/base-components/toggle-group'

/** Botões de escolha única no canto do gráfico (ex.: série ou dimensão). */
export function Segmentos<T extends string>({
  valor,
  opcoes,
  onChange,
}: {
  valor: T
  opcoes: T[]
  onChange: (v: T) => void
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={valor}
      onValueChange={(v) => v && onChange(v as T)}
    >
      {opcoes.map((o) => (
        <ToggleGroupItem key={o} value={o} className="flex-none px-4 text-xs whitespace-nowrap">
          {o}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
