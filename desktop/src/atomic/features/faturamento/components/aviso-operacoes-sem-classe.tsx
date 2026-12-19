import { TriangleAlert } from 'lucide-react'

/** Operações das notas que nenhuma regra conhece: ficam fora do faturamento até alguém classificar. */
export function AvisoOperacoesSemClasse({ operacoes }: { operacoes: string[] }) {
  if (!operacoes.length) return null
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
      <TriangleAlert className="size-4 shrink-0 text-amber-600" />
      <span>
        {operacoes.length === 1
          ? 'Uma operação das notas não tem'
          : `${operacoes.length} operações das notas não têm`}{' '}
        classe e {operacoes.length === 1 ? 'fica' : 'ficam'} fora do faturamento:{' '}
        <strong>{operacoes.join(', ')}</strong>. Classifique em Banco de dados → Operações.
      </span>
    </div>
  )
}
