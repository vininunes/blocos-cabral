import type { Tabela } from '@server/relatorio/api-tipos'
import { fmtMoeda, fmtMoedaCurta } from '@server/relatorio/utils'

import { GraficoBarras } from '@/shared/graficos/components/grafico-barras'
import { GraficoMoldura } from '@/shared/graficos/components/grafico-moldura'

/** Carteira em aberto por idade (dias desde a emissão da proposta). */
export function CarteiraPorIdade({ evolucao }: { evolucao: Tabela }) {
  return (
    <GraficoMoldura altura={300} titulo="Carteira em aberto por idade (dias desde a emissão)">
      <GraficoBarras
        barras={evolucao.linhas.map((l) => ({ rotulo: String(l[0]), valor: l[1] as number }))}
        formatar={fmtMoeda}
        formatarCurto={fmtMoedaCurta}
      />
    </GraficoMoldura>
  )
}
