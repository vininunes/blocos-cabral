import type { Tabela } from '@server/relatorio/api-tipos'
import { fmtNum } from '@server/relatorio/utils'

import { GraficoBarras } from '@/shared/graficos/components/grafico-barras'
import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'
import { RelatorioTabela } from '@/shared/tabela/components/relatorio-tabela'

/** Funil das propostas emitidas no período, pela situação atual: gráfico e tabela. */
export function FunilPropostas({ funil }: { funil: Tabela }) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.1fr]">
      <GraficoMoldura
        altura={240}
        titulo="Funil das propostas emitidas no período (situação atual)"
      >
        <GraficoBarras
          barras={funil.linhas.map((l) => ({ rotulo: String(l[0]), valor: l[1] as number }))}
          formatar={(v) => fmtNum(v)}
        />
      </GraficoMoldura>
      <div className="lg:pt-9">
        <RelatorioTabela tabela={funil} />
      </div>
    </div>
  )
}
