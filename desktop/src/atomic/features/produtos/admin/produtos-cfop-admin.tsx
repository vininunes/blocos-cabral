import { relatorioApiInstance } from '@/services/relatorio-api-instance'
import type { Tabela } from '@server/api/api-tipos'
import { fmtMoeda } from '@server/nucleo/utils'
import { useQuery } from '@tanstack/react-query'

import {
  TableBase,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/atomic/base-components/table-base'

import { TabelaBancoAba } from '@/shared/tabela/components/tabela-banco-aba'

import { cn } from '@/lib/tailwind/utils'

/** Conferência por período: CFOP real (relatório de produtos) x classificação do app nas notas. */
function ConferenciaCfop() {
  const { data } = useQuery({
    queryKey: ['banco', 'conferencia-cfop'],
    queryFn: async ({ signal }) =>
      (await relatorioApiInstance.get<Tabela>('/banco/conferencia-cfop', { signal })).data,
  })
  if (!data?.linhas.length) return null
  return (
    <div className="shrink-0 space-y-1">
      <div className="text-sm font-semibold">Conferência da classificação das notas</div>
      <p className="text-xs text-muted-foreground">
        Valor por classe no relatório de produtos (CFOP real) x nas notas (classificação do app pela
        natureza da operação). Diferenças pequenas são normais: o total da nota inclui frete, IPI e
        ST. Diferença grande: classificação a revisar ou notas do período faltando na base (veja
        “Notas na base”).
      </p>
      <div className="max-h-56 overflow-auto rounded-md border">
        <TableBase>
          <TableHeader>
            <TableRow>
              {data.colunas.map((c) => (
                <TableHead key={c} className="text-xs">
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.linhas.map((l, i) => {
              const pct = l[7] as number | null
              return (
                <TableRow key={i}>
                  <TableCell className="text-xs">{l[0]}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{l[1]}</TableCell>
                  <TableCell className="text-xs">{l[2]}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{l[3]}</TableCell>
                  {[4, 5, 6].map((j) => (
                    <TableCell key={j} className="text-right text-xs tabular-nums">
                      {fmtMoeda(Number(l[j]))}
                    </TableCell>
                  ))}
                  <TableCell
                    className={cn(
                      'text-right text-xs tabular-nums',
                      (pct === null || Math.abs(pct) > 0.05) && 'font-medium text-amber-700'
                    )}
                  >
                    {pct === null ? '—' : `${(pct * 100).toFixed(1).replace('.', ',')}%`}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </TableBase>
      </div>
    </div>
  )
}

/** Admin: relatório de notas por produto e CFOP e a conferência com as notas. */
export function ProdutosCfopAdmin() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <ConferenciaCfop />
      <TabelaBancoAba
        tabela="produtosCfop"
        nome="Produtos × CFOP"
        ajuda="Relatório de notas por produto do Bling (.xls): valor, quantidade e impostos por produto e CFOP. O período (meses) é informado na importação; um relatório novo do mesmo período substitui o anterior."
      />
    </div>
  )
}
